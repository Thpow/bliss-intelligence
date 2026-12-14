[[Meridian]] [[Mission control]]

# Devin sessions 2026-09 pt109

## 2026-09-11
- e24c0db9: The project is Mooney, a Kalshi crypto market-making bot located at:

<details><summary>e24c0db9 session excerpt</summary>

## 1. Request and Intent

### Enduring objective

The project is **Mooney**, a Kalshi crypto market-making bot located at:

`C:\Users\thoma\Documents\Projects\mooney`

The overarching objective is to make the strategy profitable in paper trading. The motivation is that the bot has lost substantial capital:

- It declined from approximately `$10` to approximately `$0.92`.
- The user explicitly identified the central failure as **“Buying YES at 80-92 cents”**, where several small wins can be erased by one loss.
- **“109 of 141 rejects”** were attributed to **“Per-market exposure limit exceeded.”**
- Cash declined from `$3.74` to `$0.92`.
- Exit signals fired but often failed to fill, leaving positions to settle as losses.
- Settlements were not tracked, preventing calibration and learning.

The intended end-state is:

- Positive and consistent returns over multiple 15-minute paper-trading windows.
- Runtime verification of compilation, tests, fills, exits, settlements, accounting, rejection distribution, drawdown, and unresolved positions.
- A commit whose message begins with:

  `PROFITABLE: <description of what made it profitable>`

No runtime simulation has yet demonstrated consistent profitability, and no verified `PROFITABLE:` commit exists.

### Current sub-task

The active work is verification and release gating, not additional strategy development:

1. Compile the repository.
2. Run focused tests.
3. Run the complete test suite.
4. Inspect Git status and diff.
5.…

</details>
- 42cb99d1: The overarching objective is to make Mooney, a Kalshi cryptocurrency market-making bot, profitable in paper trading. The original…

<details><summary>42cb99d1 session excerpt</summary>

## 1. Request and Intent

### Enduring objective

The overarching objective is to make **Mooney**, a Kalshi cryptocurrency market-making bot, profitable in paper trading. The original motivation is that the bot lost most of its bankroll, falling from approximately **$10 to about $0.92**.

The user identified these causes:

- The bot bought YES/NO contracts around **80–92¢**, creating poor risk/reward.
- **109 of 141 rejected orders** were caused by per-market exposure limits.
- Cash declined from **$3.74 to $0.92**.
- Exit signals were generated but exits did not fill before positions settled at losses.
- Settlements were not tracked, preventing learning and calibration.

The intended end state is a safer, empirically validated strategy that:

- Avoids expensive entries, approximately above **70¢**.
- Preserves maker-only entry behavior.
- Uses aggressive spread-crossing exits.
- Performs exposure prechecks to avoid preventable rejects.
- Tracks settlements and applies bounded calibration.
- Preserves safety gates, freshness checks, cash accounting, and invariants.
- Produces positive returns across multiple 15-minute paper-trading windows.
- Creates a separate commit beginning with:
  `PROFITABLE: <description of what made it profitable>`
  only after consistent positive paper-trading results.

### Current sub-task

The active work is runtime verification and consolidation of an already implemented ten-feature profitability stack. No further strategy design should be added…

</details>
- 7739739d: The enduring objective is to make Mooney, a Kalshi cryptocurrency market-making bot, profitable in paper trading. The original motivation…

<details><summary>7739739d session excerpt</summary>

## 1. Request and Intent

The enduring objective is to make **Mooney**, a Kalshi cryptocurrency market-making bot, profitable in paper trading. The original motivation was explicitly:

> “The bot currently LOSES money. It has gone from $10 to ~$0.92.”

The intended end state is:

- Positive returns across multiple 15-minute paper-trading windows.
- A tested and committed profitable strategy baseline.
- A commit named `PROFITABLE: <description of what made it profitable>` only after genuine, repeatable paper-trading profitability is demonstrated.

The user identified the principal causes of losses:

- YES/NO contracts were purchased around 80–92¢, producing poor risk/reward.
- 109 of 141 rejects were caused by per-market exposure limits.
- Cash fell from approximately $3.74 to $0.92.
- Exit signals fired, but exit orders failed to fill, leaving positions to settle as losses.
- Settlements were not tracked, preventing calibration and learning.

