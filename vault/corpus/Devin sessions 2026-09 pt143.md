[[Meridian]] [[Mission control]]

# Devin sessions 2026-09 pt143

## 2026-09-12
- bbb131d7: The project is Mooney, a Kalshi crypto market-making bot. The overarching goal is to make the strategy profitable in paper trading. The…

<details><summary>bbb131d7 session excerpt</summary>

## 1. Request and Intent

### Enduring project objective

The project is Mooney, a Kalshi crypto market-making bot. The overarching goal is to make the strategy profitable in paper trading. The original motivation was:

> “The bot currently LOSES money. It has gone from $10 to ~$0.92.”

The original failure modes identified by the user were:

1. YES entries were bought at 80–92 cents, creating poor risk/reward.
2. 109 of 141 rejects were caused by per-market exposure limits.
3. Losses were not cut quickly enough.
4. Exit signals fired but did not fill, allowing positions to settle at a 100% loss.
5. Settlements were not tracked, preventing learning from outcomes.

The intended end state is a risk-controlled, profitable paper-trading strategy with:

- Better entry pricing.
- Reliable exit execution.
- Exposure-aware quoting.
- Settlement tracking and calibration.
- Improved signal quality.
- Positive returns across multiple complete paper-trading windows.

### Evolution of the work

The conversation investigated and specified several strategy changes:

- Symmetric entry price band:
  - `min_entry_price_cents`, default `30`.
  - `max_entry_price_cents`, default `70`.
  - Rejects entries outside the band with `entry_price_out_of_band`.
  - Applies to both YES and NO entries.
  - Does not block exits.
- Adaptive exit-cross depth:
  - `_exit_cross_depth` tracks repeated failed exit crosses.
  - Exit crossing depth increases up to `exit_escalation_max_ticks`.
- Exposure…

</details>
- 52a91b00: The overarching goal is to make Mooney, a Kalshi cryptocurrency market-making bot, safer and profitable in paper trading. The bot…

<details><summary>52a91b00 session excerpt</summary>

## 1. Request and Intent

### Enduring objective

The overarching goal is to make **Mooney**, a Kalshi cryptocurrency market-making bot, safer and profitable in paper trading. The bot previously declined from roughly `$10` to approximately `$0.92`, with losses attributed to poor entry risk/reward, unfilled exits, excessive exposure-limit order attempts, missing settlement tracking, and insufficient signal quality.

The original motivation that must remain preserved is:

> “Fix the risk/reward ratio — Don't buy YES at 80+ cents or NO at 80+ cents. The upside is too small relative to the downside. Add a max price cap (e.g., don't buy above 70 cents or below 30 cents on the respective side).”

> “Fix exit order fills — Exit orders are placed but don't fill. They need to cross the spread aggressively. Consider using market orders (cross the ask) for exits instead of limit orders.”

> “Track settlements — When a market settles, record whether we won or lost. Use this to adjust strategy.”

> “Reduce exposure limit rejects — Don't try to place orders on markets where we already have max exposure. Check before generating the order.”

> “Improve signal quality — The signal engine uses EMA/RSI/volatility but not the official settlement index. Wire in the CF Benchmarks feed if available.”

The intended end state is a tested strategy that:

- Enforces entry price caps and minimum payoff/risk constraints.
- Uses aggressive adaptive exits that cross the spread.
- Avoids generating orders…

</details>
- 7872d2e8: The overarching objective is to make Mooney, a Kalshi cryptocurrency market-making bot, profitable in paper trading. The motivation is the…

<details><summary>7872d2e8 session excerpt</summary>

## 1. Request and Intent

### Enduring objective

The overarching objective is to make **Mooney**, a Kalshi cryptocurrency market-making bot, profitable in paper trading. The motivation is the bot’s severe capital loss:

> “The bot currently LOSES money. It has gone from $10 to ~$0.92.”

The intended end state is:

- Positive realized returns after fees.
- Consistently positive performance across multiple 15-minute paper-trading windows.
- A tested and repeatable profitable baseline.
- A final commit whose message begins with:

```text
PROFITABLE: <description of what made it profitable>
```

No profitability claim or `PROFITABLE:` commit should be made without direct paper-trading evidence showing consistent positive post-fee returns.

### User-identified problems

The user highlighted:

