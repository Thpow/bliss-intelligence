[[Meridian]] [[Mission control]]

# Devin sessions 2026-09 pt114

## 2026-09-12
- d0306461: The overarching objective is to make Mooney, a Kalshi cryptocurrency market-making bot, profitable in paper trading. The original…

<details><summary>d0306461 session excerpt</summary>

## 1. Request and Intent

### Enduring objective

The overarching objective is to make **Mooney**, a Kalshi cryptocurrency market-making bot, profitable in paper trading. The original motivation was explicitly:

> “The bot currently LOSES money. It has gone from $10 to ~$0.92.”

The intended end state is:

- Positive post-fee returns across multiple 15-minute paper-trading windows.
- A tested and repeatable profitable strategy baseline.
- A final commit named:

```text
PROFITABLE: <description of what made it profitable>
```

That commit must not be created until profitability is demonstrated with actual paper-trading evidence. No verified profitability has been established.

### Current sub-task

The current work is a verification freeze for a large, accumulated strategy-change stack. Static review indicates that the changes address the reported loss mechanisms, but runtime compilation, tests, simulations, complete Git diff review, protected-file verification, and committing remain incomplete because command execution repeatedly fails at the permission/connection layer.

The latest reliable state is:

- The profitability stack is still uncommitted on disk.
- Git HEAD is believed to remain `9d19aec9971aa7dec2bd2153222d74b783ffceef`.
- Static verification has been completed and cross-validated by multiple agents.
- Runtime verification has not been reliably captured.
- No profitability claim or `PROFITABLE:` commit has been made.

## 2. Key Concepts and Values

### Repository…

</details>
- 5d6f71cd: The project is Mooney, a Kalshi crypto market-making bot at:

<details><summary>5d6f71cd session excerpt</summary>

## 1. Request and Intent

### Enduring objective

The project is **Mooney**, a Kalshi crypto market-making bot at:

`C:\Users\thoma\Documents\Projects\mooney`

The overarching objective is to make the strategy profitable in paper trading. The motivation is severe capital loss and poor execution behavior:

- “Buying YES at 80-92 cents”
- “109 of 141 rejects are ‘Per-market exposure limit exceeded’”
- Cash declined from `$3.74` to `$0.92` after previously starting near `$10`
- Exit signals fired without fills, leaving positions to settle as losses
- Settlements were not tracked, preventing calibration and learning

The intended end-state is:

- Positive returns across multiple 15-minute paper-trading windows.
- Verified fills, equity, profit factor, settlements, rejection reasons, drawdown, and unresolved positions.
- A verified commit whose message begins with:

  `PROFITABLE: <description of what made it profitable>`

No direct runtime evidence of profitability has been obtained. No verified `PROFITABLE:` commit exists.

### Current sub-task

The accumulated profitability-fix stack is frozen and must be release-gated before any additional strategy work:

1. Compile the repository.
2. Run focused execution and runner tests.
3. Run the full test suite.
4. Inspect Git status and diff.
5. Verify protected files were not changed.
6. Commit only after successful verification.
7. Run the four-window paper simulation.
8. Evaluate fills, equity, profit factor, settlements, rejection…

</details>
- ce9af2e1: The project is Mooney, a Kalshi cryptocurrency market-making bot located at:

<details><summary>ce9af2e1 session excerpt</summary>

## 1. Request and Intent

### Enduring objective

The project is **Mooney**, a Kalshi cryptocurrency market-making bot located at:

`C:\Users\thoma\Documents\Projects\mooney`

The overarching objective is to make the strategy profitable in paper trading. The bot previously declined from approximately `$10` to about `$0.92`, driven by poor risk/reward, repeated exposure-limit rejects, unfilled exits, and lack of settlement tracking.

The original rationale was explicitly stated as:

> “Fix the risk/reward ratio — Don't buy YES at 80+ cents or NO at 80+ cents. The upside is too small relative to the downside. Add a max price cap (e.g., don't buy above 70 cents or below 30 cents on the respective side).”

> “Fix exit order fills — Exit orders are placed but don't fill. They need to cross the spread aggressively. Consider using market orders (cross the ask) for exits instead of limit orders.”

