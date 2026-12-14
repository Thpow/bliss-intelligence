[[Meridian]] [[Mission control]]

# Devin sessions 2026-09 pt126

## 2026-09-12
- 6da3622b: The overall goal is to make Mooney, a Kalshi cryptocurrency market-making bot, safer and profitable in paper trading. The bot reportedly…

<details><summary>6da3622b session excerpt</summary>

## 1. Request and Intent

### Enduring objective

The overall goal is to make **Mooney**, a Kalshi cryptocurrency market-making bot, safer and profitable in paper trading. The bot reportedly declined from approximately `$10` to `$0.92` because it:

- Bought YES contracts around 80–92¢, creating poor risk/reward.
- Continued generating orders after reaching per-market exposure limits.
- Failed to exit positions aggressively enough, allowing contracts to settle at a total loss.
- Did not record settlement results or use them for calibration.
- Used EMA/RSI/volatility signals without incorporating the official settlement index.

The original rationale that must remain preserved is:

> “Fix the risk/reward ratio — Don't buy YES at 80+ cents or NO at 80+ cents. The upside is too small relative to the downside. Add a max price cap (e.g., don't buy above 70 cents or below 30 cents on the respective side).”

> “Fix exit order fills — Exit orders are placed but don't fill. They need to cross the spread aggressively. Consider using market orders (cross the ask) for exits instead of limit orders.”

> “Track settlements — When a market settles, record whether we won or lost. Use this to adjust strategy.”

> “Reduce exposure limit rejects — Don't try to place orders on markets where we already have max exposure. Check before generating the order.”

> “Improve signal quality — The signal engine uses EMA/RSI/volatility but not the official settlement index. Wire in the CF Benchmarks feed…

</details>
- 36817036: The project is Mooney, a Kalshi crypto market-making bot located at:

<details><summary>36817036 session excerpt</summary>

## 1. Request and Intent

### Enduring objective

The project is **Mooney**, a Kalshi crypto market-making bot located at:

`C:\Users\thoma\Documents\Projects\mooney`

The overarching objective is to make the strategy profitable in paper trading. The motivation is that the bot lost substantial capital, declining from approximately `$10` to approximately `$0.92`. The user identified the main causes:

- Buying YES/NO contracts around 80–92¢, producing poor risk/reward.
- A single losing contract erasing several small wins.
- Repeated order attempts after per-market exposure limits were reached.
- Losses not being cut quickly enough.
- Exit signals firing without orders filling before settlement.
- Settlements not being tracked, preventing learning from outcomes.

The intended end-state is:

> “When paper trading shows consistent positive returns across multiple 15-minute windows, make a commit with message "PROFITABLE: <description of what made it profitable>" to mark the split between unprofitable and profitable versions.”

There is no verified profitable runtime evidence and no confirmed `PROFITABLE:` commit. The bot must not be described as profitable.

### Current sub-task

The active work is verification and repository inspection, not further strategy redesign. A ten-part profitability stack was implemented in the working tree and statically reviewed, but it remains uncommitted and has not received runtime verification.

The feature freeze is active. The next work must:…

</details>
- 5a143bac: The overarching objective is to make Mooney, a Kalshi cryptocurrency market-making bot, profitable in paper trading. The user explicitly…

<details><summary>5a143bac session excerpt</summary>

## 1. Request and Intent

### Enduring objective

The overarching objective is to make **Mooney**, a Kalshi cryptocurrency market-making bot, profitable in paper trading. The user explicitly stated:

> “GOAL: Make the strategy PROFITABLE”

The bot reportedly declined from approximately **$10 to ~$0.92**. The motivation is to stop capital bleed caused by:

- Buying YES contracts at 80–92¢, creating poor risk/reward.
- Repeatedly attempting orders after per-market exposure limits were reached.
- Failing to cut losses quickly enough.
- Generating exits that did not fill before settlement.
- Failing to track settlements, wins, losses, and proceeds.

The intended end state is a safer, empirically validated strategy that:

