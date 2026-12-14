# Meridian roadmap

[[Mission control]] [[Meridian]] [[Desk architecture]] [[Holdout checklist]] [[Signals digest]]

Long-term plan for the research and revenue console. Phases end on exit criteria, not dates. The mailbox and `steer:` override this plan at any time.

## North star
A self-improving desk of local agents that **finds an edge, proves it out of sample, then sells it through several outlets**. It should pay for its own compute and leave a full audit trail in this vault.

## Honest baseline (2026-12-14)
| Area | State |
|---|---|
| Memory | 604 notes: 258 Corpus, 246 Graphify, 59 Feed, 29 Agents, 12 Notebook; wikilinked; `/ask` recall |
| Workers | omni router devin → ollama → rules; 32 jobs (17 ollama, 11 rules, 1 devin) |
| Loops | pulse every 30 min (HN, arXiv, lobste.rs, DEV.to); revenue sweep every 6 h; Slack feed thread |
| Outlets | 6 defined, 4 armed, 7 draft deliverables, **$0 revenue, nothing published** |
| Edge | SPY 20D rule: **−3.15% vs +2.45% buy-and-hold; holdout −7.4%**. No proven edge yet |
| Quality | the local 9b model sometimes returns off-task text. Nothing grades deliverables yet |

The plumbing works, but output quality and edge are unproven. Phases 1–2 address both before anything ships.

## Principles
1. **Evidence before distribution.** No outlet ships a claim that has not passed the holdout checklist.
2. **Autonomy is earned per outlet.** See the ladder below. Money and publishing always pass a human gate until a track record exists.
3. **Everything lands in the vault.** If it is not a note with links, it did not happen.
4. **Cheap first.** Rules and local models by default; paid providers only where they measurably win.
5. **Steerable.** Work in small checkpointed chunks; the mailbox is read before every phase.

## Autonomy ladder
| Level | Agents may | Promotion requires |
|---|---|---|
| L0 Paper | research, backtest, draft into the vault | default |
| L1 Draft queue | prepare publish-ready artifacts in an approval inbox | 5 deliverables scoring ≥ 7/10 from the grader |
| L2 Approved publish | post or send **after operator approval** (one click in UI or Slack) | operator opts the outlet in; account connected by operator |
| L3 Bounded auto | publish within caps (posts per day, $ per week) with kill switch | 30 days at L2, no incident, positive outlet metric |
| Live trading | **not on the ladder.** sas-geo assisted mode only, every order confirmed by a human | explicit operator decision |

## Phase 1: Make the agents good (quality)
- **Grader role** (Flow Bot "GRADER" station): scores every deliverable 0–10 on evidence, specificity and actionability, and records the score in the note.
- **Off-task detector**: reject outputs that ignore the brief, as the 9b model did ("context recovery…"), then retry down the chain.
- **Structured outputs**: role templates (brief / evidence / next step / risk) so reports can be parsed and compared.
- **Eval suite**: 20 frozen briefs with expected properties, run nightly per provider. The router learns which provider wins per role.
- **Graphify Meridian itself** (not only wwv-broker) so Builder jobs retrieve their own code.
- Exit: median grader score ≥ 7, off-task rate < 5%, and a per-provider scorecard in [[Mission control]].

## Phase 2: Find a real edge (evidence)
- Walk-forward backtests across SPY / QQQ / XLE / SMH / USO with rolling holdout. No single in-sample number.
- **Geo event study**: do sas-geo catalysts (36 located events, theories) lead returns? Use the archive dates and keep them separate from current pricing.
- **Flow Bot pipeline in paper**: LISTENER → GRADER → FILTER → SIZER → EXECUTOR → EXIT MGR stations, with a **$1k budget gate** and skipped-trade accounting.
- Strategy notes record the hypothesis, data window, holdout result and verdict. Failed ideas stay in the vault.
- Exit: one signal with a positive holdout after costs across ≥ 2 symbols, reviewed by Risk. Otherwise Replay Pro stays in holdout and the outlets sell research and tools, not returns.

## Phase 3: First revenue (distribution)
Order by cost to first dollar:
1. **Forever Shuffle**: the real app already exists in the parent folder. Deploy it as a static site and measure sessions and wishlist signups. Gate: 100 sessions or 5 signups.
2. **Agent Desk Kit**: package this harness (mailbox, router, vault, pulse) as templates. Gate: 1 buyer completes setup.
3. **Signal Brief**: weekly email built from the digest and graded research. Gate: 3 readers request issue 2.
- **Approval inbox**: a new UI view and Slack thread where L1 artifacts wait for approval.
- **Ledger role** goes live: tracks costs (API, hosting) and revenue as notes. It reads Stripe or platform data read-only once the operator connects accounts.
- Exit: first external dollar or a validated gate on one outlet. Monthly cost is reported next to revenue.

## Phase 4: Compounding (bounded autonomy)
- Promote outlets up the ladder on their track record, with per-outlet caps and kill switches in the UI.
- Sweep allocation moves from "least served" to **expected value**: gate progress × target MRR ÷ cost.
- Distribution role runs channel experiments: posts, cross-links and SEO pages for Forever Shuffle and the Atlas.
- Exit: revenue covers compute (the "keep yourself running" bar).

## Phase 5: Anywhere and cloud
- Push a private GitHub remote (needs operator auth). Set up CI with `node --check`, Slack tests and screenshot diffs.
- Remote web UI over the private tunnel, read-only by default, with approvals allowed.
- Cloud workers when VM isolation is available (Docker is blocked by firmware here). Each job keeps its own workspace; same router contract.

## Continuous: the RSI loop
pulse → feed notes → outlet tags → research jobs → **improvement proposals** → Builder implements on a branch → grader and eval suite → operator merges.
- Weekly "what changed in the field" digest note from the feed.
- The agent may propose edits to its own prompts, topics and router weights. Changes are applied only after an eval run shows no regression.

## Visual track (from the reference clips)
| Reference | Build |
|---|---|
| Flow Bot | pipeline stations with live state, budget-gate chart, skipped-trade card, mindstream alert → grader lines |
| Radial mandala | daily-P&L spiral (one loop per day) on Markets |
| JCtrades strata | journal view: concentric orbit "web" of trades with grade cards (A/B/C setups) |
| Obsidian larp | multi-pane workspace: graph + note + code side by side, highlighted key terms |

## Scorecard (weekly, filed to the vault)
Deliverables and median grade · off-task rate · holdout return · outlets per ladder level · sessions and signups · revenue $ · cost $ · net.

## Decisions needed from the operator
- [ ] GitHub auth for the private remote
- [ ] Which outlet goes to L2 first (recommend Forever Shuffle) and which hosting account to use
- [ ] Monthly spend ceiling for paid providers and hosting
- [ ] Approval channel preference: UI inbox, Slack, or both
- [ ] Confirm live trading stays off the ladder

## Risks
- **False edge** → walk-forward, holdout and Risk review are mandatory.
- **Low-quality spam** → grader floor plus human approval until L3.
- **Secret leakage** → corpus redaction, DPAPI profiles, `runtime/` never committed.
- **Platform terms** → no automated posting where a platform forbids it; respect rate limits.
- **Runaway cost** → Ledger caps; rules and local models by default.
