[[Meridian]] [[Mission control]]

# Devin sessions 2026-09 pt78

## 2026-09-11
- fab358e8: The project is Mooney, a Kalshi crypto market-making bot at:

<details><summary>fab358e8 session excerpt</summary>

## 1. Request and Intent

### Enduring objective

The project is **Mooney**, a Kalshi crypto market-making bot at:

`C:\Users\thoma\Documents\Projects\mooney`

The overarching user goal is:

> “Make the strategy PROFITABLE”

The motivation is:

> “The bot currently LOSES money. It has gone from $10 to ~$0.92.”

The intended end state is consistent positive paper-trading returns across multiple 15-minute windows, followed by a commit named:

> `PROFITABLE: <description of what made it profitable>`

The original problems were:

1. The bot buys YES/NO contracts around 80–92 cents, creating poor risk/reward.
2. It repeatedly attempts entries after reaching per-market exposure limits.
3. Losses are not cut quickly enough, reducing cash.
4. Exit signals fire, but passive exit orders fail to fill before settlement.
5. Settlements are not tracked, preventing outcome-based learning.
6. The autopilot fitness function may reward high win rate despite negative returns.

### Current sub-task

The work implemented and statically reviewed seven authorized strategy priorities:

1. Marketable stop-loss/take-profit exits.
2. Settlement tracking and loss cooldown.
3. Entry probability/risk-reward caps.
4. Early per-market exposure checks.
5. Fee-aware round-trip edge checks.
6. Configuration/execution alignment, including spread and edge compatibility.
7. Fitness-function alignment so high-win-rate, negative-return strategies are penalized.

README documentation was also updated eight times to…

</details>
- 9bdbe1b5: The enduring objective is to make Mooney, a Kalshi cryptocurrency market-making bot, profitable in paper trading. The motivation is the…

<details><summary>9bdbe1b5 session excerpt</summary>

## 1. Request and Intent

The enduring objective is to make **Mooney**, a Kalshi cryptocurrency market-making bot, profitable in paper trading. The motivation is the user's explicit report that the bot “currently LOSES money,” falling from approximately **$10 to ~$0.92**.

The original problems identified were:

- The bot bought YES contracts at **80–92 cents**, creating poor risk/reward: modest gains when correct but large losses when wrong.
- **109 of 141 rejects** were caused by `"Per-market exposure limit exceeded"`.
- Cash declined from **$3.74 to $0.92** because losses were not cut quickly enough.
- **44 exit signals** fired, but exits often failed to fill and positions settled at a loss.
- Settlements were not tracked, preventing learning and adaptive risk control.

The intended end state is a safer, fee-aware, risk-controlled strategy with:

- YES/NO entry price and probability caps.
- Aggressive, marketable stop-loss and take-profit exits.
- Settlement tracking and adaptive per-ticker loss cooldowns.
- Early exposure checks before order generation.
- Fee-aware entry and exit economics.
- Fitness scoring aligned with realized profitability rather than raw win rate.
- Compilation, unit-test, simulation, and paper-trading verification.
- A commit marking the split from the unprofitable baseline only after profitability criteria are actually demonstrated.

The immediate subtask became delivering already-implemented strategy changes, especially aligning the fitness…

</details>
- 430fe241: The project is Mooney, a Kalshi crypto market-making bot located at C:\Users\thoma\Documents\Projects\mooney. The enduring goal is to make…

<details><summary>430fe241 session excerpt</summary>

## 1. Request and Intent

### Overall objective

The project is Mooney, a Kalshi crypto market-making bot located at `C:\Users\thoma\Documents\Projects\mooney`. The enduring goal is to make the strategy profitable in paper trading. The original motivation is that the bot “currently LOSES money,” declining from approximately `$10 to ~$0.92`.

The intended end-state is a bot that:

- Avoids poor risk/reward trades, especially expensive YES/NO purchases.
- Places exits that can actually fill.
- Tracks settlements and learns from losses.
- Avoids repeatedly submitting orders against already-maxed exposure.
- Uses fee-aware edge calculations.
- Evolves parameters against a fitness function aligned with actual profitability and drawdown.
- Demonstrates positive paper-trading returns across multiple 15-minute windows.
- Is eventually marked with a commit whose message begins:
  `"PROFITABLE: <description of what made it profitable>"`

The user’s original explicit concerns were:

