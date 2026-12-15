# Always-on runtime stack

`infra/stack.sh` is the single entrypoint for the M2.2 runtime stack. It starts PostgreSQL, Redis, the sas `wwv-server` (including its embedded broker/exit-engine runtime), the Compositum mooney paper loop, the continuous Kalshi recorder, the underlying-bars Edge Lab input pipeline, the continuous sas desk snapshot producer, the Bliss server, and the Slack bridge. Every service uses `restart: unless-stopped` and has a container healthcheck, so critical loops do not depend on an agent session. The optional `remote` profile additionally starts `cloudflared` for private remote access.

## Layout

Clone the repositories as siblings:

```text
workspace/
  bliss-intelligence/
  sas-geo-intelligence/
  Compositum-Evolute/
```

## Configure

```bash
cd bliss-intelligence
cp infra/stack.env.example infra/stack.env   # optional non-secret tunables
```

Inject `POSTGRES_PASSWORD`, `BETTER_AUTH_SECRET`, `CROSS_SERVICE_SECRET`, `WWV_ADMIN_PASSWORD`, `SLACK_CHANNEL`, `SLACK_OPERATOR`, `SLACK_BOT_TOKEN` and `SLACK_APP_TOKEN` into the shell from the secrets manager before starting the stack. Never write those values to `infra/stack.env`, commit them, or paste them into chat. `POSTGRES_PASSWORD` and `BETTER_AUTH_SECRET` must be random local values even though PostgreSQL is not exposed outside the compose network; neither has a fallback. `CROSS_SERVICE_SECRET` is a random shared HMAC secret used only inside the compose network for signed service-to-service reads. `WWV_ADMIN_PASSWORD` is a random local runtime credential used by the desk snapshot producer to authenticate to the loopback-only wwv API; it is not a market/broker credential. Slack tokens remain process environment only; the container does not use the Windows DPAPI profile.

## Start and verify

```bash
./infra/evidence.sh
```

That is the one-command M2.2 evidence path: it invokes `infra/stack.sh` (`docker compose up --build -d`), waits for every required container (including `underlying-bars`) to become running and healthy, inspects only non-secret restart/health fields, checks the shared `PC3:exit-engine` heartbeat freshness, validates the underlying-bar Edge Lab export files, records the Slack bridge socket-state heartbeat, probes the two loopback HTTP health endpoints, writes `runtime/m2-2-runtime-evidence.json`, and exits nonzero if any check fails. With operator Slack credentials, Slack evidence requires a fresh connected Socket Mode heartbeat. With the documented local dummy tokens, Slack evidence is explicitly scoped to container presence, restart policy, and observed restart activity because real Slack auth is impossible; the artifact names that scope instead of claiming socket validation. The evidence file intentionally omits environment variables and full container inspect output because those can contain secrets.

Useful focused commands while debugging:

- `docker compose --env-file infra/stack.env -f infra/docker-compose.yml ps` — service state, health and uptime
- `curl http://127.0.0.1:4317/brain-summary` — Bliss cockpit API
- `curl http://127.0.0.1:8080/api/health` — wwv-server
- `docker compose --env-file infra/stack.env -f infra/docker-compose.yml logs mooney-recorder` — recorder cycles and errors
- `docker compose --env-file infra/stack.env -f infra/docker-compose.yml logs slack-bridge` — Slack connection
- `./infra/evidence.sh --no-up` — re-check an already running stack without rebuilding/restarting it
- `npm run verify:restart` — isolated restart-on-failure proof in the separate `bliss-restart-evidence` compose project
- `npm run verify:mindstream` — verify that current M2.9 evidence is fresh, internally consistent, and backed by four fresh-production sub-two-minute lanes
- `npm run verify:quota` — write machine-readable M2.10 quota-governor evidence to `runtime/m2-10-quota-evidence.json`; the running server refreshes the same artifact after every recorded pulse/sweep/agent-job/off-hours cycle, and the report reconciles bounded per-cycle budget events with daily counters, flags automatic off-window work, counts cap-reached/exceeded days, and remains `insufficient-history` until thirty distinct budget days are observed

