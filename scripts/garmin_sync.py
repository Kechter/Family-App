#!/usr/bin/env python3
"""
Garmin Connect -> Supabase Auto-Sync for Family-App Gym Module.

Fetches today's Body Battery, Training Readiness, Sleep, Resting HR, HRV,
and recent activities (last 14 days, including Volleyball / Strength / Cardio)
and upserts them into `public.gym_garmin_sync`.

Auth modes:
  1. GARMIN_TOKENSTORE_B64 (recommended, works with 2FA):
     Base64-encoded garth tokenstore JSON generated once locally.
  2. GARMIN_EMAIL + GARMIN_PASSWORD (works when 2FA is disabled).

Required Supabase env vars:
  SUPABASE_URL
  SUPABASE_SERVICE_ROLE_KEY
  SUPABASE_ADMIN_USER_ID (optional: auto-detects first admin in public.profiles if omitted)
"""

from __future__ import annotations

import base64
import datetime as dt
import json
import os
import shutil
import sys
import tempfile
import urllib.request
from typing import Any

from garminconnect import Garmin


def safe_call(fn, *args, default=None):
    try:
        return fn(*args)
    except Exception as exc:  # noqa: BLE001
        print(f"[warn] {getattr(fn, '__name__', 'call')} failed: {exc}", file=sys.stderr)
        return default


def create_garmin_client() -> Garmin:
    token_b64 = os.environ.get("GARMIN_TOKENSTORE_B64", "").strip()
    if token_b64:
        tmpdir = tempfile.mkdtemp(prefix="garth_")
        try:
            decoded = base64.b64decode(token_b64).decode("utf-8")
            # Support either raw garth directory bundle JSON or single token file
            try:
                bundle = json.loads(decoded)
                if isinstance(bundle, dict) and "oauth1_token.json" in bundle:
                    for fname, content in bundle.items():
                        safe_name = os.path.basename(str(fname))
                        if not safe_name or safe_name in (".", ".."):
                            continue
                        with open(os.path.join(tmpdir, safe_name), "w", encoding="utf-8") as f:
                            f.write(content if isinstance(content, str) else json.dumps(content))
                else:
                    with open(os.path.join(tmpdir, "oauth1_token.json"), "w", encoding="utf-8") as f:
                        f.write(decoded)
            except json.JSONDecodeError:
                with open(os.path.join(tmpdir, "oauth1_token.json"), "w", encoding="utf-8") as f:
                    f.write(decoded)

            client = Garmin()
            client.login(tmpdir)
            return client
        finally:
            shutil.rmtree(tmpdir, ignore_errors=True)

    email = os.environ.get("GARMIN_EMAIL", "").strip()
    password = os.environ.get("GARMIN_PASSWORD", "").strip()
    if not email or not password:
        raise RuntimeError(
            "Missing credentials: set GARMIN_TOKENSTORE_B64 or GARMIN_EMAIL + GARMIN_PASSWORD."
        )

    client = Garmin(email, password)
    client.login()
    return client


def normalize_hrv_status(raw: Any) -> str | None:
    if not isinstance(raw, str):
        return None
    val = raw.strip().lower()
    if "unbalanced" in val:
        return "unbalanced"
    if "balanced" in val:
        return "balanced"
    if "poor" in val:
        return "poor"
    if "low" in val:
        return "low"
    return None


