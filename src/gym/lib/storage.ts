import { getSupabaseClient } from '../../lib/supabaseClient';
import { DEFAULT_EXERCISES, DEFAULT_TEMPLATES } from '../data/defaultData';
import type { GarminActivity, GarminReadinessData, GarminSyncSnapshot, GymState } from '../types';

const STORAGE_KEY = 'family_app_gym_state_v1';

export function createInitialGymState(): GymState {
  return {
    version: 1,
    updatedAt: new Date().toISOString(),
    exercises: [...DEFAULT_EXERCISES],
    templates: [...DEFAULT_TEMPLATES],
    sessions: [],
    activeWorkout: null,
    readiness: null,
    dailyStretch: null,
    stretchCompletedDates: [],
    likedStretches: [],
    preferences: {
      defaultRestSeconds: 90,
      soundEnabled: true,
      showRpe: false,
    },
  };
}

export function loadLocalGymState(): GymState {
  if (typeof window === 'undefined') return createInitialGymState();
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return createInitialGymState();
    const parsed = JSON.parse(raw) as Partial<GymState>;
    const base = createInitialGymState();
    return {
      ...base,
      ...parsed,
      exercises:
        Array.isArray(parsed.exercises) && parsed.exercises.length > 0
          ? parsed.exercises
          : base.exercises,
      templates:
        Array.isArray(parsed.templates) && parsed.templates.length > 0
          ? parsed.templates
          : base.templates,
      sessions: Array.isArray(parsed.sessions) ? parsed.sessions : [],
      activeWorkout: parsed.activeWorkout ?? null,
      readiness: parsed.readiness ?? null,
      dailyStretch: parsed.dailyStretch ?? null,
      stretchCompletedDates: Array.isArray(parsed.stretchCompletedDates)
        ? parsed.stretchCompletedDates
        : [],
      likedStretches: Array.isArray(parsed.likedStretches)
        ? parsed.likedStretches
        : [],
      preferences: {
        ...base.preferences,
        ...(parsed.preferences ?? {}),
      },
    };
  } catch {
    return createInitialGymState();
  }
}

export function saveLocalGymState(state: GymState): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage quota errors
  }
}

export async function pullCloudGymState(userId: string): Promise<GymState | null> {
  const client = getSupabaseClient();
  if (!client) return null;

  const { data, error } = await client
    .from('gym_user_state')
    .select('state, updated_at')
    .eq('user_id', userId)
    .maybeSingle();

  if (error || !data?.state) return null;
  const remote = data.state as Partial<GymState>;
  const base = createInitialGymState();
  return {
    ...base,
    ...remote,
    updatedAt: remote.updatedAt ?? data.updated_at ?? base.updatedAt,
    exercises:
      Array.isArray(remote.exercises) && remote.exercises.length > 0
        ? remote.exercises
        : base.exercises,
    templates:
      Array.isArray(remote.templates) && remote.templates.length > 0
        ? remote.templates
        : base.templates,
    sessions: Array.isArray(remote.sessions) ? remote.sessions : [],
    activeWorkout: remote.activeWorkout ?? null,
    readiness: remote.readiness ?? null,
    dailyStretch: remote.dailyStretch ?? null,
    stretchCompletedDates: Array.isArray(remote.stretchCompletedDates)
      ? remote.stretchCompletedDates
      : [],
    likedStretches: Array.isArray(remote.likedStretches)
      ? remote.likedStretches
      : [],
    preferences: {
      ...base.preferences,
      ...(remote.preferences ?? {}),
    },
  };
}

export async function pushCloudGymState(
  userId: string,
  state: GymState,
): Promise<{ ok: boolean; error?: string }> {
  const client = getSupabaseClient();
  if (!client) return { ok: false, error: 'Kein Supabase-Client' };

  const { error } = await client.from('gym_user_state').upsert(
    {
      user_id: userId,
      state,
      updated_at: state.updatedAt,
    },
    { onConflict: 'user_id' },
  );

  if (error) {
    return { ok: false, error: error.message };
  }
  return { ok: true };
}

export async function pullGarminSyncSnapshot(
  userId: string,
): Promise<GarminSyncSnapshot | null> {
  const client = getSupabaseClient();
  if (!client) return null;

  const { data, error } = await client
    .from('gym_garmin_sync')
    .select(
      'readiness_score, body_battery, body_battery_high, body_battery_low, sleep_score, sleep_hours, resting_hr, hrv_status, hrv_last_night, recent_activities, synced_at',
    )
    .eq('user_id', userId)
    .maybeSingle();

  if (error || !data) return null;

  const score =
    typeof data.readiness_score === 'number'
      ? data.readiness_score
      : typeof data.body_battery === 'number'
        ? data.body_battery
        : null;

  const readiness: GarminReadinessData | null =
    score !== null
      ? {
          score,
          bodyBattery: data.body_battery ?? undefined,
          bodyBatteryHigh: data.body_battery_high ?? undefined,
          bodyBatteryLow: data.body_battery_low ?? undefined,
          sleepScore: data.sleep_score ?? undefined,
          sleepHours: data.sleep_hours != null ? Number(data.sleep_hours) : undefined,
          restingHr: data.resting_hr ?? undefined,
          hrvStatus:
            (data.hrv_status as GarminReadinessData['hrvStatus']) ?? undefined,
          hrvLastNight: data.hrv_last_night ?? undefined,
          source: 'garmin',
          updatedAt: data.synced_at,
        }
      : null;

  const recentActivities: GarminActivity[] = Array.isArray(data.recent_activities)
    ? (data.recent_activities as GarminActivity[])
    : [];

  return {
    readiness,
    recentActivities,
    syncedAt: data.synced_at,
  };
}
