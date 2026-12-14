[[Meridian]] [[Mission control]]

# Devin sessions 2026-09 pt172

## 2026-09-12
- d9a2af3c: The overall objective is to make the Mooney Kalshi crypto market-making bot profitable in paper trading. The motivation is severe capital…

<details><summary>d9a2af3c session excerpt</summary>

## 1. Request and Intent

### Enduring objective

The overall objective is to make the Mooney Kalshi crypto market-making bot profitable in paper trading. The motivation is severe capital loss: the bot reportedly fell from approximately `$10` to approximately `$0.92`, largely because it bought expensive directional contracts with poor risk/reward, repeatedly attempted trades after reaching per-market exposure limits, cut losses too slowly, failed to fill exits, and did not track settlements or realized P&L.

The original user requirements were:

> “Fix the risk/reward ratio — Don't buy YES at 80+ cents or NO at 80+ cents.”

> “Fix exit order fills — Exit orders are placed but don't fill. They need to cross the spread aggressively.”

> “Track settlements — When a market settles, record whether we won or lost.”

> “Reduce exposure limit rejects — Don't try to place orders on markets where we already have max exposure.”

> “Improve signal quality — the signal engine uses EMA/RSI/volatility but not the official settlement index. Wire in the CF Benchmarks feed if available.”

The intended end state is a strategy that:

- Avoids expensive YES/NO directional purchases.
- Has materially improved risk/reward.
- Reduces repeated per-market exposure-limit rejects.
- Aggressively fills exits.
- Reconciles settlements and records realized P&L.
- Uses official settlement-index information, including CF Benchmarks when available.
- Safely completes complementary YES/NO pairs.
- Applies…

</details>
- 400b23e9: The enduring objective is to make Mooney, a Kalshi cryptocurrency market-making bot, profitable in paper trading. The original motivation…

<details><summary>400b23e9 session excerpt</summary>

1. Request and Intent

The enduring objective is to make **Mooney**, a Kalshi cryptocurrency market-making bot, profitable in paper trading. The original motivation is severe capital loss and poor execution, specifically:

- “Buying YES at 80-92 cents.”
- “109 of 141 rejects are ‘Per-market exposure limit exceeded’.”
- “Cash dropped from $3.74 to $0.92.”
- “Exits fire but don't fill.”
- “No settlements tracked.”

The desired end state is a conservative, empirically validated strategy that:

- Avoids expensive entries, generally targeting approximately 30–70¢.
- Uses maker-only entry orders.
- Uses aggressive spread-crossing behavior for exits.
- Prevents exposure-limit rejects before submission.
- Tracks settlements, proceeds, wins, losses, and realized profit.
- Uses settled outcomes for bounded calibration.
- Uses official settlement-index or CF Benchmarks data where available.
- Preserves freshness checks, risk gates, cash accounting, and invariants.
- Demonstrates positive returns across multiple complete 15-minute paper-trading windows.
- Creates a separate commit beginning with `PROFITABLE: <description of what made it profitable>` only after consistent positive evidence exists.

No profitability claim has been established, and no verified `PROFITABLE:` commit exists.

The current sub-task is verification of an already-developed feature stack, not adding more strategy features. A feature freeze was explicitly adopted because runtime verification had not succeeded. The…

</details>
- c9aa5197: The overarching goal is to make Mooney, a Kalshi cryptocurrency market-making bot, profitable in paper trading. The user explicitly stated:

<details><summary>c9aa5197 session excerpt</summary>

## 1. Request and Intent

### Enduring objective

The overarching goal is to make Mooney, a Kalshi cryptocurrency market-making bot, profitable in paper trading. The user explicitly stated:

> “The bot currently LOSES money. It has gone from $10 to ~$0.92. Your job is to make code-level changes to the strategy that make it profitable in paper trading.”

The motivation is to address severe risk and accounting failures:

- The bot bought YES contracts at 80–92¢, creating poor risk/reward: a small gain when correct versus a large loss when wrong.
- 109 of 141 rejected orders were due to per-market exposure limits, indicating that the bot repeatedly attempted unavailable capacity.
- Cash declined from $3.74 to approximately $0.92.
- Exit signals were generated but orders did not fill, allowing positions to settle for total losses.
- Settlements were not being tracked, so the strategy could not learn from wins and losses.