def extract_snapshot(client: Garmin) -> dict[str, Any]:
    today = dt.date.today().isoformat()
    yesterday = (dt.date.today() - dt.timedelta(days=1)).isoformat()

    # 1. Training Readiness (may be a list or dict depending on watch model)
    readiness_raw = safe_call(client.get_training_readiness, today)
    readiness_score: int | None = None
    if isinstance(readiness_raw, list) and readiness_raw:
        readiness_score = readiness_raw[0].get("score")
    elif isinstance(readiness_raw, dict):
        readiness_score = readiness_raw.get("score")

    # 2. Body Battery
    bb_raw = safe_call(client.get_body_battery, today, today)
    body_battery: int | None = None
    body_battery_high: int | None = None
    body_battery_low: int | None = None
    if isinstance(bb_raw, list) and bb_raw:
        entry = bb_raw[0]
        vals = [
            v[1]
            for v in (entry.get("bodyBatteryValuesArray") or [])
            if isinstance(v, list) and len(v) >= 2 and v[1] is not None
        ]
        if vals:
            body_battery = int(vals[-1])
            body_battery_high = int(max(vals))
            body_battery_low = int(min(vals))

    # 3. User summary fallback (Resting HR & Body Battery)
    summary = safe_call(client.get_user_summary, today) or {}
    resting_hr = summary.get("restingHeartRate")
    if body_battery is None:
        body_battery = summary.get("bodyBatteryMostRecentValue")
    if body_battery_high is None:
        body_battery_high = summary.get("bodyBatteryHighestValue")
    if body_battery_low is None:
        body_battery_low = summary.get("bodyBatteryLowestValue")

    # 4. Sleep
    sleep_raw = safe_call(client.get_sleep_data, today) or {}
    daily_sleep = sleep_raw.get("dailySleepDTO") or {}
    sleep_score = (
        (daily_sleep.get("sleepScores") or {}).get("overall", {}).get("value")
    )
    sleep_seconds = daily_sleep.get("sleepTimeSeconds")
    sleep_hours = round(sleep_seconds / 3600, 2) if isinstance(sleep_seconds, (int, float)) else None

    # 5. HRV
    hrv_raw = safe_call(client.get_hrv_data, today) or safe_call(client.get_hrv_data, yesterday) or {}
    hrv_summary = hrv_raw.get("hrvSummary") or {}
    hrv_status = normalize_hrv_status(hrv_summary.get("status"))
    hrv_last_night = hrv_summary.get("lastNightAvg")

    # Fallback Readiness computation if watch doesn't support native Training Readiness
    if readiness_score is None:
        parts = [p for p in [body_battery, sleep_score] if isinstance(p, (int, float))]
        if parts:
            readiness_score = int(round(sum(parts) / len(parts)))

    # 6. Historical & recent activities (up to 200 activities, ~40 KB JSON total)
    recent_activities: list[dict[str, Any]] = []
    batch_size = 100
    max_activities = 200
    for offset in range(0, max_activities, batch_size):
        batch = safe_call(client.get_activities, offset, batch_size, default=[]) or []
        if not batch:
            break
        for act in batch:
            if not isinstance(act, dict):
                continue
            start_gmt = act.get("startTimeGMT") or act.get("startTimeLocal") or ""
            act_type = (act.get("activityType") or {}).get("typeKey") or "other"
            duration_sec = act.get("duration") or 0
            act_id = str(act.get("activityId", ""))
            entry: dict[str, Any] = {
                "activityId": act_id,
                "name": act.get("activityName") or act_type,
                "type": act_type,
                "startTime": act.get("startTimeLocal") or start_gmt,
                "durationMinutes": max(1, int(round(duration_sec / 60))) if duration_sec else 0,
                "calories": int(act.get("calories") or 0),
                "avgHr": int(act.get("averageHR")) if act.get("averageHR") else None,
                "trainingLoad": (
                    round(float(act["activityTrainingLoad"]), 1)
                    if act.get("activityTrainingLoad") is not None
                    else None
                ),
            }

            # For strength training activities, fetch recorded exercises, reps & weights
            if act_type == "strength_training" and act_id:
                ex_sets_raw = safe_call(client.get_activity_exercise_sets, act_id) or {}
                raw_sets = ex_sets_raw.get("exerciseSets") if isinstance(ex_sets_raw, dict) else []
                parsed_sets: list[dict[str, Any]] = []
                for s in raw_sets or []:
                    if not isinstance(s, dict) or s.get("setType") != "ACTIVE":
                        continue
                    ex_list = s.get("exercises") or []
                    top_ex = ex_list[0] if ex_list and isinstance(ex_list[0], dict) else {}
                    cat = str(top_ex.get("category") or "UNKNOWN")
                    ex_name = str(top_ex.get("name") or cat).replace("_", " ").title()
                    weight_raw = s.get("weight")
                    # Garmin returns weight in grams (e.g. 60000.0 for 60 kg)
                    weight_kg = (
                        round(float(weight_raw) / 1000.0, 1)
                        if isinstance(weight_raw, (int, float)) and weight_raw > 0
                        else 0.0
                    )
                    reps = int(s.get("repetitionCount") or 0)
                    if reps > 0 or weight_kg > 0:
                        parsed_sets.append(
                            {
                                "exerciseName": ex_name,
                                "category": cat,
                                "reps": reps,
                                "weightKg": weight_kg,
                            }
                        )
                if parsed_sets:
                    entry["exerciseSets"] = parsed_sets

            recent_activities.append(entry)
        if len(batch) < batch_size:
            break

    return {
        "readiness_score": int(readiness_score) if readiness_score is not None else None,
        "body_battery": int(body_battery) if body_battery is not None else None,
        "body_battery_high": int(body_battery_high) if body_battery_high is not None else None,
        "body_battery_low": int(body_battery_low) if body_battery_low is not None else None,
        "sleep_score": int(sleep_score) if sleep_score is not None else None,
        "sleep_hours": sleep_hours,
        "resting_hr": int(resting_hr) if resting_hr is not None else None,
        "hrv_status": hrv_status,
        "hrv_last_night": int(hrv_last_night) if hrv_last_night is not None else None,
        "recent_activities": recent_activities,
        "synced_at": dt.datetime.now(dt.timezone.utc).isoformat(),
    }


