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

required=(POSTGRES_PASSWORD BETTER_AUTH_SECRET CROSS_SERVICE_SECRET WWV_ADMIN_PASSWORD SLACK_CHANNEL SLACK_OPERATOR SLACK_BOT_TOKEN SLACK_APP_TOKEN)
missing=()
for name in "${required[@]}"; do
  if [[ -z "${!name:-}" ]]; then
    missing+=("$name")
  fi
done
if ((${#missing[@]})); then
  echo "Missing required environment variables: ${missing[*]}" >&2
  echo "Inject them from the secrets manager; do not write token or password values to infra/stack.env." >&2
  exit 1
fi

compose=(docker compose -f "$COMPOSE_FILE")
if [[ -f "$ENV_FILE" ]]; then
  compose=(docker compose --env-file "$ENV_FILE" -f "$COMPOSE_FILE")
fi
exec "${compose[@]}" up --build -d "$@"
