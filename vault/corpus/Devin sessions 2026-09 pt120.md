[[Meridian]] [[Mission control]]

# Devin sessions 2026-09 pt120

## 2026-09-12
- 6e618e9a: The project is Mooney, a Kalshi crypto market-making bot located at:

<details><summary>6e618e9a session excerpt</summary>

## 1. Request and Intent

### Enduring objective

The project is **Mooney**, a Kalshi crypto market-making bot located at:

`C:\Users\thoma\Documents\Projects\mooney`

The overarching objective is to make the trading strategy profitable in paper trading. The motivation is substantial capital loss and poor execution behavior:

- “Buying YES at 80-92 cents”
- “109 of 141 rejects are ‘Per-market exposure limit exceeded’”
- Cash declined from `$3.74` to approximately `$0.92`, after previously starting near `$10`
- Exit signals fired without fills, leaving positions to settle as losses
- Settlements were not tracked, preventing strategy calibration and learning

The intended end state is:

- Positive returns over multiple 15-minute paper-trading windows
- Verified fills, equity, profit factor, settlement outcomes, rejection reasons, drawdown, and unresolved positions
- A verified commit whose message begins with:

  `PROFITABLE: <description of what made it profitable>`

No direct evidence of profitability has been obtained, and no verified `PROFITABLE:` commit exists.

### Current sub-task

The active task is release-gating an existing profitability-fix stack before adding further strategy changes:

1. Compile the repository.
2. Run focused execution and runner tests.
3. Run the full test suite.
4. Inspect Git status and diff.
5. Confirm protected files were not changed.
6. Commit only after successful verification.
7. Run the four-window paper simulation.
8. Evaluate fills,…

</details>
- 996feec5: The project is Mooney, a Kalshi cryptocurrency market-making bot at:

<details><summary>996feec5 session excerpt</summary>

## 1. Request and Intent

### Enduring objective

The project is **Mooney**, a Kalshi cryptocurrency market-making bot at:

`C:\Users\thoma\Documents\Projects\mooney`

The overarching goal is to make the strategy profitable in paper trading. The bot previously declined from roughly `$10` to approximately `$0.92`, primarily because it:

- Bought YES/NO contracts around 80–92¢, producing poor risk/reward.
- Continued generating orders after reaching per-market exposure limits.
- Lost capital gradually because losses were not cut effectively.
- Submitted exits that did not fill.
- Did not track settlements or use results for calibration.
- Did not incorporate the official settlement index into signal quality.

The original rationale that must remain preserved is:

> “Fix the risk/reward ratio — Don't buy YES at 80+ cents or NO at 80+ cents. The upside is too small relative to the downside. Add a max price cap (e.g., don't buy above 70 cents or below 30 cents on the respective side).”

> “Fix exit order fills — Exit orders are placed but don't fill. They need to cross the spread aggressively. Consider using market orders (cross the ask) for exits instead of limit orders.”

> “Track settlements — When a market settles, record whether we won or lost. Use this to adjust strategy.”

> “Reduce exposure limit rejects — Don't try to place orders on markets where we already have max exposure. Check before generating the order.”

> “Improve signal quality — The signal engine uses…

</details>
- d3d5cd97: The overarching objective is to make Mooney, a Kalshi cryptocurrency market-making bot, profitable in paper trading. The user explicitly…

<details><summary>d3d5cd97 session excerpt</summary>

## 1. Request and Intent

### Enduring objective

The overarching objective is to make **Mooney**, a Kalshi cryptocurrency market-making bot, profitable in paper trading. The user explicitly stated:

> “GOAL: Make the strategy PROFITABLE”

The motivation is that the bot lost most of its bankroll, declining from approximately **$10 to $0.92**. The user identified these causes:

1. The strategy bought YES contracts around **80–92¢**, creating small gains when correct but large losses when wrong.
2. **109 of 141 rejected orders** were attributed to per-market exposure limits.
3. Cash declined from approximately **$3.74 to $0.92**.
4. Exit signals fired, but positions often failed to close and went to settlement.
5. Settlements were not tracked, preventing learning and calibration.