1. YES contracts were being bought at 80–92 cents, creating poor risk/reward.
2. 109 of 141 rejected orders were caused by “Per-market exposure limit exceeded.”
3. Cash fell from $3.74 to approximately $0.92.
4. Exit signals fired, but positions often failed to close before settlement.
5. Settlement outcomes were not being tracked.

### Requested strategy changes

The user requested:

- Entry-price caps for YES and NO.
- Aggressive exit orders that cross the spread and fill.
- Settlement outcome tracking.
- Pre-order exposure checks.
- Better signal quality using the official settlement index / CF Benchmarks feed where available.
- A stronger evolutionary fitness function based on realized,…

</details>
- 4b581879: The overarching goal is to make Mooney, a Kalshi cryptocurrency market-making bot, profitable in paper trading. The user explicitly stated:

<details><summary>4b581879 session excerpt</summary>

## 1. Request and Intent

### Enduring objective

The overarching goal is to make **Mooney**, a Kalshi cryptocurrency market-making bot, profitable in paper trading. The user explicitly stated:

> “GOAL: Make the strategy PROFITABLE”

The bot had reportedly declined from approximately **$10 to ~$0.92**, primarily because it:

- Bought YES or NO contracts at very expensive prices, commonly 80–92¢.
- Accepted poor risk/reward: small gains on correct outcomes versus large losses on incorrect outcomes.
- Generated many orders rejected for exceeding per-market exposure.
- Produced exits that did not fill, leaving positions to settle at a total loss.
- Failed to track settlements and therefore could not learn from outcomes.

The intended end state is a safer, empirically validated strategy that:

- Avoids expensive entries and generally restricts entry prices to approximately 30–70¢.
- Uses maker-only routing for entries.
- Uses aggressive spread-crossing behavior for exits.
- Prevents exposure-limit rejects before orders are generated.
- Tracks settlements, proceeds, wins, losses, and realized profit.
- Uses settled outcomes for bounded calibration.
- Preserves freshness checks, risk gates, cash accounting, and invariants.
- Demonstrates positive returns over multiple complete 15-minute paper-trading windows.
- Creates a separate commit beginning with:
  `PROFITABLE: <description of what made it profitable>`
  only after consistent positive paper-trading evidence exists.

No…

</details>
- 0ac7e11b: The project is Mooney, a Kalshi cryptocurrency market-making bot located at:

<details><summary>0ac7e11b session excerpt</summary>

## 1. Request and Intent

### Enduring objective

The project is **Mooney**, a Kalshi cryptocurrency market-making bot located at:

`C:\Users\thoma\Documents\Projects\mooney`

The overarching user objective is to make the strategy profitable in paper trading. The bot previously declined from approximately `$10` to approximately `$0.92`. The user identified the main causes:

- It bought YES/NO contracts around 80–92¢, creating poor risk/reward.
- One losing contract could erase many small wins.
- It repeatedly attempted entries after reaching per-market exposure limits.
- Losses were not cut quickly enough.
- Exit orders were generated but often failed to fill before settlement.
- Settlements were not tracked, preventing outcome learning.

The intended end-state is:

> “When paper trading shows consistent positive returns across multiple 15-minute windows, make a commit with message "PROFITABLE: <description of what made it profitable>" to mark the split between unprofitable and profitable versions.”

There is no authoritative evidence that the bot has achieved consistent positive returns across multiple completed 15-minute paper-trading windows. No confirmed `PROFITABLE:` commit exists.

### Current sub-task

The immediate sub-task is verification and committing of an already implemented profitability stack. Static review suggested that ten profitability-related changes are present and internally consistent, with two reported corrections. Runtime verification remains…

</details>
- eabb2734: The overarching goal is to make the Mooney Kalshi crypto market-making bot profitable and safer in paper trading. The original motivation…

<details><summary>eabb2734 session excerpt</summary>

## 1. Request and Intent

### Enduring objective

The overarching goal is to make the Mooney Kalshi crypto market-making bot profitable and safer in paper trading. The original motivation was sustained losses: the paper balance fell from approximately `$10` to about `$0.92`.

The user identified these primary causes:

- YES/NO contracts were bought at poor risk/reward prices, especially around 80–92¢.
- Frequent `Per-market exposure limit exceeded` order rejects.
- Slow cash bleed and inadequate loss control.
- Exit signals frequently fired without fills, leaving positions to settle at a 100% loss.
- Settlements were not tracked, so the strategy could not learn from outcomes.

The intended end-state is:

- Safer entry pricing.
- Better exit fills.
- Less reject churn.
- Settlement tracking and calibration.
- Demonstrated positive paper-trading returns over multiple 15-minute windows.

A commit beginning with `PROFITABLE:` is reserved for actual consistent positive returns. Passing tests or a synthetic simulation is insufficient to claim profitability.

### Current sub-task

The active sub-task is implementing and verifying a ten-part profitability stack after the earlier `GATE-001` settlement-proximity safety change.

The requested workflow is:

1. Implement focused strategy changes.
2. Run compile checks, focused tests, the full test suite, and an offline simulation.
3. Inspect Git state and the complete diff.
4. Commit the feature stack only after runtime verification…

</details>
- 911d4415: The overarching goal is to make Mooney, a Kalshi cryptocurrency market-making bot, profitable in paper trading. The motivation is the bot’s…

<details><summary>911d4415 session excerpt</summary>

## 1. Request and Intent

### Enduring objective

The overarching goal is to make **Mooney**, a Kalshi cryptocurrency market-making bot, profitable in paper trading. The motivation is the bot’s severe capital loss:

> “The bot currently LOSES money. It has gone from $10 to ~$0.92.”

The intended end state is:

- Positive realized returns after fees.
- Consistently positive results across multiple 15-minute paper-trading windows.
- A tested and repeatable profitable baseline.
- A final commit whose message begins with:

```text
PROFITABLE: <description of what made it profitable>
```

No profitability claim or `PROFITABLE:` commit should be made without direct paper-trading evidence showing consistent positive post-fee returns.

### User-identified problems

The user identified:

1. YES contracts were being bought at 80–92 cents, creating poor risk/reward.
2. 109 of 141 rejected orders were caused by “Per-market exposure limit exceeded.”
3. Cash fell from $3.74 to approximately $0.92.
4. Exit signals fired, but positions often failed to close before settlement.
5. Settlement outcomes were not being tracked.

### Requested strategy improvements

The user requested:

- Entry-price caps for YES and NO contracts.
- Aggressive exit orders that cross the spread and fill.
- Settlement outcome tracking.
- Pre-order exposure checks.
- Better signal quality using the official settlement index / CF Benchmarks feed where available.
- A stronger evolutionary fitness function based on…

</details>
- b5c3b91c: The overall objective is to make Mooney, a Kalshi cryptocurrency market-making bot, safer and profitable in paper trading. The bot…

<details><summary>b5c3b91c session excerpt</summary>

## 1. Request and Intent

### Enduring objective

The overall objective is to make **Mooney**, a Kalshi cryptocurrency market-making bot, safer and profitable in paper trading. The bot previously declined from approximately `$10` to about `$0.92`, with observed losses attributed to poor entry risk/reward, unfilled exits, excessive exposure-limit attempts, absent settlement tracking, and weak signal quality.

The original motivation that must remain preserved is:

> “Fix the risk/reward ratio — Don't buy YES at 80+ cents or NO at 80+ cents. The upside is too small relative to the downside. Add a max price cap (e.g., don't buy above 70 cents or below 30 cents on the respective side).”

> “Fix exit order fills — Exit orders are placed but don't fill. They need to cross the spread aggressively. Consider using market orders (cross the ask) for exits instead of limit orders.”

> “Track settlements — When a market settles, record whether we won or lost. Use this to adjust strategy.”

> “Reduce exposure limit rejects — Don't try to place orders on markets where we already have max exposure. Check before generating the order.”

> “Improve signal quality — The signal engine uses EMA/RSI/volatility but not the official settlement index. Wire in the CF Benchmarks feed if available.”

The intended end state is a tested strategy that:

- Enforces entry price caps and minimum payoff/risk constraints.
- Uses aggressive adaptive exits that cross the spread.
- Avoids generating orders when…

</details>

<!-- related -->
## Related
- [[Devin sessions 2026-09 pt130]]
- [[Devin sessions 2026-09 pt149]]
- [[Devin sessions 2026-09 pt124]]
- [[Mission control]]
- [[Meridian]]