The intended end state is direct runtime evidence that the bot performs acceptably over multiple 15-minute paper-trading or simulation windows, including:

- Fills
- Settlements
- Wins and losses
- Equity
- Profit factor
- Reject counts
- Drawdown
- Unresolved positions

The explicit success criterion is:

> “When paper trading shows consistent positive returns across multiple 15-minute windows, make a commit with message "PROFITABLE: <description of what made it profitable>" to mark the split between unprofitable and profitable versions.”

No profitability…

</details>
- 7155d951: The overarching goal is to make Mooney, a Kalshi cryptocurrency market-making bot, profitable in paper trading. The original motivation was:

<details><summary>7155d951 session excerpt</summary>

## 1. Request and Intent

### Enduring objective

The overarching goal is to make **Mooney**, a Kalshi cryptocurrency market-making bot, profitable in paper trading. The original motivation was:

> “The bot currently LOSES money. It has gone from $10 to ~$0.92.”

The intended end state is:

- Positive realized returns after fees.
- Consistently positive performance across multiple 15-minute paper-trading windows.
- A tested, repeatable profitable baseline.
- A final commit whose message begins with:

```text
PROFITABLE: <description of what made it profitable>
```

That commit must not be created, and profitability must not be claimed, without direct paper-trading evidence showing consistently positive post-fee returns.

### User-identified loss mechanisms

The user identified these primary issues:

1. YES contracts were bought around 80–92 cents, creating poor risk/reward.
2. 109 of 141 rejects were caused by “Per-market exposure limit exceeded.”
3. Cash declined from $3.74 to approximately $0.92.
4. Exit signals fired, but exit orders did not fill, leaving positions to settle at losses.
5. Settlements were not tracked, preventing the strategy from learning from outcomes.

### Current sub-task

The active sub-task is a **verification freeze**, not further strategy development. A broad set of strategy and operational changes is believed to exist in the working tree, but authoritative runtime verification has not been captured.

The immediate objective is to:

- Confirm…

</details>
- f20d1644: The overall objective is to make Mooney, a Kalshi cryptocurrency market-making bot, safe and profitable in paper trading. The bot…

<details><summary>f20d1644 session excerpt</summary>

## 1. Request and Intent

### Enduring objective

The overall objective is to make **Mooney**, a Kalshi cryptocurrency market-making bot, safe and profitable in paper trading. The bot previously declined from approximately **$10 to $0.92**, primarily because it:

- Bought YES contracts at 80–92¢, creating poor risk/reward.
- Repeatedly submitted orders after per-market exposure limits had been reached.
- Failed to cut losses effectively.
- Generated exits that did not fill.
- Did not track settlements or realized profit/loss.

The original motivation that must remain preserved is:

> “Fix the risk/reward ratio — Don't buy YES at 80+ cents or NO at 80+ cents. The upside is too small relative to the downside. Add a max price cap (e.g., don't buy above 70 cents or below 30 cents on the respective side).”

The intended end state is to:

- Block economically poor YES and NO entries with price caps.
- Include pending orders in exposure calculations.
- Avoid repeatedly generating orders that exceed per-market exposure.
- Make exits aggressive enough to fill by crossing the spread.
- Correctly track cash, reserves, fees, fills, inventory, order state, settlements, and realized P&L.
- Detect market settlements and record wins and losses.
- Apply bounded outcome-based calibration.
- Use official settlement/index data where available.
- Keep paper and live behavior consistent.
- Align autopilot fitness with profitability, risk, and drawdown.
- Demonstrate multiple consistently positive…

</details>
- 0994188a: The enduring objective is to make Mooney, a Kalshi cryptocurrency market-making bot, profitable in paper trading. The original motivation…

<details><summary>0994188a session excerpt</summary>

## 1. Request and Intent

The enduring objective is to make **Mooney**, a Kalshi cryptocurrency market-making bot, profitable in paper trading. The original motivation is severe capital loss and poor execution, specifically:

- “Buying YES at 80-92 cents.”
- “109 of 141 rejects are ‘Per-market exposure limit exceeded’.”
- “Cash dropped from $3.74 to $0.92.”
- “Exits fire but don't fill.”
- “No settlements tracked.”

