# local-link — cloud sessions reach this PC

`linkd.mjs` runs on the operator's PC and lets remote/cloud agent sessions use it
for local work: spawning free local LLM sessions (Ollama), reading/writing files
in the workspace, and running allowlisted commands.

Workspace root: `C:\Users\thoma\Documents\wolc` — all paths are relative to it.
Repos inside: `meridian/` (bliss seed), `sas-geo-intelligence/`, `_analysis/` clones.

## Cloud-side helper

Cloud sessions should normally use `tools/local-link.mjs` instead of hand-rolled
curl/git commands. It rediscovers the current tunnel every call, uses direct HTTP
when `LOCAL_LINK_TOKEN` is present, and otherwise uses the git-poll fallback:

```
node tools/local-link.mjs health
node tools/local-link.mjs spawn "draft a test matrix" --provider=ollama --wait
node tools/local-link.mjs result <session-id>
node tools/local-link.mjs read meridian/server.mjs
node tools/local-link.mjs write meridian/note.md ./local-note.md
node tools/local-link.mjs exec git -C meridian status -sb
```

## Transports

**A. Direct HTTP (fast, preferred)** — a cloudflared quick tunnel forwards to
`http://127.0.0.1:4318`. The current URL rotates on every daemon restart; the
daemon publishes it to `link/STATUS.md` on the `agent-link` branch. Read that
file first to discover the live URL.

```
GET  <tunnel>/health                    (Authorization: Bearer <token>)
POST <tunnel>/spawn   {"prompt","provider":"ollama","model":"auto","timeout_ms":300000}
GET  <tunnel>/status?id=<id>
GET  <tunnel>/result?id=<id>
POST <tunnel>/read    {"path":"meridian/server.mjs"}
POST <tunnel>/write   {"path":"meridian/foo.md","content":"..."}
POST <tunnel>/exec    {"argv":["git","-C","meridian","status","-sb"]}
POST <tunnel>/tree    {"path":"meridian"}
GET  <tunnel>/list_sessions
```

Providers: `ollama` (free local qwen3.5:9b — default, use for all spec/draft/
analysis work), `devin` (local Devin CLI — may be quota-blocked), `jcode`,
`rules` (deterministic, no inference).

**B. Git-poll (durable fallback, zero config)** — works even when the tunnel is
down, because it only needs GitHub:

1. `git checkout -b agent-link origin/agent-link` (or fetch the branch)
2. Commit `link/inbox/<id>.json` — `{"action":"spawn","params":{...}}` (same
   actions/params as the HTTP API)
3. Push `agent-link`. The daemon polls every 15s, executes, and pushes
   `link/outbox/<id>.done.json` with `{ok,result|error}`.
4. `link/STATUS.md` on that branch always shows the live tunnel URL and health.

## Security model

- Every request requires `Authorization: Bearer <token>`; the token lives only
  in `runtime/link-token.txt` on the PC (gitignored). Cloud sessions get it via
  the Devin session secret `LOCAL_LINK_TOKEN`. The tunnel URL alone grants
  nothing.
- `exec` is allowlisted: git, rg, fd, node, npm, npx, python, cargo. No shell,
  no powershell, argv array only.
- `read`/`write` are jailed to the workspace root (path traversal rejected).
- Spawned sessions run in isolated `runtime/link-sessions/<id>/` dirs with a
  scrubbed env (no secrets inherited) and a 10s–15min timeout.

## Operator notes

- Start: `node linkd.mjs` (detached). Logs: `runtime/linkd.log`.
- Rotate token: delete `runtime/link-token.txt`, restart daemon, update the
  cloud-side secret.
- The tunnel URL changes on restart — the cloud side should always re-read
  `link/STATUS.md` rather than caching the URL.
