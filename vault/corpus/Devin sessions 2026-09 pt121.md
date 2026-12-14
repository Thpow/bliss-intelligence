[[Meridian]] [[Mission control]]

# Devin sessions 2026-09 pt121

## 2026-09-12
- a9ecec85: The project is Mooney, a Kalshi crypto market-making bot. The original motivation was:

<details><summary>a9ecec85 session excerpt</summary>

## 1. Request and Intent

### Enduring project objective

The project is **Mooney**, a Kalshi crypto market-making bot. The original motivation was:

> “The bot currently LOSES money. It has gone from $10 to ~$0.92. Your job is to make code-level changes to the strategy that make it profitable in paper trading.”

The intended end state is a safer, more profitable paper-trading strategy that:

- Improves entry risk/reward.
- Avoids per-market exposure-limit rejections.
- Reduces cash bleed through better loss management.
- Produces exits that fill instead of allowing positions to ride to settlement.
- Tracks settlements so the strategy can learn from outcomes.
- Uses higher-quality signals, optionally including CF Benchmarks data.
- Demonstrates consistent positive returns across multiple paper-simulation windows before being considered successful.

### Current sub-task

The work transitioned from implementation to **quality verification and audit**. The active goal has been to:

- Audit accumulated strategy changes.
- Inspect source files and tests.
- Identify regressions, incorrect assumptions, or design risks.
- Avoid modifying files during verification unless explicitly requested.
- Run compilation, targeted tests, the full suite, simulation smoke tests, and repository-state checks when tooling permits.
- Report whether the changes are safe.

The current conclusion remains **at-risk**, not runtime-green. Static inspection is broadly clean, but Python and Git execution…

</details>
- 161dfe87: The overall objective is to make the Mooney Kalshi crypto market-making bot profitable in paper trading. The motivation is substantial…

<details><summary>161dfe87 session excerpt</summary>

## 1. Request and Intent

### Enduring objective

The overall objective is to make the Mooney Kalshi crypto market-making bot profitable in paper trading. The motivation is substantial capital loss: the bot reportedly declined from approximately `$10` to about `$0.92`.

The user specifically identified these causes:

- “Buying YES at 80-92 cents” gives poor risk/reward: small gains when correct and large losses when wrong.
- `109 of 141` rejected orders were caused by “Per-market exposure limit exceeded.”
- Cash fell from `$3.74` to `$0.92`.
- Exit signals fired, but exit orders did not fill, leaving positions to settle at a 100% loss.
- Settlements were not tracked, so the strategy could not learn from wins and losses.

The intended end state is to:

- Avoid expensive directional bets.
- Reduce exposure-limit rejects.
- Make exits aggressively cross the spread.
- Track settlements and realized performance.
- Improve signal quality and calibration.
- Safely complete profitable YES/NO pairs.
- Verify positive performance across multiple 15-minute paper-trading windows.
- Only then create a milestone commit whose message begins with `PROFITABLE:`.

The user’s original requirements included:

> “Fix the risk/reward ratio — Don't buy YES at 80+ cents or NO at 80+ cents.”

> “Fix exit order fills — Exit orders are placed but don't fill. They need to cross the spread aggressively.”

> “Track settlements — When a market settles, record whether we won or lost.”

> “Reduce exposure…

</details>
- 0efe0dd5: The overarching objective is to make Mooney, a Kalshi cryptocurrency market-making bot, profitable in paper trading. The user explicitly…

<details><summary>0efe0dd5 session excerpt</summary>

## 1. Request and Intent

### Enduring objective

The overarching objective is to make **Mooney**, a Kalshi cryptocurrency market-making bot, profitable in paper trading. The user explicitly stated:

> “GOAL: Make the strategy PROFITABLE”

The motivation is that the bot’s bankroll fell from approximately **$10 to ~$0.92**. The user identified these causes:

- YES contracts were purchased around **80–92¢**, creating small gains on wins but disproportionately large losses on misses.
- **109 of 141 rejected orders** were caused by per-market exposure limits.
- Cash declined from approximately **$3.74 to $0.92**.
- Exit signals fired, but positions often did not close and instead went to settlement.
- Settlement outcomes were not tracked, preventing calibration and learning.