1. “Buying YES at 80-92 cents” creates asymmetric losses.
2. “109 of 141 rejects are ‘Per-market exposure limit exceeded’”.
3. Cash fell from `$3.74 to $0.92`.
4. “Exits fire but don't fill”.
5. “No settlements tracked”.

### Evolution of the work

The team progressed through seven priorities:

1. Marketable exit orders.
2. Settlement ledger parity and loss cooldown.
3. Entry-side probability/price caps.
4. Early exposure pre-checks.
5. Round-trip fee-aware edge calculations.
6. Consideration of spread/edge…

</details>
- 094820d0: The project is Mooney, a Kalshi crypto market-making bot. The overarching user goal is to make the strategy profitable in paper trading…

<details><summary>094820d0 session excerpt</summary>

## 1. Request and Intent

### Enduring objective

The project is Mooney, a Kalshi crypto market-making bot. The overarching user goal is to make the strategy profitable in paper trading because it “currently LOSES money,” having declined “from $10 to ~$0.92.”

The intended end-state is a safer, more profitable maker strategy that:

- Avoids poor risk/reward entries, especially YES or NO purchases near 80–92 cents.
- Reduces repeated exposure-limit rejects.
- Prevents capital bleed.
- Makes exit orders fill reliably.
- Tracks settlements and win/loss outcomes.
- Uses settlement outcomes to adjust future trading.
- Improves the fitness function so optimization does not reward high win rates with negative returns.
- Is validated by tests, compilation, and offline simulation.
- Is committed with a `PROFITABLE: ...` message only after verification and paper-trading evidence.

The user’s original rationale must remain visible: one loss on an expensive contract can erase many small wins, exits were signaling without filling, and settlements were not being tracked.

### Evolving work

The work progressed through these authorized priorities:

1. Marketable exit orders using the opposite-side ask and `snap_ask`.
2. Settlement ledger parity for paper and live brokers.
3. Settlement-driven loss-streak cooldown.
4. Entry probability/price cap.
5. Early exposure pre-check.
6. Round-trip fee-aware edge calculation.
7. Fitness-function alignment and tests.
8. Documentation correction for…

</details>
- f74ee397: The overarching goal is to make Mooney, a Kalshi crypto market-making bot, profitable in paper trading. The original motivation was severe…

<details><summary>f74ee397 session excerpt</summary>

## 1. Request and Intent

### Enduring objective

The overarching goal is to make Mooney, a Kalshi crypto market-making bot, profitable in paper trading. The original motivation was severe capital loss: the bot fell from approximately `$10` to about `$0.92`.

The user’s explicit intent was:

> “Make the strategy PROFITABLE”

The desired end-state is:

- Consistent positive returns across multiple independent 15-minute paper-trading windows and random seeds.
- Positive performance in normal and stress regimes.
- At least one fill in validated runs.
- Controlled drawdown, with `max_drawdown_pct < 20`.
- `ruin=false`.
- No claim of profitability until dynamic simulation or paper-trading evidence confirms those criteria.
- A commit whose message begins with:
  `PROFITABLE: <description of what made it profitable>`

The user identified these principal causes of losses:

1. YES contracts were bought around 80–92¢, creating poor risk/reward.
2. 109 of 141 rejects were caused by per-market exposure limits.
3. Capital declined from `$3.74` to `$0.92`.
4. Exit signals fired but exit orders did not fill before settlement.
5. Settlement outcomes were not tracked.

### Current sub-task and status

The seven requested strategy priorities were implemented and statically reviewed:

1. Marketable/aggressive exits.
2. Settlement tracking.
3. Entry probability and price protections.
4. Exposure pre-checks.
5. Capital-loss throttling and fee-aware edge handling.
6. Spread/edge compatibility…

</details>
- 76a8e712: The overarching goal is to make Mooney, a Kalshi crypto market-making bot, profitable in paper trading. The original motivation was severe…

<details><summary>76a8e712 session excerpt</summary>

## 1. Request and Intent

### Enduring objective

The overarching goal is to make Mooney, a Kalshi crypto market-making bot, profitable in paper trading. The original motivation was severe capital loss: the bot fell from approximately `$10` to about `$0.92`.

The user’s explicit intent was:

> “Make the strategy PROFITABLE”

The desired end-state is:

- Consistent positive returns across multiple independent 15-minute paper-trading windows and random seeds.
- Positive performance in normal and stress regimes.
- At least one fill in validated runs.
- Controlled drawdown, with `max_drawdown_pct < 20`.
- `ruin=false`.
- No claim of profitability until dynamic simulation or paper-trading evidence confirms those criteria.
- A commit whose message begins with:
  `PROFITABLE: <description of what made it profitable>`

The user identified these principal causes of losses:

1. YES contracts were bought around 80–92¢, creating poor risk/reward.
2. 109 of 141 rejects were caused by per-market exposure limits.
3. Capital declined from `$3.74` to `$0.92`.
4. Exit signals fired but exit orders did not fill before settlement.
5. Settlement outcomes were not tracked.

### Current sub-task and status

The seven requested strategy priorities were implemented and statically reviewed:

1. Marketable/aggressive exits.
2. Settlement tracking.
3. Entry probability and price protections.
4. Exposure pre-checks.
5. Capital-loss throttling and fee-aware edge handling.
6. Spread/edge compatibility…

</details>
- 86ac67fa: The overarching goal is to make Mooney, a Kalshi crypto market-making bot, profitable in paper trading. The original motivation was severe…

<details><summary>86ac67fa session excerpt</summary>

## 1. Request and Intent

### Enduring objective

The overarching goal is to make Mooney, a Kalshi crypto market-making bot, profitable in paper trading. The original motivation was severe capital loss: the bot fell from approximately `$10` to about `$0.92`.

The user’s explicit intent was:

> “Make the strategy PROFITABLE”

The desired end-state is:

- Consistent positive returns across multiple independent 15-minute paper-trading windows and random seeds.
- Positive performance in normal and stress regimes.
- At least one fill in validated runs.
- Controlled drawdown, with `max_drawdown_pct < 20`.
- `ruin=false`.
- No claim of profitability until dynamic simulation or paper-trading evidence confirms those criteria.
- A commit whose message begins with:
  `PROFITABLE: <description of what made it profitable>`

The user identified these principal causes of losses:

1. YES contracts were bought around 80–92¢, creating poor risk/reward.
2. 109 of 141 rejects were caused by per-market exposure limits.
3. Capital declined from `$3.74` to `$0.92`.
4. Exit signals fired but exit orders did not fill before settlement.
5. Settlement outcomes were not tracked.

### Current sub-task and status

The seven requested strategy priorities were implemented and statically reviewed:

1. Marketable/aggressive exits.
2. Settlement tracking.
3. Entry probability and price protections.
4. Exposure pre-checks.
5. Capital-loss throttling and fee-aware edge handling.
6. Spread/edge compatibility…

</details>
- 2ffe6c4a: The overarching goal is to make Mooney, a Kalshi crypto market-making bot, profitable in paper trading. The original motivation was severe…

<details><summary>2ffe6c4a session excerpt</summary>

## 1. Request and Intent

### Enduring objective

The overarching goal is to make Mooney, a Kalshi crypto market-making bot, profitable in paper trading. The original motivation was severe capital loss: the bot fell from approximately `$10` to about `$0.92`.

The user’s explicit intent was:

> “Make the strategy PROFITABLE”

The desired end-state is:

- Consistent positive returns across multiple independent 15-minute paper-trading windows and random seeds.
- Positive performance in normal and stress regimes.
- At least one fill in validated runs.
- Controlled drawdown, with `max_drawdown_pct < 20`.
- `ruin=false`.
- No claim of profitability until dynamic simulation or paper-trading evidence confirms those criteria.
- A commit whose message begins with:
  `PROFITABLE: <description of what made it profitable>`

The user identified these principal causes of losses:

1. YES contracts were bought around 80–92¢, creating poor risk/reward.
2. 109 of 141 rejects were caused by per-market exposure limits.
3. Capital declined from `$3.74` to `$0.92`.
4. Exit signals fired but exit orders did not fill before settlement.
5. Settlement outcomes were not tracked.

### Current sub-task and status

The seven requested strategy priorities were implemented and statically reviewed:

1. Marketable/aggressive exits.
2. Settlement tracking.
3. Entry probability and price protections.
4. Exposure pre-checks.
5. Capital-loss throttling and fee-aware edge handling.
6. Spread/edge compatibility…

</details>

<!-- related -->
## Related
- [[Devin sessions 2026-09 pt77]]
- [[Devin sessions 2026-09 pt76]]
- [[Devin sessions 2026-09 pt112]]
- [[Mission control]]
- [[Meridian]]
