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

## Product-specific detectors

In addition to generic high-severity/correlation alerts, the ingest path includes deterministic product detectors for SEC NT 10-K/NT 10-Q late-filing notifications, ISO/grid real-time power-price stress, high-importance macro-release surprises, and Hormuz transit-timing disruption. These detectors consume only the wwv intelligence snapshot's allowlisted derived facts (`formType`, `eventType`, hub price statistics, congestion spread, macro surprise values, transit gap/tonnage). They never copy filing narratives, headlines, summaries, links, or raw upstream payloads into alert messages.

The SEC late-filing detector is the first canonical product-input harness. `normalizeSecLateFilingInput` accepts only explicit factual fields (`formType`, `eventType`, `accessionNumber`, issuer/company identifiers and filing dates), whether wwv exposes them nested under `facts` or flattened on the event. It deliberately ignores event labels/headlines, narratives, links and unknown keys. Alerts are keyed by accession number where available so repeated filings for the same issuer do not collapse into one source reference. `tests/fixtures/sec-late-filing-events.json` is the deterministic golden input for nested and flattened clean-room shapes plus a misclassified non-NT form.

The Hormuz transit detector also has a canonical input harness: `normalizeHormuzTransitInput` accepts only direction, zone-transition gap hours and deadweight tonnage, nested or flattened, and ignores labels, vessel names, MMSI/IMO-style identifiers and unknown keys. Missing/non-numeric required product facts are diagnosed as `unsupported`; only well-formed candidates that fail detector thresholds count as `belowThreshold`. Product candidates are excluded from generic world-event skip counting so each suppression is diagnosed once.

SEC EDGAR late-filing sources are allowlisted as public filing data. Power-market, macro-calendar and Hormuz product sources remain governed by the same default-deny source policy: a detector can exist for a market, but no public alert is emitted until that source has a verified redistribution policy entry. Product alerts are evidence and still require publish approval before signed webhook delivery.

Every ingestion keeps backward-compatible aggregate skip counters and now also groups those counters by detector and reason (`world-event`, `correlation`, `sec-late-filing`, `grid-power`, `macro-surprise`, or `hormuz-transit`; `notRedistributable`, `belowThreshold`, `unverifiable`, or `unsupported`). The Atlas console renders the aggregate diagnostics so operators can distinguish license denials from weak signals and malformed detector inputs while labeling precision; malformed missing/non-numeric required facts are distinct from below-threshold candidates; the counters are diagnostics only and do not weaken the default-deny policy.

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

## Operator labeling and precision

The protected Atlas cockpit (`#atlas`, served only on loopback with the Meridian UI header) exposes the newest derived alerts with `correct`, `false`, and `unclear` labels. Labels are append-only rows in `runtime/atlas-alerts/labels.jsonl`; the newest label for an alert wins. Each newly appended row is validated against `contracts/AlertLabel.schema.json` before writing. The schema requires an ISO timestamp, the labeled `alertId`, one of `true_positive` / `false_positive` / `unclear`, bounded operator identity, and normal event provenance fields (`centerId`, `mode`, `source`, `sourceRef`). `atlasAlertsReport` computes per-alert-type precision as `true_positive / (true_positive + false_positive)` over the full alert journal and excludes `unclear` from that denominator while still counting it toward label coverage. Each type also reports labeled/decided counts, coverage, first/last label time, distinct label days, span progress toward fourteen days, and a truthful `insufficient-labels` / `insufficient-decided-labels` / `insufficient-history` / `below-precision-target` / `acceptance-evidence` state. `labelAcceptance` summarizes accepted types and the exact insufficient-evidence rows. The report also exposes `labelQueue` and `labelQueueSummary` to accelerate manual triage without auto-labeling: unresolved alerts are sorted unlabeled before unclear, then by critical/warning/info severity, product type before correlation/world/other within the same severity, and oldest evidence first. Each queue item carries a fixed-field evidence packet made only from the derived alert type, source reference, timestamp, severity, provenance, entity references and alert message; it does not copy raw source payloads. The console shows the unresolved/unlabeled/unclear counts and uses native keyboard-focusable buttons for explicit operator labels. When focus is inside an alert row, `j`/`k` or arrow keys move between rows and `c`/`f`/`u` explicitly append correct/false/unclear labels; key repeat is ignored for labels and after append-and-refresh, focus recovery targets the next visible row when available and otherwise the first row in the same queue or audit section. `labelAudit` adds append-only history visibility without changing latest-wins labels: per type it counts labeled alerts, label rows, multi-label alerts, alerts that ever became unclear, alerts currently unclear, and contradictory alerts where both `true_positive` and `false_positive` appear in history. Bounded contradiction examples include aggregate label counts, a transition count, the last six append-only label/time entries, fixed-field derived evidence packets, and explicit manual relabel controls. Examples whose latest label is `unclear` are marked as needing resolution and sort before latest-decided contradictions; this is derived only from latest-wins label state, not a separate acknowledgement. They are manual audit signals, not auto-labeling or automatic rejection. This is the measurement foundation for the M6.3 acceptance gate; the gate itself still requires two weeks of real operator labels and at least 70% precision per alert type, so it must not be marked complete from implementation alone.