The intended end state is a conservative, empirically validated strategy that:

- Avoids expensive entries, generally targeting approximately 30–70¢.
- Uses maker-only entry orders.
- Uses aggressive spread-crossing behavior for exits.
- Prevents exposure-limit rejects before submission.
- Tracks settlements, proceeds, wins, losses, and realized profit.
- Uses settled outcomes for bounded calibration.
- Uses official settlement-index or CF Benchmarks data where available.
- Preserves freshness checks, risk gates, cash accounting, and invariants.
- Demonstrates positive returns across multiple complete 15-minute paper-trading windows.
- Creates a separate commit beginning with `PROFITABLE: <description of what made it profitable>` only after consistent positive evidence exists.

No profitability claim has been established, and no verified `PROFITABLE:` commit exists.

The current sub-task is verification of an already-developed feature stack, not adding more strategy features. A feature freeze was adopted because runtime verification had not succeeded. The…

</details>
- f2946b50: The overarching objective is to make Mooney, a Kalshi cryptocurrency market-making bot, profitable in paper trading. The original…

<details><summary>f2946b50 session excerpt</summary>

## 1. Request and Intent

### Enduring objective

The overarching objective is to make **Mooney**, a Kalshi cryptocurrency market-making bot, profitable in paper trading. The original motivation was:

> “The bot currently LOSES money. It has gone from $10 to ~$0.92.”

The intended end state is:

- Positive realized returns after fees.
- Consistently positive results across multiple 15-minute paper-trading windows.
- A tested, repeatable profitable baseline.
- A final commit whose message begins with:

```text
PROFITABLE: <description of what made it profitable>
```

That commit must not be created, and profitability must not be claimed, without qualifying paper-trading evidence. The repository documentation additionally describes a mechanical `is_profitable()` gate and requires real paper-run evidence rather than relying solely on tests or synthetic simulation.

### User-identified causes of losses

The user identified five primary problems:

1. YES contracts were purchased around 80–92 cents, giving poor risk/reward.
2. 109 of 141 rejects were caused by “Per-market exposure limit exceeded.”
3. Cash declined from $3.74 to approximately $0.92.
4. Exit signals fired, but exit orders did not fill, leaving positions to settle at losses.
5. Settlements were not tracked, so the strategy could not learn from outcomes.

### Current sub-task

The active work is a **verification freeze**, not additional strategy development. The working tree is believed to contain a broad stack of…

</details>
- 8d028d94: The overall objective is to make the Mooney Kalshi cryptocurrency market-making bot profitable in paper trading. The bot previously…

<details><summary>8d028d94 session excerpt</summary>

## 1. Request and Intent

### Enduring objective

The overall objective is to make the Mooney Kalshi cryptocurrency market-making bot profitable in paper trading. The bot previously declined from approximately `$10` to approximately `$0.92`, primarily because it entered expensive high-probability positions, repeatedly attempted orders beyond exposure limits, failed to liquidate positions, and did not track settlements.

The intended end-state, quoted from the user, is:

> “When paper trading shows consistent positive returns across multiple 15-minute windows, make a commit with message "PROFITABLE: <description of what made it profitable>" to mark the split between unprofitable and profitable versions.”

The original strategy goals are:

- Prevent buying YES or NO contracts at unfavorable prices, particularly 80–92¢.
- Add price caps around 70¢ for the purchased side.
- Make exits fill by crossing the spread or using market-style execution.
- Track finalized market settlements and win/loss outcomes.
- Avoid generating orders when market exposure is already at its limit.
- Improve signal quality by optionally consuming the CF Benchmarks settlement-index feed.
- Add related risk controls such as fee-aware sizing, inventory management, probability caps, expected-edge checks, and settlement timing safeguards.

### Current sub-task

The current work is a verification gate for a broad profitability stack already present on disk but not committed. Runtime verification has not been…

</details>

<!-- related -->
## Related
- [[Devin sessions 2026-09 pt175]]
- [[Devin sessions 2026-09 pt174]]
- [[Devin sessions 2026-09 pt179]]
- [[Mission control]]
- [[Meridian]]
