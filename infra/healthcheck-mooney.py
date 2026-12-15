#!/usr/bin/env python3
from __future__ import annotations

import json
import os
import sys
import time
from pathlib import Path


def fresh(timestamp: float, max_age: float) -> bool:
    age = time.time() - float(timestamp)
    return -30.0 <= age <= max_age


def main() -> int:
    if len(sys.argv) != 2 or sys.argv[1] not in {"recorder", "paper"}:
        return 2
    mode = sys.argv[1]
    root = Path(os.environ.get("MOONEY_DATA_DIR", "/data"))
    try:
        if mode == "recorder":
            state = json.loads((root / "recorder-state.json").read_text(encoding="utf-8"))
            interval = float(os.environ.get("MOONEY_RECORD_INTERVAL", "30"))
            timestamp = float(state.get("lastCycle", {}).get("at", 0))
            limit = max(90.0, interval * 3.0)
        else:
            journals = list(root.glob("paper-*.jsonl"))
            if not journals:
                return 1
            timestamp = max(path.stat().st_mtime for path in journals)
            limit = float(os.environ.get("MOONEY_PAPER_MAX_SILENCE_SECONDS", "90"))
        return 0 if fresh(timestamp, limit) else 1
    except (OSError, ValueError, TypeError, json.JSONDecodeError):
        return 1


if __name__ == "__main__":
    raise SystemExit(main())
