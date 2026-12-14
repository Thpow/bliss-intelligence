[[Meridian]] [[Mission control]]

# Devin sessions 2026-09 pt128

## 2026-09-12
- 0b53bd5f: The project is Mooney, a Kalshi crypto market-making bot at:

<details><summary>0b53bd5f session excerpt</summary>

## 1. Request and Intent

### Enduring objective

The project is **Mooney**, a Kalshi crypto market-making bot at:

`C:\Users\thoma\Documents\Projects\mooney`

The overarching goal is to make the strategy profitable in paper trading. The motivation is substantial capital loss and poor execution:

- The bot was “Buying YES at 80-92 cents.”
- “109 of 141 rejects are ‘Per-market exposure limit exceeded’.”
- Cash fell from `$3.74` to approximately `$0.92`, after starting near `$10`.
- Exit signals fired, but positions did not fill and later settled as losses.
- Settlements were not being tracked, preventing calibration and learning.

The intended end state is:

- Positive returns across multiple 15-minute paper-trading windows.
- Verified fills, equity, profit factor, settlement outcomes, rejection reasons, drawdown, and unresolved positions.
- A verified commit whose message begins with:

  `PROFITABLE: <description of what made it profitable>`

No verified profitability result, runtime output, or valid `PROFITABLE:` commit has been obtained.

### Current sub-task

The active work is release-gating an already implemented profitability-fix stack:

1. Compile the repository.
2. Run focused execution and runner tests.
3. Run the full test suite.
4. Inspect Git status and the complete diff.
5. Confirm `.env`, `private-key.pem`, and `state/` were not modified.
6. Commit only verified intended changes.
7. Run the four-window paper simulation.
8. Evaluate fills, equity, profit factor,…

</details>
- b6032a70: The overarching goal is to make Mooney, a Kalshi cryptocurrency market-making bot, profitable in paper trading. The original motivation was:

<details><summary>b6032a70 session excerpt</summary>

## 1. Request and Intent

### Enduring objective

The overarching goal is to make **Mooney**, a Kalshi cryptocurrency market-making bot, profitable in paper trading. The original motivation was:

> “The bot currently LOSES money. It has gone from $10 to ~$0.92.”

The intended end state is:

- Positive **post-fee** returns across multiple 15-minute paper-trading windows.
- A tested, repeatable profitable strategy baseline.
- A final commit whose message begins with:

```text
PROFITABLE: <description of what made it profitable>
```

Profitability must not be claimed, and that commit must not be created, until actual paper-trading evidence demonstrates consistent positive post-fee returns.

### Current sub-task

The work is currently blocked in a verification freeze. A substantial, reportedly ten-feature strategy-change stack exists on disk but is uncommitted and has not been runtime-verified. The next step is to restore command execution or obtain pasted command output, inspect the complete diff, and run the required validation sequence.

No further strategy features should be added until verification is complete.

### Problems the accumulated changes target

The accumulated implementation reportedly addresses:

- Buying YES or NO contracts at unfavorable prices, especially 80–92 cents.
- Entry price caps and bands, approximately avoiding purchases above 70 cents or below 30 cents on the relevant side.
- Repeated order generation after per-market exposure limits are reached.
-…

</details>
- 353e8d1a: The overarching objective is to make Mooney, a Kalshi cryptocurrency market-making bot, profitable in paper trading. The user explicitly…

<details><summary>353e8d1a session excerpt</summary>

## 1. Request and Intent

### Enduring objective

The overarching objective is to make **Mooney**, a Kalshi cryptocurrency market-making bot, profitable in paper trading. The user explicitly stated:

> “GOAL: Make the strategy PROFITABLE”

The motivation is that the bot has reportedly declined from approximately **$10 to ~$0.92**. The user identified the principal causes:

- The strategy buys YES contracts at **80–92¢**, creating poor risk/reward: small gains on wins versus very large losses on misses.
- **109 of 141 rejects** were caused by “Per-market exposure limit exceeded,” indicating repeated attempts to add positions that were already at their limits.
- Cash fell from **$3.74 to $0.92** because losses were not cut quickly enough.
- Exits were generated but did not fill, resulting in positions settling as losses.
- Settlements, proceeds, wins, and losses were not being tracked, preventing learning and accurate accounting.

