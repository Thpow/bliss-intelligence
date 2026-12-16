# Fixture-only M4 artifact mirror

`corpus/artifact-mirror.mjs` is a local, append-only verification foundation for later artifact replication. It does not contact sas, a broker, a trading service, or any network endpoint. `createJsonlFixturePuller(path)` reads local JSONL fixtures. `createJsonResponsePuller(response)` adapts already-supplied JSON or a response-like object's `json()` result; it does not make the request.

Each input must carry the documented envelope fields: `schemaVersion`, `artifactType`, `streamId`, `runtimeGeneration`, `sequence`, `artifactId`, `payloadHash`, `prevArtifactHash`, `observedAt`, `sourceUpdatedAt`, `emittedAt`, `producer`, and `payload`. Canonical JSON is UTF-8 with recursively sorted keys and no insignificant whitespace. `payloadHash` is SHA-256 over canonical `payload`; the chain hash is SHA-256 over the canonical complete artifact after removing `prevArtifactHash`. Economic decimal values must be strings.

Use `streamId` as the complete namespace identity, including paper/live mode and an opaque account namespace (for example, `paper:acct-opaque-42:orders`). Do not put credentials, account values, tokens, or other secrets in the stream identifier or artifact. Keys containing `secret`, `account`, `token`, `credential`, `password`, `apiKey`, `accessKey`, `privateKey`, or `authorization` are rejected. The mirror never normalizes away namespace components.

The default runtime directory is `runtime/artifact-mirror/` (ignored by Git). `artifacts.jsonl` stores verified artifacts with their derived chain hashes; each append is fsynced and guarded by a local writer lock. `events.jsonl` is a separately hash-chained append-only audit trail. Repeated identical `(streamId, runtimeGeneration, sequence)` deliveries do not append. Conflicting reuse, gaps, payload tampering, chain breaks, and stored-journal corruption are rejected and recorded as divergences. A rejected gap or hash-break is marked reconciled only after the exact sequence is replayed and verified; conflicting sequence reuse and on-disk corruption remain unresolved for explicit operator investigation. A new runtime generation has its own high-water and chain, and emits a generation-start event when a prior generation exists.

`highWater(dir)` returns one checkpoint per `(streamId, runtimeGeneration)` for outage/resume. Pullers accept that list as `{highWater}` and return only later fixture sequences. A generation starts at sequence 0 or 1 and must continue contiguously. Run the local proof harness with:

```sh
npm run verify:artifact-mirror
```

The harness uses temporary files only; it has no credentials, live endpoints, or trading mutation.

## Later sas integration questions

- Confirm the exact sas v1 types and timestamp constraints for `schemaVersion`, `runtimeGeneration`, `sequence`, `producer`, and `payload`.
- Confirm whether a generation's first sequence is 0 or 1 and how a consumer bootstrapping mid-stream obtains a trusted prior hash/checkpoint.
- Confirm how sas encodes paper/live and opaque account namespace in `streamId`, and whether its envelope can avoid sensitive field names and values.
- Confirm whether source delivery can replay a complete contiguous range after an outage and how a consumer should record operator resolution for conflicting sequence reuse.
