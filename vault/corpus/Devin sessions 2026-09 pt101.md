[[Meridian]] [[Mission control]]

# Devin sessions 2026-09 pt101

## 2026-09-11
- 57ec48b3: The overarching objective is to make Mooney, a Kalshi crypto market-making bot, profitable in paper trading. The bot previously declined…

<details><summary>57ec48b3 session excerpt</summary>

## 1. Request and Intent

### Enduring objective

The overarching objective is to make **Mooney**, a Kalshi crypto market-making bot, profitable in paper trading. The bot previously declined from approximately `$10` to about `$0.92`, primarily because it:

- Bought YES/NO contracts at roughly `80–92¢`, leaving poor upside relative to downside.
- Generated `109 of 141` rejected orders due to “Per-market exposure limit exceeded.”
- Lost cash from insufficiently effective risk controls.
- Generated exit signals that did not fill, allowing positions to settle at losses.
- Did not track settlement outcomes for learning or calibration.

The intended end state is a safer, empirically validated strategy that:

- Avoids expensive entries, especially purchased-side prices above approximately `70¢`.
- Preserves maker-only entry behavior.
- Aggressively crosses the spread on exits so positions actually close.
- Avoids repeated exposure-limit rejects through prechecks.
- Tracks settlement outcomes and applies bounded calibration.
- Preserves existing safety gates, freshness checks, cash accounting, and invariants.
- Demonstrates positive returns across multiple 15-minute paper-trading windows before any profitability claim.
- Uses a separate commit beginning with `PROFITABLE:` only after consistent positive paper-trading results.

The original motivation remains explicit: high-priced contracts offer insufficient upside, failed exits permit avoidable losses, exposure limits cause repeated…

</details>
- d51202bf: The project is Mooney, a Kalshi crypto market-making bot located at:

<details><summary>d51202bf session excerpt</summary>

## 1. Request and Intent

### Enduring objective

The project is **Mooney**, a Kalshi crypto market-making bot located at:

`C:\Users\thoma\Documents\Projects\mooney`

The overarching user goal is to make the strategy profitable in paper trading. The bot previously fell from roughly `$10` to approximately `$0.92`, attributed to poor risk/reward, repeated exposure-limit attempts, unfilled exits, missing settlement accounting, and weak signal quality.

The original rationale that must remain preserved is:

> “Fix the risk/reward ratio — Don't buy YES at 80+ cents or NO at 80+ cents. The upside is too small relative to the downside. Add a max price cap (e.g., don't buy above 70 cents or below 30 cents on the respective side).”

> “Fix exit order fills — Exit orders are placed but don't fill. They need to cross the spread aggressively. Consider using market orders (cross the ask) for exits instead of limit orders.”

> “Track settlements — When a market settles, record whether we won or lost. Use this to adjust strategy.”

> “Reduce exposure limit rejects — Don't try to place orders on markets where we already have max exposure. Check before generating the order.”

> “Improve signal quality — The signal engine uses EMA/RSI/volatility but not the official settlement index. Wire in the CF Benchmarks feed if available.”

The intended end state is a safer, test-backed strategy that:

- Enforces entry price bands and payoff/risk constraints.
- Aggressively fills exits using adaptive…

</details>
- 13d25484: The overarching goal is to make Mooney, a Kalshi cryptocurrency market-making bot, profitable in paper trading. The original motivation was:

<details><summary>13d25484 session excerpt</summary>

## 1. Request and Intent

### Enduring objective

The overarching goal is to make **Mooney**, a Kalshi cryptocurrency market-making bot, profitable in paper trading. The original motivation was:

> “The bot currently LOSES money. It has gone from $10 to ~$0.92.”

The intended end state is:

- Positive returns across multiple 15-minute paper-trading windows.
- A tested and committed profitable baseline.
- Only after consistent profitability is demonstrated, create a commit named:
  `PROFITABLE: <description of what made it profitable>`

The user identified these primary causes of losses:

1. YES/NO contracts were purchased around 80–92¢, producing poor risk/reward.
2. 109 of 141 rejects were caused by per-market exposure limits.
3. Cash declined from approximately $3.74 to $0.92.
4. Exit signals fired, but exit orders did not fill, leaving positions to settle as total losses.
5. Settlements were not tracked, preventing calibration and learning.

