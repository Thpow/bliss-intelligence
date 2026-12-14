[[Meridian]] [[Mission control]]

# Devin sessions 2026-09 pt118

## 2026-09-12
- aa5fba73: The project is Mooney, a Kalshi crypto market-making bot located at:

<details><summary>aa5fba73 session excerpt</summary>

## 1. Request and Intent

### Enduring objective

The project is **Mooney**, a Kalshi crypto market-making bot located at:

`C:\Users\thoma\Documents\Projects\mooney`

The overarching objective is to make the strategy profitable in paper trading. The motivation is the bot’s severe capital loss and poor execution behavior, specifically:

- “Buying YES at 80-92 cents”
- “109 of 141 rejects are ‘Per-market exposure limit exceeded’”
- Cash declining from `$3.74` to `$0.92`, after previously starting near `$10`
- Exit signals firing without fills, leaving positions to settle as losses
- Settlements not being tracked, preventing calibration and learning

The intended end state is:

- Positive returns across multiple 15-minute paper-trading windows.
- Verified fills, equity, profit factor, settlement outcomes, rejection reasons, drawdown, and unresolved positions.
- A verified commit whose message begins with:

  `PROFITABLE: <description of what made it profitable>`

No direct runtime evidence of profitability has been obtained. No verified `PROFITABLE:` commit exists.

### Current sub-task

A ten-feature profitability-fix stack is believed to be present on disk but remains unverified and likely uncommitted. The current work is release-gating that stack before adding more strategy changes:

1. Compile the repository.
2. Run focused execution and runner tests.
3. Run the full test suite.
4. Inspect Git status and diff.
5. Confirm protected files were not changed.
6. Commit only…

</details>
- 53242935: The enduring objective is to make Mooney, a Kalshi cryptocurrency market-making bot, profitable in paper trading. The user explicitly…

<details><summary>53242935 session excerpt</summary>

## 1. Request and Intent

The enduring objective is to make **Mooney**, a Kalshi cryptocurrency market-making bot, profitable in paper trading. The user explicitly stated:

> “GOAL: Make the strategy PROFITABLE”

The original motivation is that the bot lost most of its bankroll, declining from approximately **$10 to $0.92**, due to poor risk/reward entries and inadequate position management:

- It bought YES contracts around **80–92¢**, where a small gain could not compensate for a large loss.
- **109 of 141 rejected orders** were caused by per-market exposure limits.
- Cash declined from **$3.74 to $0.92**.
- Exit signals fired but positions frequently failed to close before settlement.
- Settlement outcomes were not being tracked, preventing strategy learning and calibration.

The desired end state is a safer strategy that:

- Avoids expensive entries, approximately above **70¢**.
- Preserves maker-only behavior for entries.
- Uses aggressive spread-crossing exits.
- Checks exposure before generating orders.
- Tracks settlement outcomes and applies bounded calibration.
- Preserves freshness checks, safety gates, cash accounting, and invariants.
- Demonstrates positive returns over multiple 15-minute paper-trading windows.
- Creates a separate commit beginning with:
  `PROFITABLE: <description of what made it profitable>`
  only after consistent positive paper-trading results.

The current sub-task is verification and consolidation of a broad profitability/risk-control…

</details>
- d31ab948: The project is Mooney, a Kalshi cryptocurrency market-making bot at:

<details><summary>d31ab948 session excerpt</summary>

## 1. Request and Intent

### Enduring objective

The project is **Mooney**, a Kalshi cryptocurrency market-making bot at:

`C:\Users\thoma\Documents\Projects\mooney`

The overarching objective is to make the strategy profitable in paper trading. The bot previously declined from approximately `$10` to about `$0.92`, primarily due to:

- Buying YES contracts around 80–92¢, creating poor risk/reward.
- Repeated attempts to place orders after reaching per-market exposure limits.
- Gradual capital bleed without sufficient risk controls.
- Exit signals producing orders that did not fill.
- No settlement tracking or calibration from win/loss outcomes.

The original rationale that must remain preserved is:

> “Fix the risk/reward ratio — Don't buy YES at 80+ cents or NO at 80+ cents. The upside is too small relative to the downside. Add a max price cap (e.g., don't buy above 70 cents or below 30 cents on the respective side).”

> “Fix exit order fills — Exit orders are placed but don't fill. They need to cross the spread aggressively. Consider using market orders (cross the ask) for exits instead of limit orders.”

> “Track settlements — When a market settles, record whether we won or lost. Use this to adjust strategy.”

> “Reduce exposure limit rejects — Don't try to place orders on markets where we already have max exposure. Check before generating the order.”

> “Improve signal quality — The signal engine uses EMA/RSI/volatility but not the official settlement index. Wire in the…

</details>
- 05bc59a7: The enduring objective is to make Mooney, a Kalshi cryptocurrency market-making bot, profitable in paper trading. The original motivation…

<details><summary>05bc59a7 session excerpt</summary>

1. Request and Intent

The enduring objective is to make **Mooney**, a Kalshi cryptocurrency market-making bot, profitable in paper trading. The original motivation was explicitly:

> “The bot currently LOSES money. It has gone from $10 to ~$0.92.”

The intended end state is:

- Positive post-fee returns across multiple 15-minute paper-trading windows.
- A tested, repeatable profitable strategy baseline.
- A final commit whose message begins with:

```text
PROFITABLE: <description of what made it profitable>
```

That commit must not be created until actual paper-trading evidence demonstrates consistent profitability. No such evidence has been captured.

The current sub-task is a **verification freeze** for a large accumulated strategy-change stack. The changes are believed to be present on disk but remain incompletely verified and uncommitted. No additional strategy features should be added until the existing stack is verified.

The user’s requested strategy improvements were:

1. Stop buying YES or NO at unfavorable high prices, especially 80–92 cents. Add entry-price caps, approximately avoiding purchases above 70 cents or below 30 cents on the relevant side.
2. Reduce repeated “Per-market exposure limit exceeded” rejects by checking exposure before generating orders.
3. Improve exits so they cross the spread aggressively and actually fill, potentially using market-style execution.
4. Track market settlements and win/loss outcomes.
5. Improve signal quality and consider…

</details>
- ee7eccbb: The enduring objective is to make Mooney, a Kalshi cryptocurrency market-making bot, profitable in paper trading. The user’s explicit goal…

<details><summary>ee7eccbb session excerpt</summary>

## 1. Request and Intent

The enduring objective is to make **Mooney**, a Kalshi cryptocurrency market-making bot, profitable in paper trading. The user’s explicit goal is:

> “GOAL: Make the strategy PROFITABLE”

The motivation is that the bot previously lost most of its bankroll, falling from approximately **$10 to $0.92**. The identified causes were:

- Buying YES contracts around **80–92¢**, creating poor risk/reward: small gains when correct and large losses when wrong.
- **109 of 141 rejected orders** caused by per-market exposure limits.
- Cash declining from approximately **$3.74 to $0.92**.
- Exit signals firing but positions often failing to close before settlement.
- No settlement tracking, preventing learning and calibration.

The intended end state is a safer strategy that:

- Avoids expensive entries, with a target cap around **70¢** or lower.
- Preserves maker-only behavior for entries.
- Uses aggressive spread-crossing exits.
- Checks exposure before generating orders.
- Tracks settlement outcomes.
- Applies bounded signal calibration.
- Preserves freshness checks, risk gates, cash accounting, invariants, and safety behavior.
- Demonstrates positive returns over multiple 15-minute paper-trading windows.
- Creates a separate commit beginning with:

```text
PROFITABLE: <description of what made it profitable>
```

only after consistent positive paper-trading evidence exists.

The current sub-task is verification and consolidation of a broad…

</details>
- e19daa7b: The project is Mooney, a Kalshi cryptocurrency market-making bot located at:

<details><summary>e19daa7b session excerpt</summary>

## 1. Request and Intent

### Enduring objective

The project is **Mooney**, a Kalshi cryptocurrency market-making bot located at:

