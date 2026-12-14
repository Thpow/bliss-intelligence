[[Meridian]] [[Mission control]]

# Devin sessions 2026-09 pt116

## 2026-09-12
- fd8af122: The overarching goal is to make Mooney, a Kalshi cryptocurrency market-making bot, profitable in paper trading. The original motivation was…

<details><summary>fd8af122 session excerpt</summary>

## 1. Request and Intent

### Enduring objective

The overarching goal is to make **Mooney**, a Kalshi cryptocurrency market-making bot, profitable in paper trading. The original motivation was that the bankroll fell from approximately **$10 to $0.92**.

The user identified these causes:

- The bot was “buying YES at 80-92 cents,” creating poor risk/reward: small gains when correct and large losses when wrong.
- **109 of 141 rejected orders** were caused by per-market exposure limits.
- Cash declined from **$3.74 to $0.92**.
- Exit signals fired, but positions often failed to close before settlement.
- Settlements were not tracked, preventing calibration and learning.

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

The implementation stack has been developed and statically reviewed, but authoritative runtime verification remains unavailable. The immediate task is to restore usable execution…

</details>
- 6d0d707e: The overarching goal is to make Mooney, a Kalshi cryptocurrency market-making bot, profitable in paper trading. The original motivation was:

<details><summary>6d0d707e session excerpt</summary>

## 1. Request and Intent

### Enduring objective

The overarching goal is to make **Mooney**, a Kalshi cryptocurrency market-making bot, profitable in paper trading. The original motivation was:

> “The bot currently LOSES money. It has gone from $10 to ~$0.92.”

The intended end state is:

- Positive post-fee returns across multiple 15-minute paper-trading windows.
- A tested and repeatable profitable strategy baseline.
- A final commit whose message begins:

```text
PROFITABLE: <description of what made it profitable>
```

That commit must not be created until actual paper-trading evidence demonstrates consistent profitability. No verified profitability has been established.

### Current sub-task

The active work is a **verification freeze** for a large accumulated strategy-change stack. Static inspection indicates that the intended profitability and risk-control changes are present, but the stack remains incompletely verified.

The latest reliable status is:

- Profitability changes are believed to be present on disk but uncommitted.
- HEAD was previously read as `9d19aec9971aa7dec2bd2153222d74b783ffceef`.
- The branch is believed to be `master`.
- Static verification was cross-validated by multiple agents.
- Runtime verification, complete Git diff review, protected-file verification, simulation, and paper-trading evidence were not reliably captured.
- No profitability claim has been made.
- No `PROFITABLE:` commit has been created.
- The execution tool repeatedly failed…

</details>
- ee4b5e11: The project is Mooney, a Kalshi cryptocurrency market-making bot located at:

<details><summary>ee4b5e11 session excerpt</summary>

## 1. Request and Intent

### Enduring objective

The project is **Mooney**, a Kalshi cryptocurrency market-making bot located at:

`C:\Users\thoma\Documents\Projects\mooney`

The overarching goal is to make the strategy profitable in paper trading. The bot previously declined from approximately `$10` to about `$0.92`, mainly because it:

- Bought YES contracts at 80–92¢, creating poor risk/reward.
- Repeatedly attempted to add positions after reaching market exposure limits.
- Suffered gradual capital bleed without sufficient loss control.
- Generated exit signals whose orders did not fill.
- Did not track settlements or use outcomes for calibration.

The original rationale that must remain preserved is:

> “Fix the risk/reward ratio — Don't buy YES at 80+ cents or NO at 80+ cents. The upside is too small relative to the downside. Add a max price cap (e.g., don't buy above 70 cents or below 30 cents on the respective side).”

> “Fix exit order fills — Exit orders are placed but don't fill. They need to cross the spread aggressively. Consider using market orders (cross the ask) for exits instead of limit orders.”

> “Track settlements — When a market settles, record whether we won or lost. Use this to adjust strategy.”

> “Reduce exposure limit rejects — Don't try to place orders on markets where we already have max exposure. Check before generating the order.”

> “Improve signal quality — The signal engine uses EMA/RSI/volatility but not the official settlement index. Wire…

</details>
- 0420020f: The project is Mooney, a Kalshi crypto market-making bot at:

<details><summary>0420020f session excerpt</summary>

## 1. Request and Intent

### Enduring objective

The project is **Mooney**, a Kalshi crypto market-making bot at:

`C:\Users\thoma\Documents\Projects\mooney`

The overarching goal is to make the strategy profitable in paper trading. The motivation is the bot’s severe capital loss and poor execution behavior:

- “Buying YES at 80-92 cents”
- “109 of 141 rejects are ‘Per-market exposure limit exceeded’”
- Cash declined from `$3.74` to `$0.92`, after previously starting near `$10`
- Exit signals fired without fills, leaving positions to settle as losses
- Settlements were not tracked, preventing calibration and learning

The intended end-state is:

- Positive returns across multiple 15-minute paper-trading windows.
- Verified fills, equity, profit factor, settlement outcomes, rejection reasons, drawdown, and unresolved positions.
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
8. Evaluate fills, equity, profit factor,…

</details>
- 52aa00f7: The project is Mooney, a Kalshi crypto market-making bot at:

<details><summary>52aa00f7 session excerpt</summary>

## 1. Request and Intent

### Enduring objective

The project is **Mooney**, a Kalshi crypto market-making bot at:

`C:\Users\thoma\Documents\Projects\mooney`

The overarching goal is to make the strategy profitable in paper trading. The motivation is the bot’s severe capital loss and poor execution behavior:

- “Buying YES at 80-92 cents”
- “109 of 141 rejects are ‘Per-market exposure limit exceeded’”
- Cash declined from `$3.74` to `$0.92`, after previously starting near `$10`
- Exit signals fired without fills, leaving positions to settle as losses
- Settlements were not tracked, preventing calibration and learning

The intended end-state is:

- Positive returns across multiple 15-minute paper-trading windows.
- Verified fills, equity, profit factor, settlement outcomes, rejection reasons, drawdown, and unresolved positions.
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
8. Evaluate fills, equity, profit factor,…

</details>
- 75addb0b: The project is Mooney, a Kalshi crypto market-making bot at:

<details><summary>75addb0b session excerpt</summary>

## 1. Request and Intent

### Enduring objective

The project is **Mooney**, a Kalshi crypto market-making bot at:

`C:\Users\thoma\Documents\Projects\mooney`

The overarching goal is to make the strategy profitable in paper trading. The motivation is the bot’s severe capital loss and poor execution behavior:

- “Buying YES at 80-92 cents”
- “109 of 141 rejects are ‘Per-market exposure limit exceeded’”
- Cash declined from `$3.74` to `$0.92`, after previously starting near `$10`
- Exit signals fired without fills, leaving positions to settle as losses
- Settlements were not tracked, preventing calibration and learning

The intended end-state is:

- Positive returns across multiple 15-minute paper-trading windows.
- Verified fills, equity, profit factor, settlement outcomes, rejection reasons, drawdown, and unresolved positions.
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
8. Evaluate fills, equity, profit factor,…

</details>
- 6b0ec2e1: The project is Mooney, a Kalshi crypto market-making bot at:

<details><summary>6b0ec2e1 session excerpt</summary>

## 1. Request and Intent

### Enduring objective

The project is **Mooney**, a Kalshi crypto market-making bot at:

`C:\Users\thoma\Documents\Projects\mooney`

The overarching goal is to make the strategy profitable in paper trading. The motivation is the bot’s severe capital loss and poor execution behavior:

- “Buying YES at 80-92 cents”
- “109 of 141 rejects are ‘Per-market exposure limit exceeded’”
- Cash declined from `$3.74` to `$0.92`, after previously starting near `$10`
- Exit signals fired without fills, leaving positions to settle as losses
- Settlements were not tracked, preventing calibration and learning

The intended end-state is:

- Positive returns across multiple 15-minute paper-trading windows.
- Verified fills, equity, profit factor, settlement outcomes, rejection reasons, drawdown, and unresolved positions.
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
8. Evaluate fills, equity, profit factor,…

</details>
- 085de39c: The project is Mooney, a Kalshi crypto market-making bot at:

<details><summary>085de39c session excerpt</summary>

## 1. Request and Intent

### Enduring objective

The project is **Mooney**, a Kalshi crypto market-making bot at:

`C:\Users\thoma\Documents\Projects\mooney`

The overarching goal is to make the strategy profitable in paper trading. The motivation is the bot’s severe capital loss and poor execution behavior:

- “Buying YES at 80-92 cents”
- “109 of 141 rejects are ‘Per-market exposure limit exceeded’”
- Cash declined from `$3.74` to `$0.92`, after previously starting near `$10`
- Exit signals fired without fills, leaving positions to settle as losses
- Settlements were not tracked, preventing calibration and learning

The intended end-state is:

- Positive returns across multiple 15-minute paper-trading windows.
- Verified fills, equity, profit factor, settlement outcomes, rejection reasons, drawdown, and unresolved positions.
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
8. Evaluate fills, equity, profit factor,…

</details>

<!-- related -->
## Related
- [[Devin sessions 2026-09 pt115]]
- [[Devin sessions 2026-09 pt114]]
- [[Devin sessions 2026-09 pt112]]
- [[Mission control]]
- [[Meridian]]
