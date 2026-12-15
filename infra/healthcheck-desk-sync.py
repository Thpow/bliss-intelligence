#!/usr/bin/env python3
import os
import sys
import time

path = sys.argv[1] if len(sys.argv) > 1 else "/data/intelligence/latest.md"
max_age = float(sys.argv[2] if len(sys.argv) > 2 else 210)
try:
    age = time.time() - os.path.getmtime(path)
except OSError:
    sys.exit(1)
sys.exit(0 if 0 <= age <= max_age and os.path.getsize(path) > 0 else 1)
