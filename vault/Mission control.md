# Mission control

Canonical objective ledger for [[Meridian]]. The operator steers via
`mailbox/inbox/`; this note is the durable record of what we're building and why.

## Active objectives

- [x] Steering harness — `mailbox/inbox` + `/steer` + Slack `steer:` + [[AGENTS protocol]] (done 2026-12-13)
- [x] Catalyst Atlas view — world map, located events, quotes, desk theories
- [x] Revenue Outlets view — 5 paper outlets, gate policy, skipped-trade accounting
- [x] Omni provider router — `devin → ollama → rules` fallback chain (needs end-to-end verification)
- [ ] Mind corpus — ingest Devin CLI session summaries (2,076 files) + wolc sibling projects into vault/Graphify as a "second mind"
- [ ] RSI pulse — recurring self-research: web sources (HN/arxiv) → vault notes → graph → fresh Research jobs; project stays current on its own
- [ ] Research cutting-edge patterns (social/TikTok-inspired): mind corpus, memory graphs, multi-agent desks, replay UX — fold best ideas back in

## Guardrails

- Research, drafts, paper experiments only. No broker, publishing, checkout, ad spend.
- Slack tokens only in `runtime/slack-*.xml` (DPAPI). Never in vault/chat/git.
- Leave the tree runnable after every chunk; checkpoint often.
