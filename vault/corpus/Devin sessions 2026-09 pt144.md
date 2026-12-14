[[Meridian]] [[Mission control]]

# Devin sessions 2026-09 pt144

## 2026-09-12
- 2aede38a: The project is Mooney, a Kalshi cryptocurrency market-making bot located at:

<details><summary>2aede38a session excerpt</summary>

## 1. Request and Intent

### Enduring objective

The project is **Mooney**, a Kalshi cryptocurrency market-making bot located at:

`C:\Users\thoma\Documents\Projects\mooney`

The overarching objective is to make the strategy profitable in paper trading. The original motivation is that the bot has performed poorly:

- It has declined from approximately `$10` to about `$0.92`.
- It bought YES contracts at roughly 80–92 cents, creating poor risk/reward.
- “109 of 141 rejects are ‘Per-market exposure limit exceeded’.”
- “44 exit signals fired but positions still went to settlement losing 100%.”
- “No settlements tracked.”

The desired end state is a strategy that demonstrates repeatable positive performance across multiple 15-minute paper-trading windows, with runtime evidence for:

- Fills
- Settlements
- Wins and losses
- Equity
- Profit factor
- Reject counts
- Drawdown
- Unresolved positions

A commit beginning with `PROFITABLE:` must not be created unless actual paper-trading or seeded-simulation results demonstrate consistent profitability.

### Current sub-task

The strategy changes have already been made on disk and remain uncommitted. The current focus is verification, diff review, and potentially creating a normal verification commit—not adding further strategy features.

The intended sequence is:

1. Compile the project and tests.
2. Run focused tests.
3. Run the full test suite.
4. Inspect Git status and the complete diff.
5. Confirm `.env`, `private-key.pem`, and…

</details>
- 3fa64db4: The overarching objective is to make Mooney, a Kalshi cryptocurrency market-making bot, profitable in paper trading.

<details><summary>3fa64db4 session excerpt</summary>

## 1. Request and Intent

### Enduring objective

The overarching objective is to make **Mooney**, a Kalshi cryptocurrency market-making bot, profitable in paper trading.

The user explicitly stated:

> “GOAL: Make the strategy PROFITABLE”

The bot had reportedly fallen from approximately **$10 to ~$0.92**. The motivation is to correct strategy and accounting failures that caused capital bleed:

- YES contracts were bought at approximately 80–92¢, creating poor risk/reward.
- 109 of 141 rejected orders were attributed to per-market exposure limits.
- Cash declined from $3.74 to $0.92.
- Exit signals fired but did not fill, leaving positions to settle at losses.
- Settlements were not tracked, preventing learning from outcomes.

The intended end state is a safer, empirically validated paper-trading strategy that:

- Avoids expensive entries, generally keeping entry prices in the 30–70¢ range.
- Uses maker-only routing for entries.
- Uses aggressive spread-crossing behavior for exits.
- Prevents exposure-limit rejects before generating orders.
- Tracks settlements, proceeds, wins, losses, and realized profit.
- Uses settled outcomes for bounded calibration.
- Preserves freshness checks, risk gates, cash accounting, and invariants.
- Demonstrates positive returns across multiple complete 15-minute paper-trading windows.
- Creates a separate commit beginning with:
  `PROFITABLE: <description of what made it profitable>`
  only after consistent positive paper-trading evidence…

</details>
- 22afb976: The overarching objective is to make Mooney, a Kalshi cryptocurrency market-making bot, safer and profitable in paper trading. The bot had…

<details><summary>22afb976 session excerpt</summary>

## 1. Request and Intent

### Enduring objective

The overarching objective is to make **Mooney**, a Kalshi cryptocurrency market-making bot, safer and profitable in paper trading. The bot had declined from roughly `$10` to approximately `$0.92`. The original motivation is:

> “Fix the risk/reward ratio — Don't buy YES at 80+ cents or NO at 80+ cents. The upside is too small relative to the downside. Add a max price cap (e.g., don't buy above 70 cents or below 30 cents on the respective side).”

> “Fix exit order fills — Exit orders are placed but don't fill. They need to cross the spread aggressively. Consider using market orders (cross the ask) for exits instead of limit orders.”

> “Track settlements — When a market settles, record whether we won or lost. Use this to adjust strategy.”

> “Reduce exposure limit rejects — Don't try to place orders on markets where we already have max exposure. Check before generating the order.”

> “Improve signal quality — The signal engine uses EMA/RSI/volatility but not the official settlement index. Wire in the CF Benchmarks feed if available.”

The intended end state is a tested strategy that:

- Enforces entry price caps and minimum payoff/risk constraints.
- Uses aggressive adaptive exits that cross the spread.
- Avoids generating orders when market exposure is full.
- Tracks settlements and applies bounded calibration.
- Correctly handles fees, cash, reserves, stale data, inventory, maker-only execution, paper/live differences, and…

</details>
- 246bb6c4: The overarching goal is to make Mooney, a Kalshi cryptocurrency market-making bot, profitable in paper trading. The motivation is the bot’s…

<details><summary>246bb6c4 session excerpt</summary>

## 1. Request and Intent

### Enduring objective

The overarching goal is to make **Mooney**, a Kalshi cryptocurrency market-making bot, profitable in paper trading. The motivation is the bot’s severe capital loss:

> “The bot currently LOSES money. It has gone from $10 to ~$0.92.”

The desired end state is:

- Positive realized returns after fees.
- Consistently positive results over multiple 15-minute paper-trading windows.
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
- 571e231e: The project is Mooney, a Kalshi crypto market-making bot. The original motivation was:

<details><summary>571e231e session excerpt</summary>

