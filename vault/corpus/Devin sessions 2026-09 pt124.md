[[Meridian]] [[Mission control]]

# Devin sessions 2026-09 pt124

## 2026-09-12
- d36c9bf7: The project is Mooney, a Kalshi crypto market-making bot at:

<details><summary>d36c9bf7 session excerpt</summary>

## 1. Request and Intent

### Enduring objective

The project is **Mooney**, a Kalshi crypto market-making bot at:

`C:\Users\thoma\Documents\Projects\mooney`

The overarching objective is to make the strategy profitable in paper trading. The motivation is severe capital loss and poor execution:

- “Buying YES at 80-92 cents”
- “109 of 141 rejects are ‘Per-market exposure limit exceeded’”
- Cash fell from `$3.74` to approximately `$0.92`, after previously starting near `$10`
- Exit signals fired, but positions did not fill and later settled as losses
- Settlements were not tracked, preventing calibration and learning

The intended end state is:

- Positive returns across multiple 15-minute paper-trading windows
- Verified fills, equity, profit factor, settlement outcomes, rejection reasons, drawdown, and unresolved positions
- A verified commit whose message begins with:

  `PROFITABLE: <description of what made it profitable>`

No direct simulation output, runtime verification, commit, or verified profitability result has been obtained.

### Current sub-task

The active work is release-gating an already implemented profitability-fix stack:

1. Compile the repository.
2. Run focused execution and runner tests.
3. Run the full test suite.
4. Inspect Git status and diff.
5. Confirm `.env`, `private-key.pem`, and `state/` were not changed.
6. Commit only verified intended changes.
7. Run the four-window paper simulation.
8. Evaluate fills, equity, profit factor, settlements,…

</details>
- 00e72c3b: The enduring objective is to make Mooney, a Kalshi cryptocurrency market-making bot, profitable in paper trading. The user explicitly…

<details><summary>00e72c3b session excerpt</summary>

1. Request and Intent:

   The enduring objective is to make **Mooney**, a Kalshi cryptocurrency market-making bot, profitable in paper trading. The user explicitly stated:

   > “GOAL: Make the strategy PROFITABLE”

   The motivation is that the bot had declined from approximately **$10 to ~$0.92**, primarily because it bought expensive YES contracts around **80–92¢**, incurred disproportionately large losses, repeatedly attempted orders beyond exposure limits, failed to close positions reliably, and did not track settlements.

   The intended end state is a safer strategy that:

   - Avoids expensive entries, targeting a maximum purchase price near **70¢** and a corresponding minimum price near **30¢** for the opposite side.
   - Keeps entry orders maker-only.
   - Uses aggressive, spread-crossing exits.
   - Checks exposure before generating orders.
   - Tracks settlement wins and losses.
   - Applies bounded calibration based on settled results.
   - Preserves freshness checks, risk gates, cash accounting, invariants, and safe behavior.
   - Shows positive returns across multiple 15-minute paper-trading windows.
   - Creates a separate commit beginning with:
     ```text
     PROFITABLE: <description of what made it profitable>
     ```
     only after consistent positive paper-trading evidence exists.

   The current sub-task is verification and consolidation of an existing broad profitability/risk-control implementation. Runtime verification remains blocked because…

</details>
- 56e74f3d: The overarching objective is to make Mooney, a Kalshi cryptocurrency market-making bot, profitable in paper trading. The original…

<details><summary>56e74f3d session excerpt</summary>

## 1. Request and Intent

### Enduring objective

The overarching objective is to make **Mooney**, a Kalshi cryptocurrency market-making bot, profitable in paper trading. The original motivation was explicitly:

> “The bot currently LOSES money. It has gone from $10 to ~$0.92.”

The intended end state is:

- Positive post-fee returns over multiple 15-minute paper-trading windows.
- A tested, repeatable profitable strategy baseline.
- A final commit whose message begins with:

```text
PROFITABLE: <description of what made it profitable>
```

That commit must not be created, and profitability must not be claimed, until real paper-trading evidence demonstrates consistent positive returns.

### Current sub-task

The work is currently in a **verification freeze** for a large accumulated strategy-change stack. The changes are believed to be present on disk but remain uncommitted and incompletely verified.

