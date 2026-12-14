#!/usr/bin/env bash
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
WORKSPACE="$(cd "$ROOT/.." && pwd)"
COMPOSE_FILE="$ROOT/infra/docker-compose.yml"
ENV_FILE="$ROOT/infra/stack.env"

for repo in sas-geo-intelligence Compositum-Evolute; do
  if [[ ! -d "$WORKSPACE/$repo/.git" ]]; then
    echo "Missing sibling checkout: $WORKSPACE/$repo" >&2
    echo "Clone Thpow/$repo beside bliss-intelligence before starting the stack." >&2
    exit 1
  fi
done

if [[ ! -f "$ENV_FILE" ]]; then
  echo "Missing $ENV_FILE" >&2
  echo "Copy infra/stack.env.example, fill values from the secrets manager, then rerun this command." >&2
  exit 1
fi

exec docker compose --env-file "$ENV_FILE" -f "$COMPOSE_FILE" up --build -d "$@"