The desired end state is a safer strategy that:

- Avoids expensive entries, with a target maximum purchase price near **70¢** and a corresponding minimum price near **30¢**.
- Preserves maker-only behavior for entries.
- Uses aggressive spread-crossing exits.
- Checks exposure before generating orders.
- Tracks settlement outcomes.
- Applies bounded calibration from settled results.
- Preserves freshness checks, risk gates, cash accounting, invariants, and safety behavior.
- Demonstrates positive returns across multiple 15-minute paper-trading windows.
- Creates a separate commit beginning with:

```text
PROFITABLE: <description of what made it profitable>
```

only after consistent positive…

</details>
- 5941f947: The overarching goal is to make Mooney, a Kalshi cryptocurrency market-making bot, profitable in paper trading. The original motivation was:

<details><summary>5941f947 session excerpt</summary>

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

Work shifted to a **verification freeze** for a large accumulated strategy-change stack. The code is believed to be on disk but remains incompletely verified and uncommitted. No further strategy features should be added until the existing changes are tested end-to-end.

The requested strategy improvements are:

1. Stop buying YES or NO at unfavorable high prices, especially 80–92 cents. Add entry-price caps or price bands, approximately avoiding purchases above 70 cents or below 30 cents on the relevant side.
2. Reduce repeated “Per-market exposure limit exceeded” rejects by checking exposure before generating orders.
3. Improve exits so they cross the spread aggressively and fill, potentially using market-style execution.
4. Track market settlements and win/loss outcomes.
5. Improve…

</details>
- 46757fa8: The project is Mooney, a Kalshi cryptocurrency market-making bot located at:

<details><summary>46757fa8 session excerpt</summary>

## 1. Request and Intent

### Enduring objective

The project is **Mooney**, a Kalshi cryptocurrency market-making bot located at:

`C:\Users\thoma\Documents\Projects\mooney`

The overarching goal is to make the strategy profitable in paper trading. The bot previously declined from approximately `$10` to about `$0.92`, largely because it:

- Bought YES/NO contracts at roughly 80–92¢, creating poor risk/reward.
- Continued generating orders after per-market exposure limits had been reached.
- Failed to cut losses effectively.
- Generated exits that did not fill.
- Did not track market settlements or use outcomes for calibration.
- Did not incorporate the official settlement index into signal quality.

The user’s original rationale that must remain preserved is:

> “Fix the risk/reward ratio — Don't buy YES at 80+ cents or NO at 80+ cents. The upside is too small relative to the downside. Add a max price cap (e.g., don't buy above 70 cents or below 30 cents on the respective side).”

> “Fix exit order fills — Exit orders are placed but don't fill. They need to cross the spread aggressively. Consider using market orders (cross the ask) for exits instead of limit orders.”

> “Track settlements — When a market settles, record whether we won or lost. Use this to adjust strategy.”

> “Reduce exposure limit rejects — Don't try to place orders on markets where we already have max exposure. Check before generating the order.”

> “Improve signal quality — The signal engine uses…

</details>
- 01488ed3: The overarching objective is to make Mooney, a Kalshi cryptocurrency market-making bot, profitable in paper trading. The user explicitly…

<details><summary>01488ed3 session excerpt</summary>

## 1. Request and Intent

### Enduring objective

The overarching objective is to make **Mooney**, a Kalshi cryptocurrency market-making bot, profitable in paper trading. The user explicitly stated:

> “GOAL: Make the strategy PROFITABLE”

The motivation is that the bot’s bankroll fell from approximately **$10 to ~$0.92**. The user identified these causes:

- YES contracts were being bought around **80–92¢**, producing small gains when correct but very large losses when wrong.
- **109 of 141 rejected orders** were attributed to per-market exposure limits.
- Cash declined from approximately **$3.74 to $0.92**.
- Exit signals fired, but positions frequently failed to close and went to settlement.
- Settlement outcomes were not tracked, preventing learning and calibration.