The restart evidence harness statically verifies that every required production service has an accepted restart policy, then starts only `restart-canary` from `infra/docker-compose.restart-evidence.yml`. The canary is profile-scoped, uses a local cached Alpine image with `--pull never`, exits nonzero, has `network_mode: none`, is read-only, mounts no production volumes, and is stopped/removed afterward. A passing run writes `runtime/m2-2-restart-evidence.json` with `restartCount > 0`, the observed `on-failure` policy, cleanup exit codes, and no secret-bearing inspect output. This proves Docker restart-on-failure behavior without stopping or otherwise touching production containers; it is still local runtime evidence, not proof that production host secrets are configured.

Both web ports bind only to host loopback. The optional compose `remote` profile starts `cloudflared` with `CLOUDFLARE_TUNNEL_TOKEN` from the environment; do not publish these ports publicly outside that private tunnel path.

## Mindstream ingest

The Bliss server polls Mindstream sources every 90 seconds by default (`MINDSTREAM_INGEST_MS`, minimum 30 seconds) and appends schema-validated `Signal` events to `runtime/mindstream-events/Signal.jsonl`: sas desk option signals, vault pulse-feed notes, wwv `/api/service/market-intelligence` through the signed cross-service interface, Kalshi BTC/ETH/SOL 15-minute markets, and Polymarket active markets. Rows dedupe by `sourceRef`; contract-invalid rows are written to `runtime/mindstream-events/quarantine/Signal.jsonl` instead of the event log. `runtime/mindstream-events/Signal.first-seen.jsonl` is an append-only sidecar index of first valid ingestion time plus the source timestamp first observed; it does not change the `Signal` schema or stored event format. `GET /mindstream-ingest` reports per-source rows, dedupe/quarantine counts, current source-data age, stable pipeline first-seen latency, stale/no-new-evidence state and errors; `GET /mindstream` merges the newest Signal cards into the radial cockpit. Every ingest cycle also atomically refreshes `runtime/m2-9-mindstream-evidence.json` with the same acceptance counters and freshness semantics, so M2.9 evidence does not depend on a live UI observation. A source counts as flowing only when schema-valid evidence is present and its newest source data is inside its explicit freshness model. The default remains a conservative two-minute event-age window; sas desk signals use their declared two-hour `expiresAt` validity horizon, while Kalshi/Polymarket are labeled observation snapshots because their REST quotes are timestamped at collection time. The cockpit reports the model, window, source age, and deduped/no-new state so a valid-but-unchanged input is not hidden or misrepresented as fresh upstream activity. First-seen latency evidence is decomposed into production-to-first-seen latency plus time since that first observation, whose sum is reported as first-observed evidence age, together with a measurement basis: `measured-this-cycle` for newly established proof, `first-seen-carryover` for stable historical proof on a reread, or `unknown-provenance` for pre-sidecar rows. Acceptance keeps the original two-minute boolean but also counts those bases among flowing sources and separates production evidence younger than two minutes from older validity carryover, so a green carryover is auditable rather than silently treated as fresh production. Current source-data age is still reported separately because reobserved market snapshots can have a fresh current observation while their first-observed latency proof is old carryover. Acceptance now also has an explicit fresh-production gate: `freshProductionUnder2Min` is green only when all flowing evidence keeps first-seen latency under two minutes and at least four flowing sources were themselves produced within two minutes, so declared-validity carryover cannot silently keep continuous acceptance green. The server exposes the actual ingest poll interval (`MINDSTREAM_INGEST_MS`, default 90 seconds); the cockpit and mission evidence treat ingest evidence older than two poll intervals plus thirty seconds as stale rather than current. `npm run verify:mindstream` independently reads `runtime/m2-9-mindstream-evidence.json`, recomputes source-count, latency, and fresh-production consistency, rejects missing/malformed/stale/inconsistent evidence, and atomically writes `runtime/m2-9-mindstream-verification.json`; this verifies current continuous evidence freshness, not the external M2.2 production host/secrets dependency. Each source also carries `nextAction`, an evidence-scoped operator hint rather than root-cause proof: `await-first-ingest`, `restore-input`, `check-producer-output`, `inspect-quarantine`, `restore-fresh-production`, `reobserve-provenance`, `unknown-latency`, `investigate-latency-gap`, `inspect-source-error`, or `none`. The cockpit suppresses healthy/initial actions and shows the rest as chips so stale valid carryover, quarantined rows, missing inputs, sparse producer output, unknown provenance, and latency gaps have distinct next inspection paths without changing acceptance semantics. Producer cadence evidence is reported separately as `producerCadenceMs`, `producerOutputModel`, and `producerCadenceBasis`: compose propagates the actual `DESK_SYNC_LOOP_MINUTES` value into Bliss as `SAS_DESK_PRODUCER_MINUTES`, the server passes its real `PULSE_MS` scheduler interval, and market snapshots use the Mindstream collection interval while explicitly denying that this is an upstream publisher cadence. wwv generation cadence remains null because the service interface does not expose it. Cadence is diagnostic context, not proof that the producer ran, not guaranteed publication cadence for opportunistic pulse output, and not an acceptance relaxation. Generated intelligence freshness is stricter for sas/wwv: an exact semantic fingerprint of source, symbol, direction, confidence, and thesis excludes timestamp, expiry, id, and sourceRef. If the newest generated row is an exact carryover reissued with a fresh timestamp, it is labeled `semantic-carryover`/`SEMANTIC CARRYOVER` and cannot satisfy fresh-production acceptance; this detects timestamp rotation gaming through overlapping validity windows but is exact equality evidence, not a semantic similarity judgment; a repeat after the prior validity horizon may be novel again. Market observation snapshots are exempt because an unchanged quote can still be a fresh current observation.

