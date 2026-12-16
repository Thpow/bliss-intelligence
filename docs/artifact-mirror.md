# Fixture-only M4 artifact mirror

`corpus/artifact-mirror.mjs` is a local, append-only verification foundation for later artifact replication. It does not contact sas, a broker, a trading service, or any network endpoint. `createJsonlFixturePuller(path)` reads local JSONL fixtures. `createJsonResponsePuller(response)` adapts already-supplied JSON or a response-like object's `json()` result; it does not make the request.

Each input must carry the sas trading artifact contract v1 envelope fields: `schemaVersion`, `artifactType`, `streamId`, `runtimeGeneration`, `sequence`, `artifactId`, `payloadHash`, `prevArtifactHash`, `observedAt`, `sourceUpdatedAt`, `emittedAt`, `producer`, and `payload`. `artifactType` must be one of the v1 artifact types, `runtimeGeneration` must be a nonnegative integer, a generation starts at sequence 0, `observedAt` and `emittedAt` must be parseable timestamps, and nullable `sourceUpdatedAt` must be null or a parseable timestamp. Canonical JSON is UTF-8 with recursively sorted keys and no insignificant whitespace. `payloadHash` is SHA-256 over canonical `payload`; the chain hash is SHA-256 over the canonical complete artifact after removing `prevArtifactHash`. Economic decimal values must be strings.

Use `streamId` as the complete namespace identity, including paper/live mode and an opaque account namespace (for example, `paper:acct-opaque-42:orders`). Do not put credentials, account values, tokens, or other secrets in the stream identifier or artifact. Keys containing sensitive names such as authorization, cookie, secret, token, credential, password, raw account number, API/access key, or private key are rejected. The nonsensitive contract field `accountFingerprint` is explicitly allowed. The mirror never normalizes away namespace components.

The default runtime directory is `runtime/artifact-mirror/` (ignored by Git). `artifacts.jsonl` stores verified artifacts with their derived chain hashes; each append is fsynced and guarded by a local writer lock. `events.jsonl` is a separately hash-chained append-only audit trail. Repeated identical `(streamId, runtimeGeneration, sequence)` deliveries do not append. Conflicting reuse, gaps, payload tampering, chain breaks, and stored-journal corruption are rejected and recorded as divergences. A rejected gap or hash-break is marked reconciled only after the exact sequence is replayed and verified; conflicting sequence reuse and on-disk corruption remain unresolved for explicit operator investigation. A new runtime generation has its own high-water and chain, and emits a generation-start event when a prior generation exists.

`highWater(dir)` returns one checkpoint per `(streamId, runtimeGeneration)` for outage/resume. Pullers accept that list as `{highWater}` and return only later fixture sequences. A generation starts at sequence 0 and must continue contiguously. Run the local proof harness with:

```sh
npm run verify:artifact-mirror
```

The harness uses temporary files only; it has no credentials, live endpoints, or trading mutation.

`GET /artifact-mirror` exposes a read-only operator snapshot for the Evidence cockpit. It is backed by `mirrorSnapshot`, which returns high-water marks, generation/type summaries, bounded envelope-only recent artifact metadata, and bounded integrity events. Artifact payloads are deliberately not copied into the cockpit response. An empty mirror renders as a truthful ghost hash-chain scaffold: no broker fact or execution evidence is claimed before verified sequence-zero input exists.

## Fixture-only shadow data gate panel

`corpus/shadow-data-gate.mjs` projects a local copy of the sas `/api/ai/execution/theories/shadow-data-gate` response from `runtime/sas-shadow-data-gate.json` (or `SAS_SHADOW_DATA_GATE_FIXTURE`). It never contacts sas, a broker, or any network endpoint. `GET /sas-shadow-data-gate` returns only bounded measurement/gate fields needed by the Evidence cockpit. Missing, malformed, oversize, or schema-inconsistent fixture data is `unavailable`; files older than five minutes are `stale`. The cockpit labels both states explicitly and never treats fixture content as live broker readiness.

Run the focused proof with:

```sh
npm run verify:shadow-data-gate
```

## Opt-in sas read-only replication

`corpus/sas-mirror-connector.mjs` is the narrow bridge from sas evidence into the local mirror. It is disabled unless `SAS_MIRROR_CONNECTOR=true` and uses the existing `WWV_API_URL` plus `CROSS_SERVICE_SECRET` service credential. The connector performs only authenticated GET requests to `/api/service/artifact/stream` and `/api/service/theories/shadow-data-gate`; it performs no trading, broker, order, cancel, or activation calls. `SAS_MIRROR_SYNC_MS` optionally changes the 60-second poll cadence within a 15-second to 10-minute bound.

Replicated artifacts still pass through the local mirror's hash-chain, sequence, forbidden-key, and economic-decimal validation before being persisted. Connector state is exposed read-only at `GET /sas-mirror-connector` and rendered in Evidence as replication health only — never as live broker readiness or execution authority. The connector writes only the bounded shadow-gate projection consumed by the cockpit; it remains a local fixture projection and becomes stale/unavailable under the same rules whether it was copied manually or by the connector. Connector status never stores the service secret.

Run the connector proof with:

```sh
npm run verify:sas-mirror-connector
```

## sas integration status

The mirror now accepts the sas v1 envelope shape and has been smoke-tested against a writer-generated simulated sas stream containing a `runtime-ownership-event`, `broker-order-transition`, and nullable-`sourceUpdatedAt` `broker-position-instance`. Mid-stream bootstrap still requires a trusted checkpoint or complete contiguous replay; that remains unresolved before any live connection. This module remains fixture-only and must not contact sas, brokers, or network endpoints itself.
