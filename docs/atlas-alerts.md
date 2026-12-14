# Atlas Alerts service

`atlas/` implements the clean-room PC2 alert boundary. It consumes the internal wwv `/api/ai/market-intelligence` snapshot, derives new `Alert` contract events, and emits only derived alert text plus references. It does not copy wwv/ELv2 code, raw source payloads, or underlying news headlines.

## Source policy

`atlas/redistributable-sources.json` is a default-deny allowlist. A world event or correlation is eligible only when its wwv `pluginId` is listed with a redistributable license and attribution. Current entries are the manually reviewed public/CC-BY FAA, Hormuz/Bab-el-Mandeb/Fujairah, NDBC, and Edge-or-Not families from the license matrix. Unknown, `unknown`, and non-redistributable market/exchange feeds remain internal-only.

Alert messages include the required attribution and explicitly describe themselves as derived signals. Correlation alerts omit the raw news title even though wwv internally uses that title for correlation.

## Flow

1. The Bliss server polls wwv every 120 seconds through `ingestAtlasAlerts`.
2. Derived alerts are schema-validated and appended once per `sourceRef` to `runtime/atlas-alerts/Alert.jsonl`; invalid rows go to `runtime/atlas-alerts/quarantine/Alert.jsonl`.
3. External publication is gated. `POST /atlas-alerts/publish` creates a normal 30-minute `publish` approval with `actionRef=atlas-alert:<id>`.
4. Only an unexpired approved action is eligible for webhook delivery. Webhook state lives in `runtime/atlas-alerts/deliveries.json`; secrets are environment-only and are never written there.
5. Webhooks retry with bounded exponential backoff. The payload is signed as:

```text
X-Atlas-Signature: sha256=HMAC_SHA256(secret, `${timestamp}.${body}`)
X-Atlas-Timestamp: <ISO timestamp>
X-Atlas-Alert-Id: <alert id>
```

## API

`GET /api/atlas-alerts` requires `X-Atlas-Key`. Configure keys with the comma-separated `ATLAS_API_KEYS` environment variable; only SHA-256 digests are compared in memory. Each key is limited to 60 requests per minute and receives `X-RateLimit-*` response headers.

Operator endpoints require both the loopback desk header and `X-Atlas-Operator`, checked against the environment-only `ATLAS_OPERATOR_TOKEN` digest. When that token is not configured these routes fail closed with 503:

- `GET /atlas-alerts` — recent derived alerts plus ingest/delivery status
- `POST /atlas-alerts/publish` — request operator approval for one alert id
- `POST /atlas-alerts/deliver` — attempt approved webhook delivery

Webhook configuration:

- `ATLAS_WEBHOOK_URL`
- `ATLAS_WEBHOOK_SECRET`
- `ATLAS_OPERATOR_TOKEN`

`infra/docker-compose.yml` passes all four Atlas variables through when they are exported by the secrets manager before `infra/stack.sh`; empty values leave the output disabled or fail closed.

No webhook is attempted when either value is absent. No live trading, publishing, or external autonomy is enabled by this service.