Compose puts only `wwv-server` and `bliss-server` on the additional internal `wwv-api` network. The wwv image carries the complete indexed catalog of tens of thousands of source packages; compose activates a selective public-data set (GDELT, NASA EONET, NOAA alerts/buoys/aurora, Hormuz, FAA, USGS/Smithsonian volcanoes, world/geopolitical news, OpenSky aircraft, Finnish trains, and world ports) through `WWV_ENABLED_SOURCES` rather than imposing thousands of upstream requests by default. The Atlas cockpit exposes searchable catalog discovery and operator-triggered per-source activation through the signed service API; a bounded signed entity firehose feeds Atlas live geo entities beyond the AI-ranked top events, and activation is intentionally per-source because `all` would mean tens of thousands of independent upstream feeds. Bliss seeds deduplicated sealed-corpus provenance notes for active Atlas source layers so entity evidence panels can cite the substrate, and converts that live signed API snapshot into the Atlas desk payload instead of treating the sas file export as the primary production path; the file-backed fixture remains a local fallback when the service secret is absent or wwv is unavailable. PostgreSQL, Redis, and the mooney services remain on `runtime-internal`; no extra host port is exposed.

## Service health model

- PostgreSQL and Redis use their native readiness probes.
- `wwv-server` is healthy only when `/app/runtime/loop-heartbeats.json` contains a `PC3:exit-engine` timestamp no older than 180 seconds. Compose explicitly keeps `WWV_DISABLE_AI_INTELLIGENCE=false` and `WWV_DISABLE_DESK_LOOP=false`, so the broker exit cycle and desk loop start inside the server container rather than in any agent session.
- `underlying-bars` is healthy only while `underlying-bars.json`, `options-spread.json`, and `spy-rules.json` exist, parse as JSON, and remain fresh relative to `UNDERLYING_BARS_LOOP_MINUTES`. This proves pipeline liveness/input freshness only, not trading-edge completeness.
- `mooney-recorder` is healthy only while `recorder-state.json` records fresh capture cycles; `mooney-paper` is healthy only while its current paper JSONL journal is fresh. Both remain public-data paper/recording loops.
- `desk-sync` is healthy only while the runtime-volume `intelligence/latest.md` snapshot exists, is nonempty, and is no older than 210 seconds. It deliberately disables scanner/chain side jobs in this service so the one-minute freshness loop is a lightweight producer rather than a credential-heavy trading scan.
- `bliss-server` probes its loopback cockpit API inside the container network.
- `slack-bridge` writes `runtime/slack-bridge-heartbeat.json` every few seconds after startup, including the current `socketModeConnected` value from the Socket Mode websocket. Its healthcheck requires both a fresh heartbeat and `socketModeConnected=true`.
- `cloudflared` uses `cloudflared tunnel ready` against its loopback-only metrics endpoint when the optional `remote` profile is enabled.

Slack validation limitation: dummy or malformed Slack tokens cannot complete Slack `auth.test` or establish a real Socket Mode connection, so local validation must not claim end-to-end Slack authentication, mention delivery, or paging. The healthcheck is still truthful because an invalid token prevents the bridge from reaching `socketModeConnected=true`; evidence explicitly records that end-to-end Slack delivery was not proven.