`C:\Users\thoma\Documents\Projects\mooney`

The overarching goal is to make the strategy profitable in paper trading. The bot previously declined from approximately `$10` to about `$0.92`, primarily because it:

- Bought YES contracts around 80–92¢, creating poor risk/reward.
- Repeatedly attempted orders after reaching per-market exposure limits.
- Suffered gradual capital bleed without adequate risk controls.
- Generated exit signals whose orders did not fill.
- Did not track settlements or use win/loss outcomes for calibration.

The original rationale that must remain preserved is:

> “Fix the risk/reward ratio — Don't buy YES at 80+ cents or NO at 80+ cents. The upside is too small relative to the downside. Add a max price cap (e.g., don't buy above 70 cents or below 30 cents on the respective side).”

> “Fix exit order fills — Exit orders are placed but don't fill. They need to cross the spread aggressively. Consider using market orders (cross the ask) for exits instead of limit orders.”

> “Track settlements — When a market settles, record whether we won or lost. Use this to adjust strategy.”

> “Reduce exposure limit rejects — Don't try to place orders on markets where we already have max exposure. Check before generating the order.”

> “Improve signal quality — The signal engine uses EMA/RSI/volatility but not the official settlement…

</details>
- 9c1bc79c: The overall objective is to make Mooney, a Kalshi cryptocurrency market-making bot, profitable in paper trading. The original motivation…

<details><summary>9c1bc79c session excerpt</summary>

## 1. Request and Intent

### Enduring objective

The overall objective is to make **Mooney**, a Kalshi cryptocurrency market-making bot, profitable in paper trading. The original motivation was:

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

The current work is a **verification freeze** for a large accumulated strategy-change stack. The changes are believed to be present on disk, but remain incompletely verified and uncommitted. No additional strategy features should be added until the existing stack has been tested end-to-end.

The requested strategy improvements are:

1. Stop buying YES or NO at unfavorable high prices, especially 80–92 cents. Add entry-price caps or price bands, approximately avoiding purchases above 70 cents or below 30 cents on the relevant side.
2. Reduce repeated “Per-market exposure limit exceeded” rejects by checking exposure before generating orders.
3. Improve exits so they cross the spread aggressively and actually fill, potentially using market-style execution.
4. Track market settlements and…

</details>
- 356baa06: The project is Mooney, a Kalshi crypto market-making bot at:

<details><summary>356baa06 session excerpt</summary>

## 1. Request and Intent

### Enduring objective

The project is **Mooney**, a Kalshi crypto market-making bot at:

`C:\Users\thoma\Documents\Projects\mooney`

The overarching goal is to make the strategy profitable in paper trading. The motivation is severe capital loss and poor execution behavior:

- “Buying YES at 80-92 cents”
- “109 of 141 rejects are ‘Per-market exposure limit exceeded’”
- Cash falling from `$3.74` to approximately `$0.92`, after previously starting near `$10`
- Exit signals firing without fills, leaving positions to settle as losses
- Settlements not being tracked, preventing strategy calibration and learning

The intended end state is:

- Positive returns over multiple 15-minute paper-trading windows.
- Verified fills, equity, profit factor, settlement outcomes, rejection reasons, drawdown, and unresolved positions.
- A verified commit whose message begins with:

  `PROFITABLE: <description of what made it profitable>`

No direct runtime evidence of profitability has been obtained, and no verified `PROFITABLE:` commit exists.

### Current sub-task

The active work is release-gating an existing profitability-fix stack before adding further strategy changes:

1. Compile the repository.
2. Run focused execution and runner tests.
3. Run the full test suite.
4. Inspect Git status and diff.
5. Confirm protected files were not changed.
6. Commit only after successful verification.
7. Run the four-window paper simulation.
8. Evaluate fills, equity, profit…

</details>

<!-- related -->
## Related
- [[Devin sessions 2026-09 pt120]]
- [[Devin sessions 2026-09 pt121]]
- [[Devin sessions 2026-09 pt122]]
- [[Mission control]]
- [[Meridian]]
