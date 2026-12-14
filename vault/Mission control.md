# Mission control

Long-term plan: [[Roadmap]]
Bliss execution status: `docs/plan-status.json` (validated by `node tools/validate-plan-status.mjs` against `docs/master-plan.html#task-graph`)

Canonical objective ledger for [[Meridian]]. The operator steers via
`mailbox/inbox/`; this note is the durable record of what we're building and why.

## Active objectives

- [x] Steering harness — `mailbox/inbox` + `/steer` + Slack `steer:` + [[AGENTS protocol]] (done 2026-12-13)
- [x] Catalyst Atlas view — world map, located events, quotes, desk theories
- [x] Revenue Outlets view — 5 paper outlets, gate policy, skipped-trade accounting
- [x] Omni provider router — verified live: ollama failure → rules fallback, attempts logged in job output (`devin` stage reserved for Builder; Devin CLI out_of_quota until billing fixed)
- [x] Mind corpus — 258 corpus notes digesting 2,075 sources (Devin session summaries Aug–Dec + sibling projects); 26 credential-bearing transcripts skipped; idempotent via `corpus.mjs`, `/corpus` endpoint
- [x] RSI pulse — `pulse.mjs`: HN + arXiv signals → `vault/feed/` notes → rotating-topic Research jobs every 30 min (`PULSE_MS`, `/pulse` manual trigger); 31 feed notes filed
- [x] Unified Atlas — world substrate + memory constellation + routed event pulses + market core; layer toggles (world/mind/routes)
- [x] Private repo — local git init'd `main`, root commit b70ff73; `runtime/` + `jcode.exe` gitignored (DPAPI secrets safe). Remote push needs GitHub auth (no `gh` CLI installed)
- [ ] Research cutting-edge patterns (social/TikTok-inspired): mind corpus, memory graphs, multi-agent desks, replay UX — fold best ideas back in

## Guardrails

- Research, drafts, paper experiments only. No broker, publishing, checkout, ad spend.
- Slack tokens only in `runtime/slack-*.xml` (DPAPI). Never in vault/chat/git.
- Leave the tree runnable after every chunk; checkpoint often.
## Deliverable pipeline (2026-12-14)
- Armed outlet missions now file each completed report into vault/outlets/<id>.md under Deliverables, backlinked both ways.
- Signals digest note auto-links every new feed item; 54 items backfilled.
- Worker context trimmed for local-model context windows; ollama completes jobs (quality: weak, rules remains floor).
## Loop 2 (2026-12-14)
- Revenue sweep: daily auto-mission picks least-served armed outlet, files deliverable + Risk shadow review; posts to Slack feed thread.
- Mind graph: corpus notes weave related wikilinks (corpus-internal + Notebook anchors); Graphify sub-clustered; recall() surfaces Corpus/Feed.
- Bug fixed: #agents/#markets deep links fell back to Overview.
## Loop 3 (2026-12-14)
- Auto-sweep fired on timer: risk-memo completed via ollama; Builder via devin (quota restored).
- Obsidian command canvas (vault/Meridian.canvas): Mission control hub + 10-node ring.
- Outlet cards show deliverable counts; sweep last-run survives restarts.
- Pulse topics expanded +6 revenue-aligned streams.

