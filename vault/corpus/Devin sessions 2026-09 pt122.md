[[Meridian]] [[Mission control]]

# Devin sessions 2026-09 pt122

## 2026-09-12
- 8449c47c: The overarching objective is to make Mooney, a Kalshi cryptocurrency market-making bot, profitable in paper trading. The user explicitly…

<details><summary>8449c47c session excerpt</summary>

## 1. Request and Intent

### Enduring objective

The overarching objective is to make **Mooney**, a Kalshi cryptocurrency market-making bot, profitable in paper trading. The user explicitly stated:

> “GOAL: Make the strategy PROFITABLE”

The motivation is that the bot’s bankroll fell from approximately **$10 to ~$0.92**. The user identified these causes:

- YES contracts were purchased around **80–92¢**, producing small gains on wins but disproportionately large losses on misses.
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

only after consistent…

</details>
- 00ce50c3: The overarching goal is to make Mooney, a Kalshi cryptocurrency market-making bot, profitable in paper trading. The original motivation was…

<details><summary>00ce50c3 session excerpt</summary>

## 1. Request and Intent

### Enduring objective

The overarching goal is to make **Mooney**, a Kalshi cryptocurrency market-making bot, profitable in paper trading. The original motivation was explicitly:

> “The bot currently LOSES money. It has gone from $10 to ~$0.92.”

The desired end state is:

- Positive post-fee returns across multiple 15-minute paper-trading windows.
- A tested and repeatable profitable strategy baseline.
- A final commit whose message begins with:

```text
PROFITABLE: <description of what made it profitable>
```

That commit must not be created until actual paper-trading evidence demonstrates consistent profitability. No such evidence has been captured, and profitability has not been claimed.

### Current sub-task

The current work is in a **verification freeze** for a large accumulated stack of strategy changes. The changes are believed to be present on disk but remain incompletely verified and uncommitted.

The immediate objective is to:

1. Restore usable command execution or obtain command output from the operator.
2. Verify the complete accumulated diff.
3. Ensure protected files were not modified.
4. Run compilation, focused tests, the full test suite, and the smoke simulation.
5. Fix only concrete runtime failures.
6. Gather real paper-trading evidence before any profitability commit.

No additional strategy features should be added until this verification is complete.

### Strategy problems being addressed

The requested improvements…

</details>
- 12c21a10: The project is Mooney, a Kalshi cryptocurrency market-making bot located at:

<details><summary>12c21a10 session excerpt</summary>

## 1. Request and Intent

### Enduring objective

The project is **Mooney**, a Kalshi cryptocurrency market-making bot located at:

`C:\Users\thoma\Documents\Projects\mooney`

The overarching goal is to make the strategy profitable in paper trading. The bot previously declined from approximately `$10` to about `$0.92`, largely because it:

- Bought YES/NO contracts around 80–92¢, creating poor risk/reward.
- Continued generating orders after per-market exposure limits were reached.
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
- c3a0b3b7: The overarching objective is to make Mooney, a Kalshi cryptocurrency market-making bot, profitable in paper trading. The user explicitly…

<details><summary>c3a0b3b7 session excerpt</summary>

## 1. Request and Intent

### Enduring objective

The overarching objective is to make **Mooney**, a Kalshi cryptocurrency market-making bot, profitable in paper trading. The user explicitly stated:

> “GOAL: Make the strategy PROFITABLE”

The bot had declined from approximately **$10 to ~$0.92**. The user identified the primary causes:

- YES contracts were bought around **80–92¢**, creating small gains on wins but very large losses on misses.
- **109 of 141 rejected orders** were attributed to per-market exposure limits.
- Cash declined from approximately **$3.74 to $0.92**.
- Exit signals fired, but positions frequently failed to close and instead settled at a loss.
- Settlement outcomes were not tracked, preventing calibration and learning.

The intended end state is a safer, risk-controlled strategy that:

- Avoids expensive entries, with a target maximum purchase price around **70¢** and a corresponding minimum price around **30¢** for the opposite side.
- Keeps entries maker-only.
- Uses aggressive, spread-crossing exits.
- Checks exposure before generating orders.
- Tracks settlement outcomes.
- Applies bounded calibration based on settled results.
- Preserves freshness checks, risk gates, cash accounting, invariants, and safety behavior.
- Demonstrates positive returns over multiple 15-minute paper-trading windows.
- Creates a separate commit beginning with:

```text
PROFITABLE: <description of what made it profitable>
```

only after consistent positive…

</details>
- d09cab2e: The overarching objective is to make Mooney, a Kalshi cryptocurrency market-making bot, profitable in paper trading. The original…

<details><summary>d09cab2e session excerpt</summary>

## 1. Request and Intent

### Enduring objective

The overarching objective is to make **Mooney**, a Kalshi cryptocurrency market-making bot, profitable in paper trading. The original motivation was:

> “The bot currently LOSES money. It has gone from $10 to ~$0.92.”

The intended end state is:

- Positive post-fee returns across multiple 15-minute paper-trading windows.
- A tested, repeatable profitable strategy baseline.
- A final commit whose message begins with:

```text
PROFITABLE: <description of what made it profitable>
```

That commit must not be created until actual paper-trading evidence demonstrates consistent profitability. No such evidence has been captured, and profitability has not been claimed.

### Current sub-task

The work is in a **verification freeze** for a large accumulated stack of strategy changes. Those changes are believed to be present on disk, but remain incompletely verified and uncommitted.

The immediate objective is to:

1. Restore usable command execution or obtain command output from the operator.
2. Verify the complete accumulated diff.
3. Ensure protected files were not modified.
4. Run compilation, focused tests, the full test suite, and the smoke simulation.
5. Fix only concrete runtime failures.
6. Gather real paper-trading evidence before any profitability commit.

No additional strategy features should be added until this verification is complete.

### Strategy issues being addressed

The requested work targets:

- Avoiding YES or…

</details>
- 213a242f: The overall project goal is to make Mooney, a Kalshi crypto market-making bot, profitable in paper trading. The original motivation was…

<details><summary>213a242f session excerpt</summary>

## 1. Request and Intent

### Enduring objective

The overall project goal is to make Mooney, a Kalshi crypto market-making bot, profitable in paper trading. The original motivation was that the bot had declined from roughly `$10` to `$0.92` because it:

- Bought YES/NO contracts at very high prices (`80–92¢`), producing poor risk/reward.
- Repeatedly generated orders after reaching per-market exposure limits (`109 of 141 rejects`).
- Allowed cash to bleed without cutting losses quickly enough.
- Generated exits that did not fill, leaving positions to settle at a total loss.
- Did not track settlements sufficiently to learn from outcomes.

The desired end-state is positive returns across multiple 15-minute paper-trading windows, with a `PROFITABLE: ...` commit only when simulations justify it.

### Strategy changes accumulated

The stacked work includes:

- Minimum time-to-settlement entry gate, including exact-boundary behavior.
- Symmetric entry pricing controls for YES and NO.
- Adaptive exit escalation with cross-depth limits.
- Exposure pre-filtering to prevent repeated per-market rejects.
- Settlement outcome tracking and capped calibration bias.
- Higher edge floor and base spread to account for round-trip fees.
- Capped-proportional inventory skew.
- Proportional adverse-flow spread widening.
- Per-side `last_reason` diagnostics.
- Pair-completion probability-cap relaxation.
- Pair-completion entry-price-cap relaxation.
- Most recently, a round-trip edge safety gate…

</details>
- 10807be4: The project is Mooney, a Kalshi cryptocurrency market-making bot at:

<details><summary>10807be4 session excerpt</summary>

## 1. Request and Intent

### Enduring objective

The project is **Mooney**, a Kalshi cryptocurrency market-making bot at:

`C:\Users\thoma\Documents\Projects\mooney`

The overarching goal is to make the strategy profitable in paper trading. The bot had declined from approximately `$10` to `$0.92`, primarily because it:

- Bought YES/NO contracts around 80–92¢, creating poor risk/reward.
- Continued generating orders after market exposure limits were reached.
- Failed to cut losses effectively.
- Submitted exits that did not fill.
- Did not track settlements or use results for calibration.
- Did not incorporate the official settlement index into signal quality.

The original motivation that must remain preserved is:

> “Fix the risk/reward ratio — Don't buy YES at 80+ cents or NO at 80+ cents. The upside is too small relative to the downside. Add a max price cap (e.g., don't buy above 70 cents or below 30 cents on the respective side).”

> “Fix exit order fills — Exit orders are placed but don't fill. They need to cross the spread aggressively. Consider using market orders (cross the ask) for exits instead of limit orders.”

> “Track settlements — When a market settles, record whether we won or lost. Use this to adjust strategy.”

> “Reduce exposure limit rejects — Don't try to place orders on markets where we already have max exposure. Check before generating the order.”

> “Improve signal quality — The signal engine uses EMA/RSI/volatility but not the official settlement…

</details>
- fdf2225e: The project is Mooney, a Kalshi crypto market-making bot located at:

<details><summary>fdf2225e session excerpt</summary>

## 1. Request and Intent

### Enduring objective

The project is **Mooney**, a Kalshi crypto market-making bot located at:

`C:\Users\thoma\Documents\Projects\mooney`

The overarching goal is to make the strategy profitable in paper trading. The motivation is the bot’s severe losses and poor execution:

- It was “buying YES at 80-92 cents.”
- “109 of 141 rejects are ‘Per-market exposure limit exceeded’.”
- Cash declined from `$3.74` to approximately `$0.92`, after previously starting near `$10`.
- Exit signals fired but positions did not fill, allowing them to settle as losses.
- Settlements were not tracked, preventing strategy calibration and learning.

The intended end state is:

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
8. Evaluate fills, equity,…

</details>

<!-- related -->
## Related
- [[Devin sessions 2026-09 pt124]]
- [[Devin sessions 2026-09 pt121]]
- [[Devin sessions 2026-09 pt127]]
- [[Mission control]]
- [[Meridian]]
