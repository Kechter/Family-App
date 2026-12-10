#!/usr/bin/env python3
"""
One-time helper to generate GARMIN_TOKENSTORE_B64 for GitHub Actions
(especially useful when Garmin 2FA / MFA is enabled).

Usage:
  pip install garminconnect
  python scripts/garmin_export_token.py
"""

from __future__ import annotations

import base64
import getpass
import json
import os
import tempfile

from garminconnect import Garmin


def main() -> int:
    email = input("Garmin E-Mail: ").strip()
    password = getpass.getpass("Garmin Passwort: ")

    client = Garmin(email, password)
    client.login()

    tmpdir = tempfile.mkdtemp(prefix="garth_export_")
    client.garth.dump(tmpdir)

    bundle: dict[str, str] = {}
    for fname in os.listdir(tmpdir):
        full = os.path.join(tmpdir, fname)
        if os.path.isfile(full):
            with open(full, "r", encoding="utf-8") as f:
                bundle[fname] = f.read()

    encoded = base64.b64encode(json.dumps(bundle).encode("utf-8")).decode("ascii")
    print("\n--- Kopiere diesen Wert als GitHub Secret 'GARMIN_TOKENSTORE_B64' ---\n")
    print(encoded)
    print("\n---------------------------------------------------------------------\n")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
