#!/usr/bin/env python3
"""High-signal committed-secret scanner for Bliss.

Usage:
  python3 tools/secret_scan.py                         # report current tree
  python3 tools/secret_scan.py --check                 # exit 1 on unreviewed findings
  python3 tools/secret_scan.py --check --range=A..B    # also scan lines added in a commit range
  python3 tools/secret_scan.py --update                # write tools/secret_scan.allow
"""
import hashlib
import pathlib
import re
import subprocess
import sys

ROOT = pathlib.Path(__file__).resolve().parent.parent
ALLOW = ROOT / "tools" / "secret_scan.allow"
ZERO_SHA = "0" * 40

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


def scan_line(rel, number, line):
    found = []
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
            found.extend(scan_line(rel, number, line))
    return found


def range_args(argv):
    ranges = []
    for index, arg in enumerate(argv):
        if arg == "--range" and index + 1 < len(argv):
            ranges.append(argv[index + 1])
        elif arg.startswith("--range="):
            ranges.append(arg.split("=", 1)[1])
    return [item for item in ranges if item and ".." in item]


def commit_parents(commit):
    out = subprocess.run(
        ["git", "rev-list", "--parents", "-n", "1", commit],
        cwd=ROOT,
        capture_output=True,
        text=True,
        check=True,
    )
    return out.stdout.split()[1:]


def added_lines_in_commit(commit):
    parents = commit_parents(commit)
    merge = len(parents) > 1
    command = ["git", "diff-tree", "--root", "--no-commit-id", "--unified=0", "-r"]
    if merge:
        command.append("--cc")
    command.append(commit)
    out = subprocess.run(
        command,
        cwd=ROOT,
        capture_output=True,
        text=True,
        errors="replace",
        check=True,
    )
    marker = "+" * len(parents) if merge else "+"
    for line in out.stdout.splitlines():
        if line.startswith(marker) and not line.startswith("+++ "):
            yield line[len(marker):]


def history_findings(ranges):
    found = []
    commits = []
    seen = set()
    for commit_range in ranges:
        out = subprocess.run(
            ["git", "rev-list", commit_range], cwd=ROOT, capture_output=True, text=True, check=True
        )
        for commit in out.stdout.splitlines():
            if commit not in seen:
                seen.add(commit)
                commits.append(commit)
    for commit in commits:
        rel = f"history:{commit[:12]}"
        for number, line in enumerate(added_lines_in_commit(commit), 1):
            found.extend(scan_line(rel, number, line))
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
    ranges = range_args(sys.argv[1:])
    found = findings()
    try:
        found.extend(history_findings(ranges))
    except subprocess.CalledProcessError as error:
        print(f"secret-scan history error: {error.stderr.strip() or error}")
        return 2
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
    for rel, number, name, digest, _line in new:
        print(f"  NEW  {rel}:{number} [{name}] digest:{digest}")
    if "--check" in sys.argv and new:
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())
