# Meridian / local research desk

Run `Launch Meridian.cmd` for the Edge app or `node server.mjs` with Node 24.
Open http://127.0.0.1:4317/#memory for the notebook. `Open Vault.cmd` opens
the same files in Obsidian. If an existing Obsidian profile does not know
the vault, choose **Open folder as vault** and select `meridian\vault`.

## Memory

- Create personal notes in the vault root. Use unique titles and `[[links]]`.
  The web editor stores Markdown directly; prior versions from web edits
  are in `runtime/revisions`. Obsidian edits appear on the next dashboard
  refresh. Close any modal and leave the search field to resume polling.
- `vault/Graphify` is generated, not a place for personal notes. Open
  `Graphify/graph.canvas` in Obsidian. `Refresh Graph.cmd` uses Graphify
  0.9.130 to reindex the sibling Geo Intelligence broker crate and export
  its code graph. Restart the server after refreshing. No model is used for
  code extraction. For a CLI query from this directory:
  `.venv\Scripts\graphify.exe query "ExitDecision" --budget 500`.
- Each worker receives excerpts from up to four matching or neighboring
  notes, plus code references. Retrieval uses keyword ranking and one-hop
  links, not embeddings. Inspect `runtime/<job-id>/input.json` for the exact
  selected material. Completed reports link back to their source notes.
- Keep secrets out of notes. Back up `vault` and `runtime` privately; they
  are local, unencrypted and ignored by Git. Provider profiles may contain
  credentials. This is not cloud sync.

## Runs

Default: local JCode 1.7.0 with Ollama `qwen3.5:9b`. `rules` produces fixed
reports without inference. Up to three jobs run together; Risk waits for
the other roles. Jobs have individual working folders, a five-minute limit
and no JCode tools. These are processes under your account, not VMs.
Interrupted runs are marked on restart and can be run again.

External providers are off by default. To opt in to a JCode provider, set
`$env:JCODE_HOME="$pwd\runtime\providers\openrouter"` in PowerShell here,
run `.\jcode.exe login --provider openrouter`, set
`$env:MERIDIAN_PROVIDERS="openrouter"` and start `node server.mjs`.
Use the provider ID and model in New mission. These jobs share their
provider profile. The enabled provider receives prompt context including
private note excerpts. Only local Ollama and rules were tested.

The market lab caches Yahoo Finance daily adjusted closes. The archive is
read from the sibling trading desk's `intelligence/latest.md`, without
starting or changing its live runtime. Historical replays, not orders.


## Unified ledger and costs

The local SQLite ledger is `runtime/ledger.sqlite` (ignored by Git). Import
sas or mooney records with the tools in `tools/import-*-ledger.mjs`. Import
LLM, API, hosting and data expenses as cashflows with:

```bash
node tools/import-cost-ledger.mjs --csv=costs.csv
```

CSV headers: `date,provider,cost_type,amount,center,description` (plus optional
`currency,mode,source_ref,account_id`). Positive cost amounts are stored as
negative cashflows. Missing `center` defaults to the `OPS` center. Re-running
an import is idempotent. API-derived provider cost JSON can be imported with
`--provider-json=file --provider=name`; a provider cost endpoint can be read
with `--provider-url=... --provider=name`, using `<PROVIDER>_API_KEY` from the
environment when present. Monthly grouped costs are visible on the Overview
cost-ledger card and at `/costs`.


Runtime writers can heartbeat pipeline stations without exposing trading
authority:

```bash
node tools/pipeline-heartbeat.mjs --desk=PC3 --station=listener --detail="order-status listener connected"
```

The Pipeline view polls every five seconds. Fresh heartbeats (10 seconds or
less) are active, explicit operator/risk stops are blocked, stale heartbeats
become blocked after five minutes, and missing runtimes remain idle. Ledger
activity is only a fallback for listener/executor/exit-manager stations.

The Budget view reads the same ledger at `/budgets` and separates paper/live
usage per center. Defaults use the documented PC3 clamps ($200/order,
$450/day) and conservative PC4 maker clamps; operators can override them in
`runtime/budgets.json` (ignored by Git) without changing broker authority.
Bars show same-day cap-consuming buy orders, cards surface orders that would
cross the per-trade or daily cap, and skipped counts derive from rejected
ledger orders rather than a parallel counter.

The P&L view reads `/pnl` from the same SQLite ledger. Signed operating
cashflows (`pnl`, `rebate`, `fee`) become revenue when positive and cost when
negative, so `revenue - cost` reconciles exactly to net to the cent. Paper and
live modes are separate per center and in the global rollups. Deposits,
withdrawals and transfers are reported as capital movement, never operating
profit or cost.

## Always-on runtime stack

For a host with sibling checkouts of `bliss-intelligence`, `sas-geo-intelligence` and `Compositum-Evolute`, copy `infra/stack.env.example` to `infra/stack.env` for non-secret tunables, inject secrets into the environment from the secrets manager, then run `./infra/stack.sh`. The compose stack starts PostgreSQL/Redis, wwv-server, mooney paper + recorder, Bliss, and the Slack bridge with restart policies; see `docs/runtime-stack.md`. Live trading autonomy stays off.

## Approval gate

Live orders, publishes and clamp changes are represented as approval requests,
never executed directly by this research server. Requests expire 30 minutes
after creation. Operators can approve or reject them in the Approvals view or
in Slack with `approve ap-xxxxxxxxxx` / `reject ap-xxxxxxxxxx` inside the
approval thread. Every request and decision is appended to the sealed corpus;
secret-looking payload fields are redacted before storage.