The intended end state is a safer, risk-controlled strategy that:

- Avoids expensive entries, with an intended maximum purchase price near **70¢** and minimum price near **30¢** for the opposite side.
- Keeps entries maker-only.
- Uses aggressive, spread-crossing exits.
- Checks exposure before generating orders.
- Tracks settlement outcomes.
- Applies bounded calibration based on settled results.
- Preserves freshness checks, risk gates, cash accounting, invariants, and safety behavior.
- Demonstrates positive returns across multiple 15-minute paper-trading windows.
- Creates a separate commit beginning with:

```text
PROFITABLE: <description of what made it profitable>
```

only after consistent positive…

</details>
- d0c0366a: The project is Mooney, a Kalshi cryptocurrency market-making bot at:

<details><summary>d0c0366a session excerpt</summary>

## 1. Request and Intent

### Enduring objective

The project is **Mooney**, a Kalshi cryptocurrency market-making bot at:

`C:\Users\thoma\Documents\Projects\mooney`

The overarching goal is to make the strategy profitable in paper trading. The bot previously fell from approximately `$10` to about `$0.92`, primarily because it:

- Bought YES/NO contracts at approximately 80–92¢, producing poor risk/reward.
- Continued generating entries after per-market exposure limits were reached.
- Failed to cut losses effectively.
- Submitted exits that did not fill.
- Did not track settlements or use outcomes for calibration.
- Did not incorporate the official settlement index into signal quality.

The original rationale that must remain preserved is:

> “Fix the risk/reward ratio — Don't buy YES at 80+ cents or NO at 80+ cents. The upside is too small relative to the downside. Add a max price cap (e.g., don't buy above 70 cents or below 30 cents on the respective side).”

> “Fix exit order fills — Exit orders are placed but don't fill. They need to cross the spread aggressively. Consider using market orders (cross the ask) for exits instead of limit orders.”

> “Track settlements — When a market settles, record whether we won or lost. Use this to adjust strategy.”

> “Reduce exposure limit rejects — Don't try to place orders on markets where we already have max exposure. Check before generating the order.”

> “Improve signal quality — The signal engine uses EMA/RSI/volatility but not…

</details>
- 2bf36513: The overarching goal is to make Mooney, a Kalshi cryptocurrency market-making bot, profitable in paper trading. The original motivation was:

<details><summary>2bf36513 session excerpt</summary>

## 1. Request and Intent

### Enduring objective

The overarching goal is to make **Mooney**, a Kalshi cryptocurrency market-making bot, profitable in paper trading. The original motivation was:

> “The bot currently LOSES money. It has gone from $10 to ~$0.92.”

The intended end state is:

- Positive post-fee returns across multiple 15-minute paper-trading windows.
- A tested, repeatable profitable strategy baseline.
- A final commit whose message begins with:

```text
PROFITABLE: <description of what made it profitable>
```

That commit must not be created until actual paper-trading evidence demonstrates consistent profitability. No such evidence has been captured.

### Current sub-task

The work is currently in a **verification freeze** for a large accumulated strategy-change stack. The code is believed to be on disk but remains incompletely verified and uncommitted. No additional strategy features should be added until the existing changes are tested end-to-end.

The intended strategy improvements are:

1. Stop buying YES or NO at unfavorable high prices, especially 80–92 cents. Add entry-price caps or price bands, approximately avoiding purchases above 70 cents or below 30 cents on the relevant side.
2. Reduce repeated “Per-market exposure limit exceeded” rejects by checking exposure before generating orders.
3. Improve exits so they cross the spread aggressively and fill, potentially using market-style execution.
4. Track market settlements and win/loss outcomes.
5.…

</details>
- f8869cfb: The project is Mooney, a Kalshi crypto market-making bot located at:

<details><summary>f8869cfb session excerpt</summary>

## 1. Request and Intent

### Enduring objective

The project is **Mooney**, a Kalshi crypto market-making bot located at:

`C:\Users\thoma\Documents\Projects\mooney`

The overarching objective is to make the strategy profitable in paper trading. The motivation is that the bot declined from roughly `$10` to approximately `$0.92`, with reported causes including:

- Buying YES/NO contracts around 80–92¢, creating poor risk/reward.
- Allowing one losing contract to erase many small wins.
- Repeatedly attempting orders after reaching per-market exposure limits.
- Failing to cut losses quickly enough.
- Generating exits that often did not fill before settlement.
- Failing to track settlements, preventing reliable learning from outcomes.

The intended end-state is:

> “When paper trading shows consistent positive returns across multiple 15-minute windows, make a commit with message "PROFITABLE: <description of what made it profitable>" to mark the split between unprofitable and profitable versions.”

There is no verified `PROFITABLE:` commit, no verified runtime profitability evidence, and no confirmed sequence of consistently positive completed 15-minute paper-trading windows. The bot must not be described as profitable.

### Current sub-task

A ten-part profitability stack was implemented in the working tree and statically reviewed, but runtime verification and committing remain unresolved. The active task is verification and repository inspection, not adding more strategy…

</details>
- df85e181: The project is Mooney, a Kalshi cryptocurrency market-making bot located at:

<details><summary>df85e181 session excerpt</summary>

## 1. Request and Intent

### Enduring objective

The project is **Mooney**, a Kalshi cryptocurrency market-making bot located at:

`C:\Users\thoma\Documents\Projects\mooney`

The overarching objective is to make the strategy profitable in paper trading. The bot had previously declined from approximately `$10` to about `$0.92`, primarily because it:

- Bought YES/NO contracts at roughly 80–92¢, creating poor risk/reward.
- Continued producing orders after per-market exposure limits were reached.
- Failed to cut losses effectively.
- Submitted exits that did not fill.
- Did not track settlements or use outcomes for calibration.
- Did not incorporate the official settlement index into signal quality.

The original rationale that must remain preserved is:

> “Fix the risk/reward ratio — Don't buy YES at 80+ cents or NO at 80+ cents. The upside is too small relative to the downside. Add a max price cap (e.g., don't buy above 70 cents or below 30 cents on the respective side).”

> “Fix exit order fills — Exit orders are placed but don't fill. They need to cross the spread aggressively. Consider using market orders (cross the ask) for exits instead of limit orders.”

> “Track settlements — When a market settles, record whether we won or lost. Use this to adjust strategy.”

> “Reduce exposure limit rejects — Don't try to place orders on markets where we already have max exposure. Check before generating the order.”

> “Improve signal quality — The signal engine uses…

</details>
- 768b63ac: The project is Mooney, a Kalshi crypto market-making bot located at:

<details><summary>768b63ac session excerpt</summary>

## 1. Request and Intent

### Enduring objective

The project is **Mooney**, a Kalshi crypto market-making bot located at:

`C:\Users\thoma\Documents\Projects\mooney`

The overarching objective is to make the strategy profitable in paper trading. The motivation is the bot’s severe losses and poor execution:

- It was “buying YES at 80-92 cents.”
- “109 of 141 rejects are ‘Per-market exposure limit exceeded’.”
- Cash declined from `$3.74` to approximately `$0.92`, after previously starting near `$10`.
- Exit signals fired but positions did not fill, allowing them to settle as losses.
- Settlements were not tracked, preventing strategy calibration and learning.

The desired end state is:

- Positive returns across multiple 15-minute paper-trading windows.
- Verified fills, equity, profit factor, settlement outcomes, rejection reasons, drawdown, and unresolved positions.
- A verified commit whose message begins with:

  `PROFITABLE: <description of what made it profitable>`

No direct simulation output, verified profitability, or `PROFITABLE:` commit has been obtained.

### Current sub-task

The active work is release-gating a previously implemented profitability-fix stack:

1. Compile the repository.
2. Run focused execution and runner tests.
3. Run the full test suite.
4. Inspect Git status and diff.
5. Confirm `.env`, `private-key.pem`, and `state/` were not changed.
6. Commit only after successful verification.
7. Run the four-window paper simulation.
8. Evaluate fills,…

</details>

<!-- related -->
## Related
- [[Devin sessions 2026-09 pt132]]
- [[Devin sessions 2026-09 pt115]]
- [[Devin sessions 2026-09 pt144]]
- [[Mission control]]
- [[Meridian]]