## 1. Request and Intent

### Enduring project objective

The project is **Mooney**, a Kalshi crypto market-making bot. The original motivation was:

> “The bot currently LOSES money. It has gone from $10 to ~$0.92. Your job is to make code-level changes to the strategy that make it profitable in paper trading.”

The intended end state is a safer and more profitable paper-trading strategy that:

- Improves entry risk/reward.
- Avoids per-market exposure-limit rejections.
- Reduces cash bleed through better loss management.
- Produces exits that fill rather than allowing positions to ride to settlement.
- Tracks settlements so the strategy can learn from outcomes.
- Uses higher-quality signals, optionally including CF Benchmarks data.
- Demonstrates consistent positive returns across multiple paper-simulation windows before being considered successful.

### Current sub-task

The work progressed from implementation to **quality verification and audit**. The active objective is to:

- Audit the accumulated strategy changes.
- Inspect source files and tests.
- Identify regressions, incorrect assumptions, or design risks.
- Avoid modifying files during verification unless explicitly requested.
- Run compilation, targeted tests, the full suite, simulation smoke tests, and repository-state checks when tooling permits.
- Report whether the changes are safe.

The current conclusion is **at-risk**, not runtime-green. Static inspection is broadly clean, but Python and Git execution…

</details>
- 4a3c938f: The enduring objective is to make Mooney, a Kalshi cryptocurrency market-making bot, profitable in paper trading.

<details><summary>4a3c938f session excerpt</summary>

## 1. Request and Intent

The enduring objective is to make **Mooney**, a Kalshi cryptocurrency market-making bot, profitable in paper trading.

The original motivation was that the bot had lost substantial capital, declining from approximately **$10 to ~$0.92**, largely because it:

- Bought YES contracts around **80–92¢**, leaving poor risk/reward.
- Produced **109 of 141 rejected orders** due to per-market exposure limits.
- Let cash decline from **$3.74 to $0.92**.
- Generated exits that did not fill, allowing positions to settle at losses.
- Did not track settlements or learn from outcomes.

The intended end state is a safer, empirically validated paper-trading strategy that:

- Avoids expensive entries, generally limiting entries to approximately **30–70¢**.
- Uses maker-only routing for entries.
- Uses aggressive spread-crossing behavior for exits.
- Prevents exposure-limit rejects before generating orders.
- Tracks settlements, proceeds, wins, losses, and realized profit.
- Uses settled outcomes for bounded strategy calibration.
- Preserves freshness checks, risk gates, cash accounting, and invariants.
- Demonstrates positive returns across multiple complete 15-minute paper-trading windows.
- Creates a separate commit beginning with:
  `PROFITABLE: <description of what made it profitable>`
  only after consistent positive paper-trading evidence exists.

No profitability claim has been established, and no verified `PROFITABLE:` commit exists.

The current sub-task is…

</details>
- 7d2b2df9: The enduring objective is to make the Mooney Kalshi crypto market-making bot profitable in paper trading. The motivation is substantial…

<details><summary>7d2b2df9 session excerpt</summary>

## 1. Request and Intent

The enduring objective is to make the Mooney Kalshi crypto market-making bot profitable in paper trading. The motivation is substantial simulated-capital loss: the bot reportedly declined from approximately `$10` to about `$0.92`. The user identified these concrete causes:

- “Buying YES at 80-92 cents” creates poor risk/reward: small gains are outweighed by large losses.
- `109 of 141` rejected orders were attributed to “Per-market exposure limit exceeded.”
- Cash fell from `$3.74` to `$0.92`.
- `44` exit signals fired without filling, leaving positions to settle as losses.
- Settlements were not tracked, preventing realized-performance feedback and learning.

The intended end state is to:

- Avoid expensive directional YES/NO contracts.
- Improve risk/reward and signal quality.
- Reduce per-market exposure-limit rejects.
- Make exits cross the spread aggressively enough to fill.
- Track settlements and realized wins/losses.
- Use official settlement-index data, including the CF Benchmarks feed if available.
- Safely complete profitable complementary YES/NO pairs.
- Verify positive performance across multiple 15-minute paper-trading windows.
- Only then create a milestone commit whose message begins with `PROFITABLE:`.

The original requirements include:

> “Fix the risk/reward ratio — Don't buy YES at 80+ cents or NO at 80+ cents.”

> “Fix exit order fills — Exit orders are placed but don't fill. They need to cross the spread aggressively.”

>…

</details>
- ba333582: The overarching objective is to make Mooney, a Kalshi cryptocurrency market-making bot, safer and profitable in paper trading. The bot…

<details><summary>ba333582 session excerpt</summary>

## 1. Request and Intent

### Enduring objective

The overarching objective is to make **Mooney**, a Kalshi cryptocurrency market-making bot, safer and profitable in paper trading. The bot reportedly declined from approximately `$10` to about `$0.92`, motivating changes to its risk controls, execution behavior, settlement accounting, signal quality, and optimization criteria.

The original motivation was explicitly stated as:

> “Fix the risk/reward ratio — Don't buy YES at 80+ cents or NO at 80+ cents. The upside is too small relative to the downside. Add a max price cap (e.g., don't buy above 70 cents or below 30 cents on the respective side).”

and:

> “Fix exit order fills — Exit orders are placed but don't fill. They need to cross the spread aggressively. Consider using market orders (cross the ask) for exits instead of limit orders.”

Additional original goals were:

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
- [[Devin sessions 2026-09 pt121]]
- [[Devin sessions 2026-09 pt132]]
- [[Devin sessions 2026-09 pt146]]
- [[Mission control]]
- [[Meridian]]
