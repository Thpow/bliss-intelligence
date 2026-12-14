#!/usr/bin/env python3
"""High-signal committed-secret scanner for Bliss.

Usage:
  python3 tools/secret_scan.py            # report
  python3 tools/secret_scan.py --check    # exit 1 on unreviewed findings
  python3 tools/secret_scan.py --update   # write tools/secret_scan.allow
"""
import hashlib
import pathlib
import re
import subprocess
import sys

ROOT = pathlib.Path(__file__).resolve().parent.parent
ALLOW = ROOT / "tools" / "secret_scan.allow"

PATTERNS = [
    ("private-key", re.compile(r"-----BEGIN (RSA |EC |OPENSSH |PGP |DSA )?PRIVATE KEY")),
    ("aws-access-key", re.compile(r"\bAKIA[0-9A-Z]{16}\b")),
    ("api-token", re.compile(r"\bsk-(?:proj-|ant-|live-|test-)?[A-Za-z0-9_-]{20,}\b")),
    ("github-token", re.compile(r"\b(ghp|gho|ghu|ghs|ghr|github_pat)_[A-Za-z0-9_]{20,}\b")),
    ("slack-token", re.compile(r"\bxox[baprs]-[A-Za-z0-9-]{10,}\b")),
    ("jwt", re.compile(r"\beyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\b")),
    ("generic-secret-assign", re.compile(
        r"(?i)\b(api[_-]?key|secret|password|passwd|token|private[_-]?key)"
        r"[\"']?\s*[:=]\s*[\"']?([A-Za-z0-9+/=_-]{24,})[\"']?")),
]
SAFE_VALUE = re.compile(
    r"^\$\{|^change|^dev-|^\*|^x+$|^[0-9.]+$|^[a-z_][a-z0-9_]*$|"
    r"example|placeholder|your_|dummy|test_|_test",
    re.I,
)
SKIP_SUFFIX = {".png", ".jpg", ".jpeg", ".gif", ".ico", ".wasm", ".woff", ".woff2", ".lock", ".min.js"}
SKIP_PATH = re.compile(r"(^|/)(vendor|node_modules|target|testdata|fixtures)/|\.min\.js$")


def tracked_files():
    out = subprocess.run(
        ["git", "ls-files"], cwd=ROOT, capture_output=True, text=True, check=True
    )
    return [ROOT / line.strip() for line in out.stdout.splitlines() if line.strip()]


def findings():
    found = []
    for path in tracked_files():
        rel = path.relative_to(ROOT).as_posix()
        if path.suffix.lower() in SKIP_SUFFIX or SKIP_PATH.search(rel):
            continue
        try:
            text = path.read_text(encoding="utf-8", errors="strict")
        except (UnicodeDecodeError, OSError):
            continue
        for number, line in enumerate(text.splitlines(), 1):
            for name, pattern in PATTERNS:
                match = pattern.search(line)
                if not match:
                    continue
                value = match.group(2) if name == "generic-secret-assign" and match.lastindex and match.lastindex >= 2 else match.group(0)
                if SAFE_VALUE.search(value or ""):
                    continue
                digest = hashlib.sha256(f"{rel}|{line.strip()}".encode()).hexdigest()[:16]
                found.append((rel, number, name, digest, line.strip()))
    return found


def load_allow():
    if not ALLOW.exists():
        return set()
    return {
        line.split("#")[0].strip()
        for line in ALLOW.read_text().splitlines()
        if line.strip() and not line.startswith("#")
    }


def main():
    found = findings()
    if "--update" in sys.argv:
        ALLOW.write_text(
            "# sha256(relpath + line) of reviewed secret-scan hits.\n"
            "# Regenerate: python3 tools/secret_scan.py --update\n"
            + "".join(f"{digest}  # {rel}:{number} [{name}]\n" for rel, number, name, digest, _ in found),
            encoding="utf-8",
        )
        print(f"wrote {len(found)} baselines -> {ALLOW.relative_to(ROOT)}")
        return 0

    allowed = load_allow()
    new = [item for item in found if item[3] not in allowed]
    print(f"{len(found)} hits, {len(new)} unlisted")
    for rel, number, name, _digest, line in new:
        print(f"  NEW  {rel}:{number} [{name}] {line[:90]}")
    if "--check" in sys.argv and new:
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())