The current sub-task is runtime verification of a substantial accumulated strategy-change stack. Static review found the changes present and apparently coherent, but compilation, tests, simulation, exact Git diff review, and committing have not been successfully completed because command execution repeatedly failed at the permission/connection layer.

No profitability claim has been established. No `PROFITABLE:` commit exists or has been confirmed.

## 2. Key Concepts and Values

### Repository and environment

- Repository:…

</details>
- e3821c83: The project is Mooney, a Kalshi crypto market-making bot at:

<details><summary>e3821c83 session excerpt</summary>

## 1. Request and Intent

### Enduring objective

The project is **Mooney**, a Kalshi crypto market-making bot at:

`C:\Users\thoma\Documents\Projects\mooney`

The overarching goal is to make the strategy profitable in paper trading. The bot had declined from approximately `$10` to about `$0.92`, primarily because it made poor risk/reward trades, accumulated exposure-limit rejects, failed to fill exits, and did not account for settlements.

The original motivation to preserve is:

> “Fix the risk/reward ratio — Don't buy YES at 80+ cents or NO at 80+ cents. The upside is too small relative to the downside. Add a max price cap (e.g., don't buy above 70 cents or below 30 cents on the respective side).”

> “Fix exit order fills — Exit orders are placed but don't fill. They need to cross the spread aggressively. Consider using market orders (cross the ask) for exits instead of limit orders.”

> “Track settlements — When a market settles, record whether we won or lost. Use this to adjust strategy.”

> “Reduce exposure limit rejects — Don't try to place orders on markets where we already have max exposure. Check before generating the order.”

> “Improve signal quality — The signal engine uses EMA/RSI/volatility but not the official settlement index. Wire in the CF Benchmarks feed if available.”

The intended end state is a safer, test-backed strategy that:

- Enforces entry price bands and payoff/risk constraints.
- Aggressively fills exits through adaptive spread crossing.
-…

</details>
- 0045f49e: The overall project is Mooney, a Kalshi crypto market-making bot. The original motivation was the user’s explicit statement:

<details><summary>0045f49e session excerpt</summary>

## 1. Request and Intent

### Enduring project objective

The overall project is **Mooney**, a Kalshi crypto market-making bot. The original motivation was the user’s explicit statement:

> “The bot currently LOSES money. It has gone from $10 to ~$0.92. Your job is to make code-level changes to the strategy that make it profitable in paper trading.”

The intended end state is a safer, more profitable paper-trading strategy that:

- Improves entry risk/reward.
- Reduces order rejections caused by per-market exposure limits.
- Reduces cash bleed through better loss management.
- Produces exits that fill rather than allowing positions to ride to settlement.
- Tracks settlements so the strategy can learn from outcomes.
- Uses higher-quality signals, optionally including CF Benchmarks data.
- Demonstrates consistent positive returns across multiple paper-simulation windows before being considered successful.

### Current sub-task

The work later shifted from implementation to **quality verification and audit**. The active assignment was to:

- Audit the accumulated strategy changes.
- Inspect source files and tests.
- Identify regressions, incorrect assumptions, or design risks.
- Avoid modifying files during verification.
- Run compile checks, targeted tests, the full test suite, simulation smoke tests, and repository-state checks if tooling allowed.
- Report whether the changes were safe.

The current quality conclusion is **at-risk**, not runtime-green. Static review was…

</details>
- 643c1018: The overarching objective is to make Mooney, a Kalshi cryptocurrency market-making bot, profitable in paper trading. The original…

<details><summary>643c1018 session excerpt</summary>

## 1. Request and Intent

### Enduring objective

The overarching objective is to make **Mooney**, a Kalshi cryptocurrency market-making bot, profitable in paper trading. The original motivation is that the bot lost most of its bankroll, declining from approximately **$10 to about $0.92**.

The user explicitly identified these causes:

- “Buying YES at 80-92 cents” gives poor risk/reward: small gains when correct but large losses when wrong.
- **109 of 141 rejected orders** were caused by per-market exposure limits.
- Cash fell from **$3.74 to $0.92**.
- Exit signals were generated but positions often failed to close before settlement.
- Settlements were not tracked, preventing calibration and learning.

The intended end state is a safer strategy that:

- Avoids expensive entries, approximately above **70¢**.
- Preserves maker-only entry behavior.
- Uses aggressive spread-crossing exits.
- Performs exposure prechecks before generating orders.
- Tracks settlements and applies bounded calibration.
- Preserves freshness checks, safety gates, cash accounting, and invariants.
- Demonstrates positive returns across multiple 15-minute paper-trading windows.
- Creates a separate commit beginning with:
  `PROFITABLE: <description of what made it profitable>`
  only after consistent positive paper-trading results.

### Current sub-task

The active task is runtime verification and consolidation of an already implemented profitability stack. No additional strategy design should be added…

</details>
- 24a92ebb: The project is Mooney, a Kalshi crypto market-making bot located at:

<details><summary>24a92ebb session excerpt</summary>

## 1. Request and Intent

### Enduring objective

The project is **Mooney**, a Kalshi crypto market-making bot located at:

`C:\Users\thoma\Documents\Projects\mooney`

The overarching goal is to make the strategy profitable in paper trading. The bot had declined from approximately `$10` to about `$0.92` because it made poor risk/reward trades, accumulated exposure-limit rejects, failed to fill exits, and did not account for settlements.

The original motivation was:

> “Fix the risk/reward ratio — Don't buy YES at 80+ cents or NO at 80+ cents. The upside is too small relative to the downside. Add a max price cap (e.g., don't buy above 70 cents or below 30 cents on the respective side).”

> “Fix exit order fills — Exit orders are placed but don't fill. They need to cross the spread aggressively. Consider using market orders (cross the ask) for exits instead of limit orders.”

> “Track settlements — When a market settles, record whether we won or lost. Use this to adjust strategy.”

> “Reduce exposure limit rejects — Don't try to place orders on markets where we already have max exposure. Check before generating the order.”

> “Improve signal quality — The signal engine uses EMA/RSI/volatility but not the official settlement index. Wire in the CF Benchmarks feed if available.”

The intended end state is a safer, test-backed strategy that:

- Enforces entry price bands and payoff/risk constraints.
- Aggressively fills exits through adaptive spread crossing.
- Avoids repeated…

</details>
- de8d7637: The overarching objective is to make Mooney, a Kalshi cryptocurrency market-making bot, profitable in paper trading. The original…

<details><summary>de8d7637 session excerpt</summary>

## 1. Request and Intent

### Enduring objective

The overarching objective is to make **Mooney**, a Kalshi cryptocurrency market-making bot, profitable in paper trading. The original motivation was:

> “The bot currently LOSES money. It has gone from $10 to ~$0.92.”

The intended end state is:

- Positive post-fee returns across multiple 15-minute paper-trading windows.
- A tested and committed profitable strategy baseline.
- A commit named:

> `PROFITABLE: <description of what made it profitable>`

This commit must only be created after genuine, repeatable paper-trading profitability has been demonstrated.

### User-identified loss mechanisms

The user identified these principal issues:

1. The bot bought YES/NO contracts around 80–92¢, creating poor risk/reward.
2. 109 of 141 rejects were caused by per-market exposure limits.
3. Cash declined from approximately $3.74 to $0.92.
4. Exit signals fired, but exit orders failed to fill, leaving positions to settle as losses.
5. Settlements were not tracked, preventing calibration and learning.

### Current sub-task

The current active task is **runtime verification of a substantial accumulated strategy-change stack**. Static review found the changes present and apparently coherent, but compilation, tests, simulation, exact Git diff review, and committing have not been completed because command execution repeatedly failed at the permission/connection layer.

No profitability claim has been established. No `PROFITABLE:` commit…

</details>

<!-- related -->
## Related
- [[Devin sessions 2026-09 pt115]]
- [[Devin sessions 2026-09 pt121]]
- [[Devin sessions 2026-09 pt107]]
- [[Mission control]]
- [[Meridian]]