The intended end state is a safer, profitable strategy that:

- Avoids expensive entries, with a target maximum purchase price near **70¢** and corresponding minimum price near **30¢** for the opposite side.
- Preserves maker-only behavior for entries.
- Uses aggressive, spread-crossing exits.
- Checks exposure before generating orders.
- Tracks settlement outcomes.
- Applies bounded calibration based on settled results.
- Preserves freshness checks, risk gates, cash accounting, invariants, and safety behavior.
- Shows positive returns across multiple 15-minute paper-trading windows.
- Creates a separate commit beginning with:

```text
PROFITABLE: <description of what made it profitable>
```

only after…

</details>
- c66c2826: The project is Mooney, a Kalshi crypto market-making bot at:

<details><summary>c66c2826 session excerpt</summary>

## 1. Request and Intent

### Enduring objective

The project is **Mooney**, a Kalshi crypto market-making bot at:

`C:\Users\thoma\Documents\Projects\mooney`

The overarching goal is to make the strategy profitable in paper trading. The motivation is the bot’s severe losses and poor execution behavior:

- It was “buying YES at 80-92 cents.”
- “109 of 141 rejects are ‘Per-market exposure limit exceeded’.”
- Cash declined from `$3.74` to roughly `$0.92`, after previously starting near `$10`.
- Exit signals fired but positions did not fill, allowing them to settle as losses.
- Settlements were not tracked, preventing strategy calibration and learning.

The intended end state is:

- Positive returns over multiple 15-minute paper-trading windows.
- Verified fills, equity, profit factor, settlement outcomes, rejection reasons, drawdown, and unresolved positions.
- A verified commit whose message begins with:

  `PROFITABLE: <description of what made it profitable>`

No direct evidence of profitability has been obtained, and no verified `PROFITABLE:` commit exists.

### Current sub-task

The active work is release-gating a previously implemented profitability-fix stack:

1. Compile the repository.
2. Run focused execution and runner tests.
3. Run the full test suite.
4. Inspect Git status and diff.
5. Confirm protected files were not changed.
6. Commit only after successful verification.
7. Run the four-window paper simulation.
8. Evaluate fills, equity, profit factor,…

</details>
- fd2d7155: The overarching goal is to make Mooney, a Kalshi cryptocurrency market-making bot, profitable in paper trading. The original motivation was:

<details><summary>fd2d7155 session excerpt</summary>

## 1. Request and Intent

### Enduring objective

The overarching goal is to make **Mooney**, a Kalshi cryptocurrency market-making bot, profitable in paper trading. The original motivation was:

> “The bot currently LOSES money. It has gone from $10 to ~$0.92.”

The intended end state is:

- Positive post-fee returns across multiple 15-minute paper-trading windows.
- A tested and repeatable profitable strategy baseline.
- A final commit whose message begins with:

```text
PROFITABLE: <description of what made it profitable>
```

That commit must not be created until actual paper-trading evidence demonstrates consistent profitability. No such evidence has been captured.

### Current sub-task

The work moved into a **verification freeze** for a large, accumulated strategy-change stack. The code is believed to be on disk but remains incompletely verified and uncommitted. No additional strategy features should be added until the existing changes are tested end-to-end.

The intended strategy improvements are:

1. Stop buying YES or NO at unfavorable high prices, especially 80–92 cents. Add entry-price caps or price bands, approximately avoiding purchases above 70 cents or below 30 cents on the relevant side.
2. Reduce repeated “Per-market exposure limit exceeded” rejects by checking exposure before generating orders.
3. Improve exits so they cross the spread aggressively and fill, potentially using market-style execution.
4. Track market settlements and win/loss outcomes.
5.…

</details>

<!-- related -->
## Related
- [[Devin sessions 2026-09 pt121]]
- [[Devin sessions 2026-09 pt118]]
- [[Devin sessions 2026-09 pt122]]
- [[Mission control]]
- [[Meridian]]