## Heartbeat watchdog

The Slack bridge checks `runtime/loop-heartbeats.json` every 30 seconds. In the compose stack the sas `wwv-server` writes `PC3:exit-engine` and `PC3:desk_loop` heartbeats into the shared `bliss-runtime` volume. During the America/New_York market window, a missing, future-dated, or >5 minute stale heartbeat posts one Slack `PAGE` per stall; recovery rearms the alert. Off-hours stalls do not page.

For a non-compose sas runtime, set `WWV_LOOP_HEARTBEAT_FILE` to the same JSON file the Slack bridge reads. `node tools/loop-heartbeat.mjs --desk=PC3 --loop=exit-engine` can write fixture heartbeats for local verification.

Focused M2.3 integration evidence is available without Slack credentials:

```bash
node tools/verify-watchdog-integration.mjs
```

The harness writes `runtime/m2-3-watchdog-evidence.json`. It uses a post-capture fake Slack Web client at the exact production `slack/watchdog-post.mjs` factory wired into `slack/bridge.mjs`, then simulates the exit-engine heartbeat timeline. It proves that a pre-stale heartbeat does not page, the first market-hours page is captured 330 seconds after the last fresh heartbeat, repeated stalled ticks do not duplicate it, recovery rearms the alert so a later stall pages again, and an off-hours stale heartbeat does not page. This is not real Slack delivery evidence: no Slack network request, real token, Socket Mode connection, or external paging path is used or claimed.

## Data and upgrades

Named volumes retain the sealed corpus/runtime state, vault/mailbox writes, PostgreSQL, recorder archives, underlying-bar exports, and mooney paper journals. To upgrade, pull the desired revision in each sibling repository and rerun `./infra/stack.sh`; compose rebuilds changed images and restarts only affected services.

The mooney services are public-data paper/recording loops only. No live trading autonomy is enabled by this stack. Slack missions default to the `omni` router: they use a local inference worker when one is installed and otherwise fall back to the deterministic rules provider, so the Linux container does not silently drop reports.

## Automated Edge Lab evidence input

The `underlying-bars` compose service continuously collects public fully elapsed underlying bars, stores them idempotently in `/data/chain-timeseries.sqlite3`, exports `/data/underlying-bars.json`, and refreshes `/data/options-spread.json` when chain snapshots exist. Exported options rows carry deterministic chain `dataQuality` severity/flags plus any persisted aggregate quote-quality counts with `qualityPolicy: report-only-not-filtered`; the Bliss Engines cockpit summarizes those counts as evidence quality, not as a silent filtering/edge decision. The volume is mounted read-only into `bliss-server` at `/edge-data`, and the coach loader prefers those externally refreshed adapter files over `runtime/edge-lab/*.json`. Missing chain snapshots are reported in collector output without fabricating rows; Robinhood chain evidence still requires separately configured credentials, so M3.4 is not complete from public bars alone.

The recorder volume is also mounted read-only into `bliss-server` at `/mooney-recorder`; the PC4 cockpit reads `gap-report.json` to show whether capture is fresh, how many book/error rows exist, and whether the 30-day soak is still the next gate. This is observability only and does not mark M3.1 complete early.

The `desk-sync` service runs `trading-desk/tools/desk_sync.py` every minute by default (`DESK_SYNC_LOOP_MINUTES`) against the internal loopback-only wwv API. The sas repository is mounted read-only at `/sas`; generated artifacts are written through `DESK_SYNC_OUTPUT_ROOT=/data` into the shared `desk-sync-data` runtime volume. Explicit local bootstrap is limited to the compose-only `WWV_DESK_BOOTSTRAP_ADMIN=1` path and uses the injected local `WWV_ADMIN_PASSWORD`; production operators can instead create the admin through normal setup and inject the same credential. `bliss-server` mounts that volume read-only at `/sas-desk-output`, with `SAS_DESK_LATEST` and `SAS_ORDERS` pointing at its generated intelligence/performance artifacts; compose also propagates the same desk loop minutes as `SAS_DESK_PRODUCER_MINUTES` so Mindstream cadence evidence tracks the configured producer rather than a hard-coded assumption. This wires desk signals into the same graded Signal-event stream without copying broker credentials, granting Bliss write access to the trading desk, or treating source-tree files as runtime state.