### Current sub-task

The immediate task is **runtime verification of an already accumulated strategy-change stack**, not additional feature development. The required progression is:

1. Inspect the working tree.
2. Compile the code.
3. Run the focused and full unit suites.
4. Run the offline simulation.
5. Inspect fills, rejects, settlements, equity, P&L, fees, exit behavior, and unresolved positions.
6. Commit only a verified baseline.
7. Do not claim profitability or create a `PROFITABLE:` commit without genuine paper-trading…

</details>
- 721eafa8: The overarching goal is to make the Mooney Kalshi crypto market-making bot profitable in paper trading. The motivation is substantial…

<details><summary>721eafa8 session excerpt</summary>

## 1. Request and Intent

### Enduring objective

The overarching goal is to make the Mooney Kalshi crypto market-making bot profitable in paper trading. The motivation is substantial capital loss: the bot declined from approximately `$10` to about `$0.92`.

The user’s stated causes are:

- “Buying YES at 80-92 cents” creates poor risk/reward: small gains when correct but very large losses when wrong.
- 109 of 141 rejects were caused by “Per-market exposure limit exceeded.”
- Cash declined from `$3.74` to `$0.92`.
- Exit signals fired but orders did not fill, leaving positions to settle at a 100% loss.
- Settlements were not tracked, preventing the strategy from learning.

The intended end state is to:

- Avoid expensive directional bets.
- Reduce exposure-limit rejects.
- Make exits cross the spread aggressively.
- Track settlements and calibration.
- Safely complete profitable YES/NO pairs.
- Verify positive performance across multiple 15-minute paper-trading windows.
- Only then create a profitability milestone commit whose message begins with `PROFITABLE:`.

The original strategy requirements included:

> “Fix the risk/reward ratio — Don't buy YES at 80+ cents or NO at 80+ cents.”

> “Fix exit order fills — Exit orders are placed but don't fill. They need to cross the spread aggressively.”

> “Track settlements — When a market settles, record whether we won or lost.”

> “Reduce exposure limit rejects — Don't try to place orders on markets where we already have max…

</details>
- f95106c0: The project is Mooney, a Kalshi crypto market-making bot at:

<details><summary>f95106c0 session excerpt</summary>

## 1. Request and Intent

### Enduring objective

The project is **Mooney**, a Kalshi crypto market-making bot at:

`C:\Users\thoma\Documents\Projects\mooney`

The overarching goal is to make the strategy profitable in paper trading. The bot previously declined from approximately `$10` to about `$0.92`. The original rationale that must remain preserved is:

> “Fix the risk/reward ratio — Don't buy YES at 80+ cents or NO at 80+ cents. The upside is too small relative to the downside. Add a max price cap (e.g., don't buy above 70 cents or below 30 cents on the respective side).”

> “Fix exit order fills — Exit orders are placed but don't fill. They need to cross the spread aggressively. Consider using market orders (cross the ask) for exits instead of limit orders.”

> “Track settlements — When a market settles, record whether we won or lost. Use this to adjust strategy.”

> “Reduce exposure limit rejects — Don't try to place orders on markets where we already have max exposure. Check before generating the order.”

> “Improve signal quality — The signal engine uses EMA/RSI/volatility but not the official settlement index. Wire in the CF Benchmarks feed if available.”

The intended end state is a safer, test-backed strategy that:

- Enforces entry price bands and payoff/risk constraints.
- Aggressively fills exits using adaptive spread crossing.
- Avoids repeated exposure-limit rejects.
- Tracks settlements and uses them for calibration.
- Accounts for fees, available cash,…

</details>
- ff8c42e7: The project is Mooney, a Kalshi crypto market-making bot at:

<details><summary>ff8c42e7 session excerpt</summary>

## 1. Request and Intent

### Enduring objective

The project is **Mooney**, a Kalshi crypto market-making bot at:

`C:\Users\thoma\Documents\Projects\mooney`

The overarching goal is to make the strategy profitable in paper trading. The motivation is that the bot reportedly lost money, declining from approximately `$10` to `~$0.92`, because it:

- Bought YES/NO contracts at very high prices, around 80–92 cents, producing poor risk/reward.
- Continued attempting orders after reaching per-market exposure limits.
- Slowly bled cash without cutting losses quickly.
- Generated exits that frequently did not fill.
- Failed to track settlements and learn from outcomes.

The intended end state is a verified, profitable implementation across multiple 15-minute paper-trading windows. Only after consistent positive returns should a commit be created with the message:

`PROFITABLE: <description of what made it profitable>`

The original profitability requirement was:

> “When paper trading shows consistent positive returns across multiple 15-minute windows, make a commit with message "PROFITABLE: <description of what made it profitable>" to mark the split between unprofitable and profitable versions.”

### Current sub-task

The work has moved from feature development to verification of an existing ten-part profitability stack. The standing instruction is:

> “Wait for Agent 3's verification output. Do not specify new features until the 10-change stack is tested and committed.”

No…

</details>
- 47cf6076: The overall objective is to make Mooney, a Kalshi crypto market-making bot, profitable in paper trading. The original motivation was that…

<details><summary>47cf6076 session excerpt</summary>

## 1. Request and Intent

### Enduring objective

The overall objective is to make **Mooney**, a Kalshi crypto market-making bot, profitable in paper trading. The original motivation was that the bot had fallen from approximately `$10` to about `$0.92` because it:

- Bought YES/NO contracts around `80–92¢`, creating poor risk/reward.
- Produced `109 of 141` rejected orders from per-market exposure limits.
- Failed to close positions reliably when exit signals fired.
- Allowed positions to settle at losses.
- Did not record settlement outcomes for learning or calibration.

The intended end state is a safer, empirically validated strategy that:

- Avoids expensive entries, especially prices above approximately `70¢`.
- Preserves maker-only entry behavior.
- Aggressively crosses the spread on exits so positions close.
- Prevents repeated exposure-limit rejects through prechecks.
- Tracks settlements and applies bounded calibration.
- Preserves safety gates, freshness checks, cash accounting, and invariants.
- Demonstrates positive returns across multiple 15-minute paper-trading windows before any profitability claim.
- Uses a separate commit beginning with `PROFITABLE:` only after consistent positive paper-trading results.

The user explicitly stated the profitability target:

> “When paper trading shows consistent positive returns across multiple 15-minute windows, make a commit with message "PROFITABLE: <description of what made it profitable>" to mark the split between…

</details>
- 78aeb728: The project is Mooney, a Kalshi crypto market-making bot at:

<details><summary>78aeb728 session excerpt</summary>

## 1. Request and Intent

### Enduring objective

The project is **Mooney**, a Kalshi crypto market-making bot at:

`C:\Users\thoma\Documents\Projects\mooney`

The overarching objective is to make the strategy profitable in paper trading. The original motivation is that the bot has lost substantial capital:

- It declined from approximately `$10` to about `$0.92`.
- It was “Buying YES at 80-92 cents,” producing poor risk/reward.
- `109 of 141 rejects` were reportedly caused by “Per-market exposure limit exceeded.”
- Cash fell from `$3.74` to `$0.92`.
- Exit signals fired but frequently failed to fill, leaving positions to settle as losses.
- Settlements were not tracked, preventing calibration and learning.

The intended end-state is consistent positive returns across multiple 15-minute paper-trading windows, followed by a commit whose message starts with:

`PROFITABLE: <description of what made it profitable>`

No authoritative simulation output has demonstrated profitability, and no verified `PROFITABLE:` commit exists.

### Current sub-task

The current work is verification and release gating, not further strategy development:

1. Compile the project.
2. Run focused and full unit tests.
3. Inspect Git status and diff.
4. Commit the accumulated profitability changes only after runtime verification.
5. Run the four-window simulation.
6. Extract fills, equity, profit factor, settlements, rejection distribution, drawdown, and unresolved positions.
7. Determine whether returns…

</details>

<!-- related -->
## Related
- [[Devin sessions 2026-09 pt99]]
- [[Devin sessions 2026-09 pt114]]
- [[Devin sessions 2026-09 pt112]]
- [[Mission control]]
- [[Meridian]]
