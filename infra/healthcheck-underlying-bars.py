#!/usr/bin/env python3
from __future__ import annotations

import json
import os
import sys
import time
from pathlib import Path

FILES = ("underlying-bars.json", "options-spread.json", "vertical-spreads.json", "spy-rules.json")


def file_state(path: Path) -> dict:
    try:
        if not path.exists():
            return {"present": False, "validJson": False, "fresh": False}
        with path.open(encoding="utf-8") as handle:
            json.load(handle)
        age = round(time.time() - path.stat().st_mtime)
        return {"present": True, "validJson": True, "ageSeconds": age, "fresh": False}
    except (OSError, json.JSONDecodeError):
        return {"present": path.exists(), "validJson": False, "fresh": False}


def main() -> int:
    root = Path(os.environ.get("UNDERLYING_BARS_DATA_DIR", "/data"))
    loop_minutes = float(os.environ.get("UNDERLYING_BARS_LOOP_MINUTES", "15"))
    max_age = max(900.0, loop_minutes * 120.0 + 300.0)
    files = {name: file_state(root / name) for name in FILES}
    for state in files.values():
        age = state.get("ageSeconds")
        state["fresh"] = bool(
            state.get("present")
            and state.get("validJson")
            and age is not None
            and -30 <= age <= max_age
        )
    fresh = all(state["fresh"] for state in files.values())
    print(json.dumps({
        "schema": "bliss.underlying-bars-health/v1",
        "fresh": fresh,
        "maxAgeSeconds": round(max_age),
        "files": files,
    }, sort_keys=True))
    return 0 if fresh else 1


if __name__ == "__main__":
    try:
        raise SystemExit(main())
    except (TypeError, ValueError):
        raise SystemExit(1)