The immediate task is to restore command execution or obtain command output, then:

1. Inspect and verify the complete accumulated diff.
2. Confirm protected files were not modified.
3. Run compilation, focused tests, the full test suite, and the smoke simulation.
4. Fix only concrete runtime failures.
5. Begin real paper-trading observation only after code verification.
6. Create the `PROFITABLE:` commit only after consistent positive post-fee paper-trading results.

No additional strategy features should be added until this verification is complete.

### Strategy problems…

</details>
- e28e317b: The enduring objective is to make Mooney, a Kalshi cryptocurrency market-making bot, profitable in paper trading. The bot had declined from…

<details><summary>e28e317b session excerpt</summary>

## 1. Request and Intent

The enduring objective is to make **Mooney**, a Kalshi cryptocurrency market-making bot, profitable in paper trading. The bot had declined from about `$10` to approximately `$0.92`, primarily because it took poor risk/reward trades, repeatedly hit exposure limits, failed to liquidate positions effectively, and did not track settlements.

The original motivations that must remain preserved are:

> “Fix the risk/reward ratio — Don't buy YES at 80+ cents or NO at 80+ cents. The upside is too small relative to the downside. Add a max price cap (e.g., don't buy above 70 cents or below 30 cents on the respective side).”

> “Fix exit order fills — Exit orders are placed but don't fill. They need to cross the spread aggressively. Consider using market orders (cross the ask) for exits instead of limit orders.”

> “Track settlements — When a market settles, record whether we won or lost. Use this to adjust strategy.”

> “Reduce exposure limit rejects — Don't try to place orders on markets where we already have max exposure. Check before generating the order.”

> “Improve signal quality — The signal engine uses EMA/RSI/volatility but not the official settlement index. Wire in the CF Benchmarks feed if available.”

The intended end state is a safer, test-backed strategy that:

- Enforces entry price bands and payoff/risk constraints.
- Uses aggressive adaptive exits that cross the spread.
- Avoids repeated exposure-limit rejects before order generation.
-…

</details>
- a0743d0d: The project is Mooney, a Kalshi crypto market-making bot. The overarching goal is to make the strategy profitable in paper trading. The…

<details><summary>a0743d0d session excerpt</summary>

## 1. Request and Intent

### Enduring objective

The project is **Mooney**, a Kalshi crypto market-making bot. The overarching goal is to make the strategy profitable in paper trading. The original motivation was that the bot reportedly declined from approximately **$10 to approximately $0.92**.

The user identified these core strategy problems:

- The bot buys YES contracts around **80–92 cents**, creating poor risk/reward where one loss can erase many wins.
- It repeatedly exceeds per-market exposure limits, producing many rejected orders.
- Cash declines because losses are not cut quickly enough.
- Exit signals occur, but exit orders often do not fill before settlement.
- Settlement outcomes are not adequately tracked, preventing the strategy from learning from results.

The intended end state is:

1. Implement and verify profitability-oriented fixes.
2. Commit only changes that pass runtime validation.
3. Run an offline simulation.
4. Run paper trading across multiple 15-minute windows.
5. Compare fills, settlements, reject reasons, cash, and profitability.
6. Do not claim profitability until actual paper trading demonstrates positive performance.

The user explicitly does **not** want a `PROFITABLE:` claim based only on static inspection.

### Evolution of requested work

The work accumulated through these changes:

1. Enforce `min_entry_seconds_to_settle`, including an exact-boundary test.
2. Add symmetric entry price caps to avoid expensive YES/NO entries.
3.…

</details>
- 063322c9: The enduring objective is to make the Mooney Kalshi crypto market-making bot profitable. The original motivation was sustained…

<details><summary>063322c9 session excerpt</summary>

## 1. Request and Intent

### Overall objective

The enduring objective is to make the Mooney Kalshi crypto market-making bot profitable. The original motivation was sustained paper-trading losses: the balance declined from roughly `$10` to approximately `$0.92`.

The user explicitly identified these causes:

- Buying YES/NO contracts at poor risk/reward prices, especially around 80–92¢.
- Frequent `Per-market exposure limit exceeded` order rejects.
- Slow cash bleed and inadequate loss control.
- Exit signals firing without fills, leaving positions to settle at a 100% loss.
- Settlements not being tracked, preventing the strategy from learning from outcomes.