The intended end state is a safer, empirically validated strategy that:

- Avoids expensive entries, targeting a maximum purchase price near **70¢**.
- Uses maker-only entry orders.
- Uses aggressive, spread-crossing exits.
- Checks exposure before generating orders.
- Tracks settlements, proceeds, wins, and losses.
- Applies bounded calibration based on settled outcomes.
- Preserves freshness checks, risk gates, cash accounting, and invariants.
- Demonstrates positive returns across multiple 15-minute paper-trading windows.
- Creates a separate…

</details>
- 1f5718cf: The overall goal is to make Mooney, a Kalshi cryptocurrency market-making bot, safer and profitable in paper trading. The bot previously…

<details><summary>1f5718cf session excerpt</summary>

## 1. Request and Intent

### Enduring objective

The overall goal is to make **Mooney**, a Kalshi cryptocurrency market-making bot, safer and profitable in paper trading. The bot previously fell from roughly `$10` to approximately `$0.92` because it accepted poor risk/reward trades, repeatedly attempted orders after reaching exposure limits, failed to liquidate positions, did not account for settlements, and used incomplete signal inputs.

The original rationale to preserve is:

> “Fix the risk/reward ratio — Don't buy YES at 80+ cents or NO at 80+ cents. The upside is too small relative to the downside. Add a max price cap (e.g., don't buy above 70 cents or below 30 cents on the respective side).”

> “Fix exit order fills — Exit orders are placed but don't fill. They need to cross the spread aggressively. Consider using market orders (cross the ask) for exits instead of limit orders.”

> “Track settlements — When a market settles, record whether we won or lost. Use this to adjust strategy.”

> “Reduce exposure limit rejects — Don't try to place orders on markets where we already have max exposure. Check before generating the order.”

> “Improve signal quality — The signal engine uses EMA/RSI/volatility but not the official settlement index. Wire in the CF Benchmarks feed if available.”

The intended end state is a tested strategy that:

- Enforces entry price bands and payoff/risk constraints.
- Uses adaptive, aggressive exits that cross the spread.
- Filters exposure…

</details>
- ebec9d9b: The project is Mooney, a Kalshi crypto market-making bot at:

<details><summary>ebec9d9b session excerpt</summary>

## 1. Request and Intent

### Enduring objective

The project is **Mooney**, a Kalshi crypto market-making bot at:

`C:\Users\thoma\Documents\Projects\mooney`

The overarching goal is to make the trading strategy profitable in paper trading. The bot previously lost substantial capital, declining from approximately `$10` to approximately `$0.92`. The user identified these main causes:

- Buying YES/NO contracts around 80–92¢, creating poor risk/reward.
- A single losing contract wiping out many small wins.
- Repeated order attempts after per-market exposure limits were reached.
- Losses not being cut quickly enough.
- Exit signals being generated without orders filling before settlement.
- Settlements not being tracked, preventing outcome-based learning.

The intended end-state is:

> “When paper trading shows consistent positive returns across multiple 15-minute windows, make a commit with message "PROFITABLE: <description of what made it profitable>" to mark the split between unprofitable and profitable versions.”

There is currently no verified evidence that the bot is profitable and no confirmed `PROFITABLE:` commit. Profitability must not be claimed based on static inspection or unverified simulation.

### Current sub-task

The active work is verification and repository inspection, not further strategy redesign. A ten-part profitability stack was implemented in the working tree and statically reviewed, but is believed to remain uncommitted and runtime-unverified.

The…

</details>
- 0f5fbfd4: The overarching goal is to make Mooney, a Kalshi cryptocurrency market-making bot, profitable in paper trading. The original motivation was:

<details><summary>0f5fbfd4 session excerpt</summary>

## 1. Request and Intent

### Enduring objective

The overarching goal is to make **Mooney**, a Kalshi cryptocurrency market-making bot, profitable in paper trading. The original motivation was:

> “The bot currently LOSES money. It has gone from $10 to ~$0.92.”

The intended end state is:

- Positive **post-fee** returns across multiple 15-minute paper-trading windows.
- A tested, repeatable profitable strategy baseline.
- A final commit whose message begins with:

```text
PROFITABLE: <description of what made it profitable>
```

Profitability must not be claimed, and that commit must not be created, until actual paper-trading evidence demonstrates consistent positive post-fee returns.

### Current sub-task

The work is blocked in a verification freeze. A substantial ten-feature strategy-change stack reportedly exists on disk, but runtime verification and repository-state confirmation have not been captured in this session. The next step is to restore command execution or obtain pasted command output, inspect the complete diff, and run the required validation sequence.

No further strategy features should be added until verification is complete.

### Problems the accumulated changes target

The implementation stack reportedly addresses:

- Buying YES or NO contracts at unfavorable prices, especially 80–92 cents.
- Entry price caps and bands, approximately avoiding purchases above 70 cents or below 30 cents on the relevant side.
- Repeated order generation after per-market…

</details>
- 16aff8e4: The overarching objective is to make Mooney, a Kalshi cryptocurrency market-making bot, profitable in paper trading. The user explicitly…

<details><summary>16aff8e4 session excerpt</summary>

## 1. Request and Intent

### Enduring objective

The overarching objective is to make **Mooney**, a Kalshi cryptocurrency market-making bot, profitable in paper trading. The user explicitly stated:

> “GOAL: Make the strategy PROFITABLE”

The motivation is that the bot reportedly declined from approximately **$10 to ~$0.92**. The user identified these causes:

- YES contracts were bought at **80–92¢**, producing small gains on wins but very large losses on misses.
- **109 of 141 rejects** were caused by “Per-market exposure limit exceeded,” showing repeated attempts to add positions already at their limits.
- Cash declined from **$3.74 to $0.92** because losses were not cut quickly enough.
- Exit signals fired but orders did not fill, so positions settled as losses.
- Settlements, proceeds, wins, and losses were not tracked, preventing accurate accounting and learning.

The desired end state is a safer, empirically validated strategy that:

- Avoids expensive entries, with a target maximum purchase price around **70¢**.
- Uses maker-only entry orders.
- Uses aggressive, spread-crossing exit orders.
- Checks exposure before generating orders.
- Tracks settlements, proceeds, wins, and losses.
- Applies bounded calibration based on settled outcomes.
- Preserves freshness checks, risk gates, cash accounting, and invariants.
- Demonstrates positive returns across multiple 15-minute paper-trading windows.
- Creates a separate commit beginning with:
  ```text
  PROFITABLE:…

</details>
- bb9d2994: The overall objective is to make Mooney, a Kalshi cryptocurrency market-making bot, safer and profitable in paper trading. The bot…

<details><summary>bb9d2994 session excerpt</summary>

## 1. Request and Intent

### Enduring objective

The overall objective is to make **Mooney**, a Kalshi cryptocurrency market-making bot, safer and profitable in paper trading. The bot previously declined from roughly `$10` to approximately `$0.92` because it accepted poor risk/reward trades, repeatedly attempted orders after reaching exposure limits, failed to liquidate positions, did not account for settlements, and used incomplete signal inputs.

The original rationale to preserve is:

> “Fix the risk/reward ratio — Don't buy YES at 80+ cents or NO at 80+ cents. The upside is too small relative to the downside. Add a max price cap (e.g., don't buy above 70 cents or below 30 cents on the respective side).”

> “Fix exit order fills — Exit orders are placed but don't fill. They need to cross the spread aggressively. Consider using market orders (cross the ask) for exits instead of limit orders.”

> “Track settlements — When a market settles, record whether we won or lost. Use this to adjust strategy.”

> “Reduce exposure limit rejects — Don't try to place orders on markets where we already have max exposure. Check before generating the order.”

> “Improve signal quality — The signal engine uses EMA/RSI/volatility but not the official settlement index. Wire in the CF Benchmarks feed if available.”

The intended end state is a tested strategy that:

- Enforces entry price bands and payoff/risk constraints.
- Uses adaptive, aggressive exits that cross the spread.
- Filters…

</details>

<!-- related -->
## Related
- [[Devin sessions 2026-09 pt126]]
- [[Devin sessions 2026-09 pt127]]
- [[Devin sessions 2026-09 pt130]]
- [[Mission control]]
- [[Meridian]]