> “Track settlements — When a market settles, record whether we won or lost. Use this to adjust strategy.”

> “Reduce exposure limit rejects — Don't try to place orders on markets where we already have max exposure. Check before generating the order.”

> “Improve signal quality — The signal engine uses EMA/RSI/volatility but not the official settlement index. Wire in the CF Benchmarks feed if available.”

The intended end state is a safer, test-backed strategy that:

- Enforces entry price bands and payoff/risk constraints.
- Uses aggressive adaptive exits that cross the spread.
- Avoids…

</details>
- 3baca5c9: The overarching objective is to make Mooney, a Kalshi cryptocurrency market-making bot, profitable in paper trading. The motivation is that…

<details><summary>3baca5c9 session excerpt</summary>

## 1. Request and Intent

### Enduring objective

The overarching objective is to make **Mooney**, a Kalshi cryptocurrency market-making bot, profitable in paper trading. The motivation is that the bankroll declined from roughly **$10 to $0.92**.

The user’s original diagnosis was:

- “Buying YES at 80-92 cents” created poor risk/reward: modest gains when correct but large losses when wrong.
- **109 of 141 rejected orders** were caused by per-market exposure limits.
- Cash fell from **$3.74 to $0.92**.
- Exit signals fired, but positions frequently failed to close before settlement.
- Settlement outcomes were not tracked, preventing calibration and learning.

The intended end state is a safer strategy that:

- Avoids expensive entries, approximately above **70¢**.
- Preserves maker-only entry behavior.
- Uses aggressive spread-crossing exits.
- Checks exposure before generating orders.
- Tracks settlement outcomes and applies bounded calibration.
- Preserves freshness checks, safety gates, cash accounting, and invariants.
- Demonstrates positive returns across multiple 15-minute paper-trading windows.
- Creates a separate commit whose message begins:
  `PROFITABLE: <description of what made it profitable>`
  only after consistent positive paper-trading results.

### Current sub-task

The work is in a runtime-verification and consolidation phase for an already implemented profitability stack. No additional strategy features should be added until authoritative runtime evidence…

</details>
- ac345a69: The overall objective is to make the Mooney Kalshi crypto market-making bot profitable in paper trading. The motivation is substantial…

<details><summary>ac345a69 session excerpt</summary>

## 1. Request and Intent

### Enduring objective

The overall objective is to make the Mooney Kalshi crypto market-making bot profitable in paper trading. The motivation is substantial capital loss: the bot declined from approximately `$10` to about `$0.92`.

The user explicitly identified these causes:

- “Buying YES at 80-92 cents” creates poor risk/reward: modest gains when correct but very large losses when wrong.
- `109 of 141` rejected orders were caused by “Per-market exposure limit exceeded.”
- Cash declined from `$3.74` to `$0.92`.
- Exit signals fired, but exit orders did not fill, leaving positions to settle at a 100% loss.
- Settlements were not tracked, preventing the strategy from learning from outcomes.

The intended end state is to:

- Avoid expensive directional bets.
- Reduce exposure-limit rejects.
- Make exit orders aggressively cross the spread.
- Track settlements and calibration.
- Safely complete profitable YES/NO pairs.
- Verify positive performance across multiple 15-minute paper-trading windows.
- Only then create a milestone commit whose message begins with `PROFITABLE:`.

The original requirements included:

> “Fix the risk/reward ratio — Don't buy YES at 80+ cents or NO at 80+ cents.”

> “Fix exit order fills — Exit orders are placed but don't fill. They need to cross the spread aggressively.”

> “Track settlements — When a market settles, record whether we won or lost.”

> “Reduce exposure limit rejects — Don't try to place orders on markets…

</details>
- 533c96e0: The overarching objective is to make Mooney, a Kalshi cryptocurrency market-making bot, profitable in paper trading. The original…

<details><summary>533c96e0 session excerpt</summary>

## 1. Request and Intent

### Enduring objective

The overarching objective is to make **Mooney**, a Kalshi cryptocurrency market-making bot, profitable in paper trading. The original motivation was:

> “The bot currently LOSES money. It has gone from $10 to ~$0.92.”

The intended end state is:

- Positive post-fee returns over multiple 15-minute paper-trading windows.
- A tested and repeatable profitable strategy baseline.
- A final commit named:

```text
PROFITABLE: <description of what made it profitable>
```

That commit must not be created until actual paper-trading evidence demonstrates profitability. No verified profitability has been established.

### Current sub-task

The work is currently a verification freeze for a large, accumulated strategy-change stack. Static review has indicated that the changes address the known loss mechanisms, but runtime compilation, tests, simulations, complete Git diff review, protected-file verification, and committing remain incomplete because command execution repeatedly fails at the permission/connection layer.

The current status is:

- The profitability stack remains uncommitted on disk.
- Git HEAD is believed to remain `9d19aec9971aa7dec2bd2153222d74b783ffceef`.
- Static verification has been completed and cross-validated by multiple agents.
- Runtime verification has not been reliably captured.
- No profitability claim or `PROFITABLE:` commit has been made.

## 2. Key Concepts and Values

### Repository and environment

-…

</details>
- 331426ec: The project is Mooney, a Kalshi crypto market-making bot at:

<details><summary>331426ec session excerpt</summary>

## 1. Request and Intent

### Enduring objective

The project is **Mooney**, a Kalshi crypto market-making bot at:

`C:\Users\thoma\Documents\Projects\mooney`

The overarching goal is to make the strategy profitable in paper trading. The motivation is substantial capital loss: the bot reportedly declined from approximately `$10` to `~$0.92`. The user identified these causes:

- The bot buys YES/NO contracts around 80–92¢, producing poor risk/reward.
- One losing contract can erase many small wins.
- The bot repeatedly submits orders after reaching per-market exposure limits.
- Losses are not cut quickly enough.
- Exit orders are signaled but often fail to fill before settlement.
- Settlements are not reliably tracked, so the bot cannot learn from outcomes.

The intended end-state is:

> “When paper trading shows consistent positive returns across multiple 15-minute windows, make a commit with message "PROFITABLE: <description of what made it profitable>" to mark the split between unprofitable and profitable versions.”

There is currently no verified `PROFITABLE:` commit, no verified runtime profitability evidence, and no confirmed consistently positive completed 15-minute paper-trading windows.

### Current sub-task

A ten-part profitability stack was implemented and statically reviewed, but remains unverified at runtime and uncommitted. The active work is verification and repository inspection—not adding more strategy features.

Required sequence:

1. Restore command…

</details>
- 18ecdc06: The project is Mooney, a Kalshi cryptocurrency market-making bot at:

<details><summary>18ecdc06 session excerpt</summary>

## 1. Request and Intent

### Enduring objective

The project is **Mooney**, a Kalshi cryptocurrency market-making bot at:

`C:\Users\thoma\Documents\Projects\mooney`

The overarching goal is to make the strategy profitable in paper trading. The bot had previously fallen from approximately `$10` to about `$0.92`, primarily because it:

- Bought YES contracts at roughly 80–92¢, creating poor risk/reward.
- Repeatedly attempted trades after reaching per-market exposure limits.
- Let capital bleed through losses.
- Placed exit orders that often did not fill.
- Failed to track market settlements and learn from wins/losses.

The original rationale was:

> “Fix the risk/reward ratio — Don't buy YES at 80+ cents or NO at 80+ cents. The upside is too small relative to the downside. Add a max price cap (e.g., don't buy above 70 cents or below 30 cents on the respective side).”

> “Fix exit order fills — Exit orders are placed but don't fill. They need to cross the spread aggressively. Consider using market orders (cross the ask) for exits instead of limit orders.”

> “Track settlements — When a market settles, record whether we won or lost. Use this to adjust strategy.”

> “Reduce exposure limit rejects — Don't try to place orders on markets where we already have max exposure. Check before generating the order.”

> “Improve signal quality — The signal engine uses EMA/RSI/volatility but not the official settlement index. Wire in the CF Benchmarks feed if available.”

The intended end…

</details>

<!-- related -->
## Related
- [[Devin sessions 2026-09 pt112]]
- [[Devin sessions 2026-09 pt115]]
- [[Devin sessions 2026-09 pt121]]
- [[Mission control]]
- [[Meridian]]
