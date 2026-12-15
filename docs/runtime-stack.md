# Always-on runtime stack

`infra/stack.sh` is the single entrypoint for the M2.2 runtime stack. It starts PostgreSQL, Redis, the sas `wwv-server` (including its embedded broker/exit-engine runtime), the Compositum mooney paper loop, the continuous Kalshi recorder, the Bliss server, and the Slack bridge. Every service uses `restart: unless-stopped`, so critical loops do not depend on an agent session.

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

Inject `POSTGRES_PASSWORD`, `BETTER_AUTH_SECRET`, `CROSS_SERVICE_SECRET`, `SLACK_CHANNEL`, `SLACK_OPERATOR`, `SLACK_BOT_TOKEN` and `SLACK_APP_TOKEN` into the shell from the secrets manager before starting the stack. Never write those values to `infra/stack.env`, commit them, or paste them into chat. `POSTGRES_PASSWORD` and `BETTER_AUTH_SECRET` must be random local values even though PostgreSQL is not exposed outside the compose network; neither has a fallback. `CROSS_SERVICE_SECRET` is a random shared HMAC secret used only inside the compose network for signed service-to-service reads. Slack tokens remain process environment only; the container does not use the Windows DPAPI profile.

## Start and verify

```bash
./infra/stack.sh
docker compose --env-file infra/stack.env -f infra/docker-compose.yml ps
```

Then verify:

- `curl http://127.0.0.1:4317/brain-summary` — Bliss cockpit API
- `curl http://127.0.0.1:8080/api/health` — wwv-server
- `docker compose --env-file infra/stack.env -f infra/docker-compose.yml logs mooney-recorder` — recorder cycles and errors
- `docker compose --env-file infra/stack.env -f infra/docker-compose.yml logs slack-bridge` — Slack connection

Both web ports bind only to host loopback. Remote access remains a separate private-tunnel task (M4.12); do not publish these ports publicly.

## Mindstream ingest

The Bliss server polls Mindstream sources every 90 seconds and appends schema-validated `Signal` events to `runtime/mindstream-events/Signal.jsonl`: sas desk option signals, vault pulse-feed notes, wwv `/api/service/market-intelligence` through the signed cross-service interface, Kalshi BTC/ETH/SOL 15-minute markets, and Polymarket active markets. Rows dedupe by `sourceRef`; contract-invalid rows are written to `runtime/mindstream-events/quarantine/Signal.jsonl` instead of the event log. `GET /mindstream-ingest` reports per-source rows, dedupe/quarantine counts, freshness and errors; `GET /mindstream` merges the newest Signal cards into the radial cockpit.

Compose puts only `wwv-server` and `bliss-server` on the additional internal `wwv-api` network. The wwv image carries the complete indexed catalog of tens of thousands of source packages; compose activates a selective public-data set (GDELT, NASA EONET, NOAA alerts/buoys/aurora, Hormuz, FAA, USGS/Smithsonian volcanoes, world/geopolitical news, OpenSky aircraft, Finnish trains, and world ports) through `WWV_ENABLED_SOURCES` rather than imposing thousands of upstream requests by default. The Atlas cockpit exposes searchable catalog discovery and operator-triggered per-source activation through the signed service API; a bounded signed entity firehose feeds Atlas live geo entities beyond the AI-ranked top events, and activation is intentionally per-source because `all` would mean tens of thousands of independent upstream feeds. Bliss seeds deduplicated sealed-corpus provenance notes for active Atlas source layers so entity evidence panels can cite the substrate, and converts that live signed API snapshot into the Atlas desk payload instead of treating the sas file export as the primary production path; the file-backed fixture remains a local fallback when the service secret is absent or wwv is unavailable. PostgreSQL, Redis, and the mooney services remain on `runtime-internal`; no extra host port is exposed.

## Heartbeat watchdog

The Slack bridge checks `runtime/loop-heartbeats.json` every 30 seconds. In the compose stack the sas `wwv-server` writes `PC3:exit-engine` and `PC3:desk_loop` heartbeats into the shared `bliss-runtime` volume. During the America/New_York market window, a missing, future-dated, or >5 minute stale heartbeat posts one Slack `PAGE` per stall; recovery rearms the alert. Off-hours stalls do not page.

For a non-compose sas runtime, set `WWV_LOOP_HEARTBEAT_FILE` to the same JSON file the Slack bridge reads. `node tools/loop-heartbeat.mjs --desk=PC3 --loop=exit-engine` can write fixture heartbeats for local verification.

## Data and upgrades

Named volumes retain the sealed corpus/runtime state, vault/mailbox writes, PostgreSQL, recorder archives, and mooney paper journals. To upgrade, pull the desired revision in each sibling repository and rerun `./infra/stack.sh`; compose rebuilds changed images and restarts only affected services.

The mooney services are public-data paper/recording loops only. No live trading autonomy is enabled by this stack. Slack missions default to the `omni` router: they use a local inference worker when one is installed and otherwise fall back to the deterministic rules provider, so the Linux container does not silently drop reports.

## Automated Edge Lab evidence input

The `underlying-bars` compose service continuously collects public fully elapsed underlying bars, stores them idempotently in `/data/chain-timeseries.sqlite3`, exports `/data/underlying-bars.json`, and refreshes `/data/options-spread.json` when chain snapshots exist. The volume is mounted read-only into `bliss-server` at `/edge-data`, and the coach loader prefers those externally refreshed adapter files over `runtime/edge-lab/*.json`. Missing chain snapshots are reported in collector output without fabricating rows; Robinhood chain evidence still requires separately configured credentials, so M3.4 is not complete from public bars alone.

The recorder volume is also mounted read-only into `bliss-server` at `/mooney-recorder`; the PC4 cockpit reads `gap-report.json` to show whether capture is fresh, how many book/error rows exist, and whether the 30-day soak is still the next gate. This is observability only and does not mark M3.1 complete early.

The sas desk `trading-desk/intelligence` directory is mounted read-only into `bliss-server` at `/sas-intelligence`, and `SAS_DESK_LATEST` points Mindstream ingest at the live desk snapshot. This wires desk signals into the same graded Signal-event stream without copying credentials or granting Bliss write access to the trading desk.