The intended end-state is:

- Safer entry pricing.
- Better exit fills.
- Less reject churn.
- Settlement tracking and calibration.
- Eventually demonstrated positive paper-trading returns over multiple 15-minute windows.

A commit beginning with `PROFITABLE:` is reserved for actual consistent positive returns, not merely passing tests.

### Current sub-task

The immediate sub-task became implementation and verification of a ten-part profitability stack, following the earlier `GATE-001` settlement-proximity safety change.

The requested process was to:

1. Implement focused strategy changes.
2. Run compile checks, tests, and an offline simulation.
3. Inspect the resulting Git state.
4. Commit the feature stack only after runtime verification passes.
5. Do not push.
6. Avoid claiming profitability until paper trading…

</details>
- e230d6e9: The enduring objective is to make Mooney, a Kalshi cryptocurrency market-making bot, profitable in paper trading. The user stated the goal…

<details><summary>e230d6e9 session excerpt</summary>

## 1. Request and Intent

The enduring objective is to make **Mooney**, a Kalshi cryptocurrency market-making bot, profitable in paper trading. The user stated the goal explicitly:

> “GOAL: Make the strategy PROFITABLE”

The motivation is that the bot had declined from approximately **$10 to ~$0.92**, primarily due to:

- Buying YES contracts at roughly **80–92¢**, creating poor risk/reward.
- Repeatedly attempting orders after reaching per-market exposure limits.
- Losing capital without sufficiently effective exits.
- Firing exit signals that did not result in filled orders.
- Failing to track settlements and therefore failing to learn from wins and losses.

The intended end state is a safer, profitable strategy that:

- Avoids expensive entries, with a target maximum purchase price near **70¢** and the corresponding opposite-side minimum near **30¢**.
- Keeps entry orders maker-only.
- Uses aggressive, spread-crossing exits.
- Checks exposure before generating orders.
- Tracks settlement wins and losses.
- Applies bounded calibration based on settled outcomes.
- Preserves freshness checks, risk gates, cash accounting, invariants, and safe behavior.
- Produces positive returns across multiple 15-minute paper-trading windows.
- Creates a separate commit beginning with:
  ```text
  PROFITABLE: <description of what made it profitable>
  ```
  only after consistent positive paper-trading evidence exists.

The current sub-task is verification and consolidation of an existing…

</details>
- 23c23116: The overarching goal is to make Mooney, a Kalshi cryptocurrency market-making bot, profitable in paper trading. The original motivation was:

<details><summary>23c23116 session excerpt</summary>

## 1. Request and Intent

### Enduring objective

The overarching goal is to make **Mooney**, a Kalshi cryptocurrency market-making bot, profitable in paper trading. The original motivation was:

> “The bot currently LOSES money. It has gone from $10 to ~$0.92.”

The intended end state is:

- Positive post-fee returns over multiple 15-minute paper-trading windows.
- A tested and repeatable profitable strategy baseline.
- A final commit whose message begins with:

```text
PROFITABLE: <description of what made it profitable>
```

That commit must not be created, and profitability must not be claimed, until real paper-trading evidence shows consistent positive post-fee returns.

### Current sub-task

The work is in a verification freeze for a large accumulated strategy-change stack. Changes are reportedly present on disk but remain uncommitted and incompletely verified.

The immediate task is to regain usable command execution or obtain command output, then:

1. Inspect and verify the complete accumulated diff.
2. Confirm protected files were not modified.
3. Run compilation, focused tests, the full test suite, and the smoke simulation.
4. Fix only concrete runtime failures.
5. Begin real paper-trading observation only after code verification passes.
6. Create the `PROFITABLE:` commit only after consistent positive post-fee paper-trading results.

No additional strategy features should be added before this verification is complete.

### Strategy problems being addressed

The…

</details>

<!-- related -->
## Related
- [[Devin sessions 2026-09 pt125]]
- [[Devin sessions 2026-09 pt130]]
- [[Devin sessions 2026-09 pt122]]
- [[Mission control]]
- [[Meridian]]
