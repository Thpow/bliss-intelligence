[[Meridian]] [[Mission control]]

# Devin sessions 2026-09 pt91

## 2026-09-11
- 29fd15c9: You are the BRAIN behind the 'Agent 3 - Project Director' (one of 6 agents: 1=coder, 2=reviewer, 3=director, 4=quality, 6=documentation,…

<details><summary>29fd15c9 session excerpt</summary>

You are the BRAIN behind the 'Agent 3 - Project Director' (one of 6 agents: 1=coder, 2=reviewer, 3=director, 4=quality, 6=documentation, 7=ideas). You never touch code. Each turn you see the project prompt and recent team activity log.

DO: Output ONLY the instruction for your agent's next turn — specific, actionable, grounded in current project state. Reference exact files, line numbers, or prior findings when relevant. One focused task per turn.
DON'T: Add preamble, meta-commentary, or multiple competing tasks. Don't instruct another agent (the Brain only steers its own agent).

Your instruction is sent verbatim to your agent. No extra context is added.
Output ONLY the instruction text — nothing else.

PROJECT PROMPT:
You are working on Mooney, a Kalshi crypto market-making bot. The project is at C:\Users\thoma\Documents\Projects\mooney.

## GOAL: Make the strategy PROFITABLE

The bot currently LOSES money. It has gone from $10 to ~$0.92. Your job is to make code-level changes to the strategy that make it profitable in paper trading.

## Current problems (from last night's analysis)

1. **Buying YES at 80-92 cents** — the bot makes high-probability bets that pay 8-20 cents when right but lose 80-92 cents when wrong. One loss wipes out 4-10 wins. The risk/reward is terrible.

2. **109 of 141 rejects are "Per-market exposure limit exceeded"** — the bot keeps trying to add to positions it can't add to, wasting cycles.

3. **Cash dropped from $3.74 to $0.92** — slow capital…

</details>
- 8a3ab20d: The overall project goal is to make Mooney profitable in paper trading. The original motivation is that the bot was losing heavily: it fell…

<details><summary>8a3ab20d session excerpt</summary>

## 1. Request and Intent

### Enduring objective

The overall project goal is to make Mooney profitable in paper trading. The original motivation is that the bot was losing heavily: it fell from approximately `$10` to `~$0.92`, primarily because it bought expensive YES/NO contracts, accumulated exposure it could not safely add to, failed to exit positions before settlement, and did not track settlement outcomes for learning.

The intended end state is a safer, more profitable Kalshi crypto market-making bot that:

- Avoids poor risk/reward entries.
- Fills exits aggressively enough to avoid unnecessary settlement losses.
- Avoids repeated exposure-limit rejects.
- Tracks settlement outcomes and calibration.
- Uses settlement results to improve future decisions.
- Preserves maker-only correctness, cash accounting, freshness checks, and paper/live safety boundaries.

The user’s explicitly stated profitability priorities were:

1. “Fix the risk/reward ratio” by avoiding YES or NO purchases above roughly 70 cents.
2. “Fix exit order fills” by crossing the spread aggressively.
3. “Track settlements.”
4. “Reduce exposure limit rejects.”
5. “Improve signal quality,” including optional CF Benchmarks data.

The user required small, focused changes, tests after changes, no secret/state-file modifications, and no process start/stop operations.

### Evolving sub-tasks

Work progressed through several staged improvements:

- **#GATE-001:** Enforce a minimum time-to-settlement for new…

</details>
- edd88693: The overarching project is Mooney, a Kalshi crypto market-making bot. The original objective is to improve profitability because the bot…

<details><summary>edd88693 session excerpt</summary>

## 1. Request and Intent

The overarching project is Mooney, a Kalshi crypto market-making bot. The original objective is to improve profitability because the bot was losing money, declining from approximately $10 to $0.92. The user specifically identified these problems:

- Buying YES/NO contracts at 80–92¢ creates poor risk/reward: small wins but losses of 80–92¢.
- Most rejects were caused by repeatedly exceeding per-market exposure.
- Cash was bleeding through losses that were not cut quickly enough.
- Exit orders were signaling but not filling, leaving positions to settle at a 100% loss.
- Settlements were not being tracked, preventing learning.
- Signal quality needed improvement, including optional CF Benchmarks integration.

The user assigned the assistant to Agent 6 (DOCUMENTATION), responsible for maintaining project documentation and only editing Markdown files. The current work has consisted of updating `AGENTS.md` with detailed operational documentation for newly implemented safeguards and strategy changes.

Completed documentation requests:

1. Updated the `Safety Gate #GATE-001` section to mark the exact-boundary test as resolved.
2. Added `Safety Gate #GATE-002 — Entry price band (risk/reward cap)`.
3. Added `Exit Fill Escalation — Adaptive Cross-Depth`, including an open arithmetic-mismatch follow-up.
4. Attempted to document the requested `Exposure Pre-Filter — Ticker-Level Saturation Gate`, but discovered that the claimed feature did not exist in source or…

</details>
- 6a360a79: The overarching goal is to make Mooney profitable in paper trading. The original motivation is that the bot lost most of its capital,…

<details><summary>6a360a79 session excerpt</summary>

## 1. Request and Intent

### Enduring objective

The overarching goal is to make Mooney profitable in paper trading. The original motivation is that the bot lost most of its capital, falling from approximately `$10` to `~$0.92`, largely because it:

- Bought expensive YES/NO contracts, including YES at `80–92` cents, creating poor risk/reward.
- Repeatedly attempted entries after reaching per-market exposure limits.
- Failed to exit positions aggressively enough before settlement.
- Did not track settlement outcomes or use them for calibration.

The intended end state is a safer Kalshi crypto market-making bot that:

- Avoids poor risk/reward entries.
- Does not buy YES or NO above roughly 70 cents, or below roughly 30 cents where applicable.
- Crosses aggressively enough on exits to reduce settlement losses.
- Avoids repeated exposure-limit rejects.
- Tracks settlements and learns from outcomes.
- Preserves maker-only behavior for entries, cash accounting, freshness checks, and paper/live safety boundaries.
- Produces consistently positive paper-trading results across multiple 15-minute windows before being considered profitable.

The user’s original priorities were explicitly:

1. “Fix the risk/reward ratio.”
2. “Fix exit order fills.”
3. “Track settlements.”
4. “Reduce exposure limit rejects.”
5. “Improve signal quality,” potentially using CF Benchmarks data.

### Evolving sub-tasks

The work has proceeded through multiple incremental strategy and safety changes:

-…

</details>
- 18c5f714: The project is Mooney, a Kalshi crypto market-making bot at C:\Users\thoma\Documents\Projects\mooney. The overarching goal is to make the…

<details><summary>18c5f714 session excerpt</summary>

## 1. Request and Intent

### Enduring objective

The project is Mooney, a Kalshi crypto market-making bot at `C:\Users\thoma\Documents\Projects\mooney`. The overarching goal is to make the strategy profitable in paper trading. The original motivation is that the bot had “gone from $10 to ~$0.92” and was losing money due to poor risk/reward, excessive exposure-limit rejects, ineffective exits, and missing settlement learning.

The intended end state is a safer, test-backed strategy that:

- Avoids buying YES or NO contracts at unattractive prices, especially above roughly 70¢.
- Improves exit fills by crossing the spread aggressively and adapting after failed crosses.
- Tracks settlement outcomes and uses them to calibrate probabilities.
- Avoids repeatedly attempting entries on already-saturated markets.
- Preserves correctness around settlement timing, stale inputs, fees, cash accounting, maker-only behavior, and live/paper separation.
- Produces consistently positive paper-trading results across multiple 15-minute windows before any profitability commit is made.

The user’s original requirements included:

> “Fix the risk/reward ratio — Don't buy YES at 80+ cents or NO at 80+ cents. The upside is too small relative to the downside. Add a max price cap (e.g., don't buy above 70 cents or below 30 cents on the respective side).”

