# Meridian agent protocol

## Steering mailbox (check FIRST, check OFTEN)

The operator steers via `mailbox/inbox/*.md` — files can arrive at any time
from Explorer, the web UI (`/steer`), or Slack (`@Meridian steer: ...`).

- Before starting any task and **between every phase/tool batch**, run
  `ls mailbox/inbox` (or equivalent). Non-empty means new directives.
- Read each file fully. `priority: high` on line 1 means stop current work,
  checkpoint state (what's done, what's mid-edit, what to resume), and handle
  the directive first.
- After handling a file, move it to `mailbox/archive/` and append a short
  `---\nhandled: <date> — <what you did>` footer. Never delete directives.
- If a directive conflicts with earlier instructions, the newest mailbox
  directive wins; note the conflict in your reply.

## Working style

- Work in small verified chunks. Report status at each checkpoint: what
  changed, what verified, what's next. The operator interrupts often — leave
  the tree in a runnable state after every chunk.
- Prefer finishing an in-flight edit to a compiling/consistent state before
  starting new scope.
- Commit nothing automatically; keep edits minimal and reversible.

## Secrets

Slack tokens live only in `runtime/slack-*.xml` (DPAPI). Never print, reuse,
or commit tokens. New tokens go through `/secret/<nonce>` or `connect.ps1`.

## Processes

- Server: `node server.mjs` → http://127.0.0.1:4317
- Slack bridge: `powershell -File slack/run.ps1` (decrypts the DPAPI profile
  in-process; plain `node bridge.mjs` fails without the env vars)
- Both run as detached background processes; restart server after editing
  `server.mjs`/`market.mjs`/`memory.mjs`/`router.mjs`/`outlets.mjs` (state.json
  preserves jobs; running jobs mark `interrupted` on boot).

## Roles

Research, Strategy, Editorial, Product, Builder, Distribution, Ops, Ledger,
Risk. Providers: `rules` (no inference), `ollama` (JCode+qwen3.5:9b),
`devin` (Devin CLI), `omni` (router fallback chain).

## Quota governor

Automatic agent cycles are governed by `runtime/quota.json`: pulse/sweep heartbeats run only Mon–Fri 09:00–16:15 ET, an off-hours wake is recorded at most once per hour without agent units, each agent cycle records one unit for the local day, the default cap is 40 units/day, and `/quota` reports the 70% alert state. Manual operator runs may occur off-hours but still consume budget. Do not raise the cap or bypass the market-hours window without an operator mailbox directive.

## Long-term plan
`vault/Roadmap.md` holds the phased roadmap, autonomy ladder and open operator decisions. Work the current phase unless the mailbox says otherwise.

## local-link (cloud → this PC)

`node linkd.mjs` — detached, port 4318. Lets cloud sessions spawn local
sub-agents (free ollama workers), read/write the workspace, run allowlisted
commands. Transports: cloudflared quick tunnel (URL in `runtime/link-url.txt`
and `link/STATUS.md` on branch `agent-link`) + git-poll fallback on that branch.
Token: `runtime/link-token.txt` (gitignored; cloud side = secret
`LOCAL_LINK_TOKEN`). Docs: `docs/local-link.md`, kickoff: `docs/cloud-kickoff.md`.