- Avoids expensive entries, targeting a maximum purchase price around 70¢ and avoiding prior 80–92¢ entries.
- Uses maker-only entry orders.
- Uses aggressive, spread-crossing exits.
- Checks exposure before generating orders.
- Tracks settlements, proceeds, wins, and losses.
- Applies bounded calibration based on settled outcomes.
- Preserves freshness checks, risk gates, cash accounting, and invariants.
- Demonstrates positive returns across multiple 15-minute paper-trading windows.
- Creates a separate commit beginning with:
  ```text
  PROFITABLE: <description of what made it profitable>
  ```
  only after consistent positive paper-trading evidence exists.

### Current sub-task

The immediate sub-task is verification and consolidation of a broad…

</details>
- 9f8b0ca3: The project is Mooney, a Kalshi crypto market-making bot at:

<details><summary>9f8b0ca3 session excerpt</summary>

## 1. Request and Intent

### Enduring objective

The project is **Mooney**, a Kalshi crypto market-making bot at:

`C:\Users\thoma\Documents\Projects\mooney`

The overarching goal is to make the strategy profitable in paper trading. The motivation is substantial capital loss and poor execution:

- “Buying YES at 80-92 cents”
- “109 of 141 rejects are ‘Per-market exposure limit exceeded’”
- Cash fell from `$3.74` to approximately `$0.92`, after starting near `$10`
- Exit signals fired, but positions did not fill and later settled as losses
- Settlements were not being tracked, preventing calibration and learning

The intended end state is:

- Positive returns across multiple 15-minute paper-trading windows
- Verified fills, equity, profit factor, settlements, rejection reasons, drawdown, and unresolved positions
- A verified commit whose message starts with:

  `PROFITABLE: <description of what made it profitable>`

No verified profitability result, runtime output, or valid `PROFITABLE:` commit has been obtained.

### Current sub-task

The active work is release-gating an already implemented profitability-fix stack:

1. Compile the repository.
2. Run focused execution and runner tests.
3. Run the full test suite.
4. Inspect Git status and complete diff.
5. Confirm `.env`, `private-key.pem`, and `state/` were not modified.
6. Commit only verified intended changes.
7. Run the four-window paper simulation.
8. Evaluate fills, equity, profit factor, settlements, rejection…

</details>
- 290ed0b0: The overarching objective is to make Mooney, a Kalshi cryptocurrency market-making bot, profitable in paper trading. The original…

<details><summary>290ed0b0 session excerpt</summary>

## 1. Request and Intent

### Enduring objective

The overarching objective is to make **Mooney**, a Kalshi cryptocurrency market-making bot, profitable in paper trading. The original motivation was explicitly stated:

> “The bot currently LOSES money. It has gone from $10 to ~$0.92.”

The intended end state is:

- Positive **post-fee** returns across multiple 15-minute paper-trading windows.
- A tested and repeatable profitable strategy baseline.
- A final commit whose message begins with:

```text
PROFITABLE: <description of what made it profitable>
```

Profitability must not be claimed and that commit must not be created until actual paper-trading evidence shows consistent positive post-fee returns.

### Current sub-task

The work is blocked in a verification freeze. A large, accumulated strategy-change stack is reportedly present on disk but remains uncommitted and incompletely verified. The next agent must restore command execution or obtain pasted command output, then inspect and verify the accumulated changes before making any further modifications.

No new strategy features should be added until verification is complete.

### Problems the accumulated changes target

The strategy work addresses:

- Purchases of YES or NO contracts at unfavorable prices, particularly 80–92 cents.
- Entry price caps/bands, approximately avoiding purchases above 70 cents or below 30 cents on the relevant side.
- Repeated orders after per-market exposure limits have been reached.
- Exit…

</details>
- 210012c2: The overarching goal is to make Mooney, a Kalshi cryptocurrency market-making bot, safer and profitable in paper trading. The bot…

<details><summary>210012c2 session excerpt</summary>

## 1. Request and Intent

### Enduring objective

The overarching goal is to make **Mooney**, a Kalshi cryptocurrency market-making bot, safer and profitable in paper trading. The bot previously declined from approximately `$10` to `$0.92` due to poor risk/reward, repeated exposure-limit attempts, ineffective exits, missing settlement accounting, and insufficient signal quality.

The original rationale that must remain preserved is:

> “Fix the risk/reward ratio — Don't buy YES at 80+ cents or NO at 80+ cents. The upside is too small relative to the downside. Add a max price cap (e.g., don't buy above 70 cents or below 30 cents on the respective side).”

> “Fix exit order fills — Exit orders are placed but don't fill. They need to cross the spread aggressively. Consider using market orders (cross the ask) for exits instead of limit orders.”

> “Track settlements — When a market settles, record whether we won or lost. Use this to adjust strategy.”

> “Reduce exposure limit rejects — Don't try to place orders on markets where we already have max exposure. Check before generating the order.”

> “Improve signal quality — The signal engine uses EMA/RSI/volatility but not the official settlement index. Wire in the CF Benchmarks feed if available.”

The intended end state is a tested strategy that:

- Enforces entry price bands and payoff/risk constraints.
- Uses aggressive adaptive exits that cross the spread.
- Avoids exposure-limit rejects before order generation.
- Tracks…

</details>
- a4194656: The overarching objective is to make Mooney, a Kalshi cryptocurrency market-making bot, profitable in paper trading. The user explicitly…

<details><summary>a4194656 session excerpt</summary>

## 1. Request and Intent

### Enduring objective

The overarching objective is to make **Mooney**, a Kalshi cryptocurrency market-making bot, profitable in paper trading. The user explicitly stated:

> “GOAL: Make the strategy PROFITABLE”

The bot had reportedly declined from approximately **$10 to ~$0.92**, motivating changes to stop capital bleed caused by:

- Buying YES contracts at 80–92¢, where the potential gain is small relative to the loss.
- Repeated order attempts after per-market exposure limits were reached.
- Slow or ineffective loss cutting.
- Exit signals producing orders that did not fill before settlement.
- Missing settlement, win/loss, and proceeds tracking.

The intended end state is a safer, empirically validated strategy that:

- Avoids expensive entries, targeting a maximum purchase price around 70¢ and avoiding previous 80–92¢ entries.
- Uses maker-only entry orders.
- Uses aggressive, spread-crossing exits.
- Checks exposure before generating orders.
- Tracks settlements, proceeds, wins, and losses.
- Applies bounded calibration based on settled outcomes.
- Preserves freshness checks, risk gates, cash accounting, and invariants.
- Demonstrates positive returns across multiple 15-minute paper-trading windows.
- Creates a separate commit beginning with:
  ```text
  PROFITABLE: <description of what made it profitable>
  ```
  only after consistent positive paper-trading evidence exists.

### Current sub-task

The immediate task is to verify and…

</details>
- a794c630: The overarching goal is to make Mooney, a Kalshi cryptocurrency market-making bot, profitable in paper trading. The original motivation was:

<details><summary>a794c630 session excerpt</summary>

## 1. Request and Intent

### Enduring objective

The overarching goal is to make **Mooney**, a Kalshi cryptocurrency market-making bot, profitable in paper trading. The original motivation was:

> “The bot currently LOSES money. It has gone from $10 to ~$0.92.”

The intended end state is:

- Positive **post-fee** returns across multiple 15-minute paper-trading windows.
- A tested, repeatable, profitable strategy baseline.
- A final commit whose message begins with:

```text
PROFITABLE: <description of what made it profitable>
```

Profitability must not be claimed and that commit must not be created until actual paper-trading evidence demonstrates consistent positive post-fee returns.

### Current sub-task

The work is currently blocked in a verification freeze. A large, accumulated strategy-change stack reportedly exists on disk but remains uncommitted and incompletely verified. The next action is to restore command execution or obtain pasted command output, then inspect and validate the accumulated changes before making any additional modifications.

No new strategy features should be added until verification is complete.

### Problems the accumulated changes target

The reported strategy stack addresses:

- Buying YES or NO contracts at unfavorable prices, especially 80–92 cents.
- Entry price caps and bands, approximately avoiding purchases above 70 cents or below 30 cents on the relevant side.
- Repeated orders after per-market exposure limits have been reached.
- Exit…

</details>

<!-- related -->
## Related
- [[Devin sessions 2026-09 pt128]]
- [[Devin sessions 2026-09 pt127]]
- [[Devin sessions 2026-09 pt124]]
- [[Mission control]]
- [[Meridian]]