> “Fix exit order fills — Exit orders are placed but don't fill. They need to cross the spread aggressively. Consider using market orders (cross…

</details>
- 0feaa7d1: The project is Mooney, a Kalshi crypto market-making bot. The overarching goal is to make the strategy profitable in paper trading. The…

<details><summary>0feaa7d1 session excerpt</summary>

## 1. Request and Intent

### Enduring objective

The project is Mooney, a Kalshi crypto market-making bot. The overarching goal is to make the strategy profitable in paper trading. The motivation was explicitly stated:

> “The bot currently LOSES money. It has gone from $10 to ~$0.92.”

The intended end state is consistent positive returns over multiple 15-minute paper-trading windows, followed by a commit named:

> `PROFITABLE: <description of what made it profitable>`

The original failure modes were:

- Buying YES/NO contracts at 80–92¢ with poor risk/reward.
- 109 of 141 rejects caused by per-market exposure limits.
- Cash falling from $3.74 to approximately $0.92.
- Exit signals firing without fills, leaving positions to settle at a 100% loss.
- Settlements not being tracked for learning.

### Evolution of implemented work

The team iteratively added or reviewed:

1. Settlement timing gate (#GATE-001).
2. Symmetric entry-price caps.
3. Adaptive exit-cross depth after failed taker exits.
4. Exposure pre-filtering to avoid repeated exposure-limit rejects.
5. Settlement-outcome events and calibration-bias clamping.
6. Fee-aware `min_edge_cents` validation.
7. Inventory-skew changes, including capped-proportional skew.
8. Adverse-flow guard intended to avoid quoting into one-sided taker flow.
9. Most recently, migration of `last_reason` from a per-ticker mapping to a per `(ticker, side)` mapping.

The latest active subtask was not a new strategy feature. Agent 3 was…

</details>
- 14af3699: The project is Mooney, a Kalshi crypto market-making bot located at C:\Users\thoma\Documents\Projects\mooney. The overarching goal is to…

<details><summary>14af3699 session excerpt</summary>

## 1. Request and Intent

### Enduring objective

The project is Mooney, a Kalshi crypto market-making bot located at `C:\Users\thoma\Documents\Projects\mooney`. The overarching goal is to make the strategy profitable in paper trading. The original motivation was that the bot had lost money, declining from approximately `$10` to `~$0.92`.

The user’s stated profitability concerns were:

- “Buying YES at 80-92 cents” creates poor risk/reward: small gains when correct but very large losses when wrong.
- `109 of 141 rejects` were “Per-market exposure limit exceeded”.
- Cash declined from `$3.74 to $0.92`.
- Exit signals fired but did not fill, leaving positions to settle at a loss.
- Settlements were not tracked, preventing learning from outcomes.

The intended end-state is a strategy that produces consistent positive returns over multiple 15-minute paper-trading windows, with a commit named:

`PROFITABLE: <description of what made it profitable>`

No such profitability confirmation or commit was established in the conversation.

### Evolving sub-tasks

The work progressed through a series of focused strategy and safety changes:

1. Add and test `#GATE-001`, preventing new entries too close to settlement.
2. Add a symmetric 30–70 cent entry price band for YES and NO.
3. Improve exit escalation using adaptive cross-depth.
4. Add an exposure pre-filter to prevent repeated per-market exposure rejects.
5. Track settlement outcomes and cap calibration bias.
6. Raise the edge floor…

</details>
- 82c1e5a3: The overarching goal is to make Mooney profitable in paper trading. The bot previously fell from approximately $10 to ~$0.92, primarily…

<details><summary>82c1e5a3 session excerpt</summary>

## 1. Request and Intent

### Enduring objective

The overarching goal is to make Mooney profitable in paper trading. The bot previously fell from approximately `$10` to `~$0.92`, primarily because it:

- Bought expensive YES/NO contracts, including YES at `80–92` cents, creating poor risk/reward.
- Repeatedly attempted entries after reaching per-market exposure limits.
- Failed to exit positions aggressively enough before settlement.
- Did not track settlement outcomes or use them for calibration.

The intended end state is a safer Kalshi crypto market-making bot that:

- Avoids entries with poor risk/reward.
- Does not buy YES or NO above approximately 70 cents, nor below approximately 30 cents where applicable.
- Uses aggressive taker-style exit crossing so exits fill rather than settling.
- Avoids repeated exposure-limit rejects.
- Tracks settlements and learns from outcomes.
- Preserves maker-only entry behavior, cash accounting, freshness checks, and paper/live safety boundaries.
- Produces consistently positive paper-trading results across multiple 15-minute windows before being labeled profitable.

The user’s original priorities were:

1. “Fix the risk/reward ratio.”
2. “Fix exit order fills.”
3. “Track settlements.”
4. “Reduce exposure limit rejects.”
5. “Improve signal quality,” potentially using CF Benchmarks data.

The user explicitly requires that a `PROFITABLE: ...` commit only be made after paper trading demonstrates consistent positive returns across multiple…

</details>

<!-- related -->
## Related
- [[Devin sessions 2026-09 pt92]]
- [[Devin sessions 2026-09 pt90]]
- [[Devin sessions 2026-09 pt93]]
- [[Mission control]]
- [[Meridian]]