Protected executors must call `POST /approvals/check` with the approval `id`,
expected `kind` and `actionRef` immediately before acting. Pending, rejected,
expired or mismatched approvals fail closed, so no live action should execute
without a matching approved record.

## Grader eval

`grader.mjs` scores signals, theories and deliverables from 0-10 across
relevance, evidence, type fit, actionability and risk/invalidation. Worker
outputs marked off-task or scoring below 4 are treated as failures, so Omni
falls through the normal provider chain instead of accepting a bad answer.
Completed job details show the grader score.

The frozen 20-brief acceptance set lives in `evals/grader-briefs.json`. Run
`npm run eval:grader` for the deterministic rules provider. With
`LOCAL_LINK_TOKEN` configured, `npm run eval:grader:all` also uses the free
local Ollama worker. Latest medians and off-task rates are reported in
`docs/grader-eval.md`; the gate requires an off-task rate below 5%.

## Corpus workspace

The Workspace view places the growing brain, a sealed-note reader and a
corpus-grounded chat panel side by side. Clicking a neuron or citation opens
its full entry; terms from the latest question are highlighted in the note.
Chat uses `POST /workspace-chat`, which packs ranked sealed-corpus excerpts
under a 900-token budget, deduplicates repeated evidence and cites full
`entry:<sha256>` ids. It does not invent an answer when the corpus has no
matching evidence.

## Visual cockpit verification

`npm run visual:verify` starts the local server on an isolated port, opens every
routed cockpit in headless Chrome, captures desktop screenshots and rendered
DOM evidence, and writes `runtime/visual-verification/index.html` plus
`report.json`. A view fails if its title or key health/gate evidence is absent,
if its screenshot is empty, or if the combined screenshot+DOM probe exceeds the
five-second cockpit budget. Runtime screenshots are evidence artifacts and are
not committed.

## Post-trade attribution

`GET /attribution` reconstructs closed PC3 round trips from the unified
ledger. Each closed position carries a theory id, initial-risk R and a
cent-reconciling thesis/timing/haircut/exit split. The frozen sas audit
fixture reproduces the historical 3W/7L ≈ -$43 sample (actual reconstructed
net -$41.84); details are in `docs/attribution-audit.md` and
`docs/attribution-audit.json`.

## Expectancy verdicts

`GET /expectancy` groups round trips by center and strategy, then reports mean
R plus deterministic 90% bootstrap confidence intervals. A strategy is
promotable only with at least five round trips and a CI entirely above zero;
negative/inconclusive strategies can never be promoted. `POST
/expectancy/file-recommendations` files eligible recommendations into the
sealed approval inbox as `clamp-change` requests. They are evidence and operator
review prompts only: no clamp, autonomy or trading parameter is auto-applied.

## Vigil Letter

`GET /letter/preview` builds the weekly Vigil Letter draft from completed
graded Research jobs, `vault/Signals digest.md`, theory-linked attribution and
expectancy verdicts. `POST /letter/file` files it as a sealed `publish`
approval; the server also checks once an hour and files automatically on
Friday. The action is idempotent per ISO week, `autoSend` is always false, and
the mandatory education/research disclaimer must be the final block or filing
fails. Operator approval is required before any send exists.

## Private access

Loopback only. No app login or public endpoint. For another device with
an existing trusted SSH connection to this PC, forward the same port:
`ssh -N -L 127.0.0.1:4317:127.0.0.1:4317 user@private-host`.
Open http://127.0.0.1:4317 on that device. SSH hosting and cloud deployment
are not configured by this project. Do not forward this port publicly.

## Slack (optional)

1. Sign into https://api.slack.com/apps. Create New App > From a manifest.
   Choose your workspace and paste the JSON from `slack/manifest.json`.
   Review and create it. Install to Workspace under OAuth & Permissions.
2. Basic Information > App-Level Tokens > Generate Token and Scopes:
   select `connections:write`. This gives an `xapp-` token. The Bot User OAuth
   Token (`xoxb-`) is under OAuth & Permissions. Keep both out of chat.
3. Create a private channel, invite Meridian, copy the channel ID from channel
   details and your own member ID from your profile menu.
4. Start Meridian. Run `Connect Slack.cmd`, enter IDs and tokens locally,
   and type CONNECT to opt in. Keep one bridge running. On Windows the
   SecureString fields in `runtime/slack-profile.xml` use user-bound DPAPI.
   To change settings, close the bridge and move that file aside privately.
5. Mention the bot using Slack autocomplete. `@Meridian run all: Review the
   current ticker` runs all five roles. `@Meridian run research,risk: Evaluate
   turnover` selects two. Reply in a completed thread with `@Meridian ask
   editorial: Draft a brief` to pass the last batch's findings. `@Meridian
   status` checks jobs. The ticker is selected in the local dashboard.

One shared bot, one operator and one channel. No history or DM scopes.
The bridge only posts replies to Slack missions, not other dashboard jobs.
Reports can include private notes and research; only invite trusted readers.
The local broker is not connected. Run `node --test slack/team.test.mjs`
for offline tests. Reinstall bridge packages via `npm ci` in `slack`.

## Operations

- [Isolated workers](docs/isolated-workers.md)

## Author

Maintained by [Thomas Powell](https://thomaspowell.dev/) — artificial intelligence engineer at SAS. [Thomas Powell — Artificial Intelligence Engineer on LinkedIn](https://www.linkedin.com/in/twpow/) · [Writing](https://thomaspowell.dev/writing/) · [Project appendix](https://thomaspowell.dev/projects/#bliss-intelligence)