def supabase_request(
    url: str,
    service_key: str,
    method: str = "GET",
    body: dict[str, Any] | None = None,
    prefer: str | None = None,
) -> Any:
    headers = {
        "apikey": service_key,
        "Authorization": f"Bearer {service_key}",
        "Content-Type": "application/json",
    }
    if prefer:
        headers["Prefer"] = prefer
    data = json.dumps(body).encode("utf-8") if body is not None else None
    req = urllib.request.Request(url, data=data, headers=headers, method=method)
    with urllib.request.urlopen(req, timeout=30) as resp:
        raw = resp.read().decode("utf-8")
        return json.loads(raw) if raw else None


def resolve_admin_user_ids(supabase_url: str, service_key: str) -> list[str]:
    explicit = os.environ.get("SUPABASE_ADMIN_USER_ID", "").strip()
    if explicit:
        return [explicit]
    rows = supabase_request(
        f"{supabase_url}/rest/v1/profiles?select=id,username&role=eq.admin",
        service_key,
    )
    if not rows:
        raise RuntimeError("No admin profile found in public.profiles.")
    return [row["id"] for row in rows if row.get("id")]


def main() -> int:
    supabase_url = os.environ["SUPABASE_URL"].rstrip("/")
    service_key = os.environ["SUPABASE_SERVICE_ROLE_KEY"].strip()

    client = create_garmin_client()
    snapshot = extract_snapshot(client)
    user_ids = resolve_admin_user_ids(supabase_url, service_key)

    for user_id in user_ids:
        payload = {"user_id": user_id, **snapshot}
        supabase_request(
            f"{supabase_url}/rest/v1/gym_garmin_sync?on_conflict=user_id",
            service_key,
            method="POST",
            body=payload,
            prefer="resolution=merge-duplicates",
        )
    print(
        f"Garmin sync OK ({len(user_ids)} admin profile(s)): "
        f"readiness={snapshot['readiness_score']}, "
        f"body_battery={snapshot['body_battery']}, "
        f"sleep={snapshot['sleep_score']}, "
        f"activities={len(snapshot['recent_activities'])}"
    )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
