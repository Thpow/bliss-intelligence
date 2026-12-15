#!/bin/sh
set -eu

file=${WWV_LOOP_HEARTBEAT_FILE:-/app/runtime/loop-heartbeats.json}
loop=${1:-exit-engine}
max_age=${2:-180}
key="PC3:${loop}"

[ -f "$file" ] || exit 1
compact=$(tr -d '\r\n\t ' < "$file")
ts=$(printf '%s' "$compact" | sed -nE "s/.*\"${key}\":\{[^}]*\"at\":\"([^\"]+)\".*/\1/p")
[ -n "$ts" ] || exit 1
epoch=$(date -u -d "$ts" +%s 2>/dev/null) || exit 1
now=$(date -u +%s)
age=$((now - epoch))
[ "$age" -ge -30 ] && [ "$age" -le "$max_age" ]
