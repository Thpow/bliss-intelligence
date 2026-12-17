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

container_env() {
  local container="$1" key="$2"
  { docker inspect "$container" --format '{{range .Config.Env}}{{println .}}{{end}}' 2>/dev/null || true; } \
    | sed -n "s/^${key}=//p" \
    | head -n 1
}

recover_required_env() {
  local name value container key
  for name in "${required[@]}"; do
    if [[ -n "${!name:-}" ]]; then
      continue
    fi
    container="bliss-runtime-bliss-server-1"
    key="$name"
    case "$name" in
      POSTGRES_PASSWORD)
        container="bliss-runtime-postgres-1"
        ;;
      WWV_ADMIN_PASSWORD)
        container="bliss-runtime-desk-sync-1"
        key="WWV_PASSWORD"
        ;;
      SLACK_CHANNEL|SLACK_OPERATOR|SLACK_BOT_TOKEN|SLACK_APP_TOKEN)
        container="bliss-runtime-slack-bridge-1"
        ;;
      BETTER_AUTH_SECRET)
        container="bliss-runtime-wwv-server-1"
        ;;
    esac
    value="$(container_env "$container" "$key")"
    if [[ -n "$value" ]]; then
      export "$name=$value"
    fi
  done
}

recover_required_env
missing=()
for name in "${required[@]}"; do
  if [[ -z "${!name:-}" ]]; then
    missing+=("$name")
  fi
done
if ((${#missing[@]})); then
  echo "Missing required environment variables: ${missing[*]}" >&2
  echo "Inject them from the secrets manager or keep the existing bliss-runtime containers available for secret-preserving recovery; do not write token or password values to infra/stack.env." >&2
  exit 1
fi

compose=(docker compose -f "$COMPOSE_FILE")
if [[ -f "$ENV_FILE" ]]; then
  compose=(docker compose --env-file "$ENV_FILE" -f "$COMPOSE_FILE")
fi
if (($#==1)); then
  # A service-targeted refresh should not rebuild every dependency in its
  # compose chain. Build only the requested image, then start dependency
  # containers from their existing images. This keeps routine Bliss UI
  # deploys from being blocked by an unrelated sas/mooney base-image pull.
  "${compose[@]}" build "$1"
  exec "${compose[@]}" up --no-build -d "$1"
fi
exec "${compose[@]}" up --build -d "$@"
