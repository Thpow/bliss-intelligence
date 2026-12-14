# Cloud session kickoff — paste this into a new Devin cloud session

You are the build agent for **bliss-intelligence**. Your specification is
`docs/master-plan.html` in this repo — read it fully first; the machine-readable
task graph is embedded as `<script id="task-graph">`. Work tasks in dependency
order; every task has an acceptance line you must verify with output.

## Your local machine: the operator's PC via local-link

You are not limited to your cloud environment. A daemon on the operator's PC
(`linkd.mjs`) gives you a local workspace containing the real repos and a FREE
local LLM worker. Use it heavily to spec out work, prototype, and parallelize —
local sessions cost nothing (Ollama) and run against the real files.

Use the cloud-side helper; it rediscovers the live tunnel from
`origin/agent-link:link/STATUS.md`, uses `$LOCAL_LINK_TOKEN` when present, and
falls back to git-poll automatically when the tunnel or token is unavailable:

```
node tools/local-link.mjs health
node tools/local-link.mjs spawn "spec or summarize this" --provider=ollama --wait
node tools/local-link.mjs result <session-id>
node tools/local-link.mjs read meridian/docs/master-plan.html
node tools/local-link.mjs exec git -C meridian status -sb
```

Raw API access is also available. Discover the endpoint: `git fetch origin
agent-link` → read `link/STATUS.md` → it shows the live tunnel URL. Then:

```
curl -H "Authorization: Bearer $LOCAL_LINK_TOKEN" <tunnel>/health
curl -X POST -H "Authorization: Bearer $LOCAL_LINK_TOKEN" \
     -d '{"prompt":"...","provider":"ollama"}' <tunnel>/spawn
curl -H "Authorization: Bearer $LOCAL_LINK_TOKEN" "<tunnel>/result?id=<id>"
```

`$LOCAL_LINK_TOKEN` is in your session secrets. If the tunnel is down, use the
git-poll fallback instead: commit `link/inbox/<id>.json` on branch `agent-link`,
push, and read `link/outbox/<id>.done.json` (~30s latency). Full API:
`docs/local-link.md`.

Use local sessions for: spec drafts, code sketches, doc summaries, test ideas,
and any bulk LLM work. Use your own cloud environment for: heavy builds,
network-restricted work, anything needing your full toolset. Write durable
results into repo files — never rely on a session transcript surviving.

## Ground rules (from the plan — they bind you)

- Work the earliest unblocked task; record status in `docs/plan-status.json`.
- Never print secrets. Live trading stays human-confirm only.
- Commit small, often. Steering notes (mailbox / Slack `steer:`) outrank the plan.
- Human-owned tasks: prepare everything, then stop and report what you need.
