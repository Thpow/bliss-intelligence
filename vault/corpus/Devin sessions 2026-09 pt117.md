[[Meridian]] [[Mission control]]

# Devin sessions 2026-09 pt117

## 2026-09-12
- ce79ed6e: The overarching goal is to make Mooney, a Kalshi cryptocurrency market-making bot, profitable in paper trading. The original motivation was…

<details><summary>ce79ed6e session excerpt</summary>

## 1. Request and Intent

### Enduring objective

The overarching goal is to make **Mooney**, a Kalshi cryptocurrency market-making bot, profitable in paper trading. The original motivation was that the bankroll fell from approximately **$10 to $0.92**.

The user identified these causes:

- The bot was “buying YES at 80-92 cents,” producing poor risk/reward.
- **109 of 141 rejected orders** were due to per-market exposure limits.
- Cash declined from **$3.74 to $0.92**.
- Exit signals fired, but positions frequently failed to close before settlement.
- Settlements were not tracked, preventing learning and calibration.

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

The implementation stack has been developed and statically reviewed, but authoritative runtime verification remains unavailable. The immediate task is to restore usable execution tooling or obtain operator-run output, then validate the…

</details>
- 1d1c3845: The overarching objective is to make the Mooney Kalshi crypto market-making bot profitable in paper trading. The motivation is substantial…

<details><summary>1d1c3845 session excerpt</summary>

## 1. Request and Intent

### Enduring objective

The overarching objective is to make the Mooney Kalshi crypto market-making bot profitable in paper trading. The motivation is substantial capital loss: the bot reportedly declined from approximately `$10` to about `$0.92`.

The user identified these principal causes:

- “Buying YES at 80-92 cents” creates poor risk/reward: small gains when correct but large losses when wrong.
- `109 of 141` rejected orders were caused by “Per-market exposure limit exceeded.”
- Cash fell from `$3.74` to `$0.92`.
- Exit signals fired, but exit orders did not fill, leaving positions to settle at a 100% loss.
- Settlements were not tracked, preventing the strategy from learning from wins and losses.

The intended end state is to:

- Avoid expensive directional bets.
- Reduce exposure-limit rejects.
- Make exit orders aggressively cross the spread.
- Track settlements and calibration.
- Safely complete profitable YES/NO pairs.
- Verify positive performance across multiple 15-minute paper-trading windows.
- Only then create a milestone commit whose message begins with `PROFITABLE:`.

The user’s original requirements included:

> “Fix the risk/reward ratio — Don't buy YES at 80+ cents or NO at 80+ cents.”

> “Fix exit order fills — Exit orders are placed but don't fill. They need to cross the spread aggressively.”

> “Track settlements — When a market settles, record whether we won or lost.”

> “Reduce exposure limit rejects — Don't try to place…

</details>
- 8ea43e71: The overarching objective is to make Mooney, a Kalshi cryptocurrency market-making bot, profitable in paper trading. The original…

<details><summary>8ea43e71 session excerpt</summary>

## 1. Request and Intent

### Enduring objective

The overarching objective is to make **Mooney**, a Kalshi cryptocurrency market-making bot, profitable in paper trading. The original motivation was:

> “The bot currently LOSES money. It has gone from $10 to ~$0.92.”

The intended end state is:

- Positive post-fee returns over multiple 15-minute paper-trading windows.
- A tested, repeatable profitable strategy baseline.
- A final commit whose message begins:

```text
PROFITABLE: <description of what made it profitable>
```

That commit must not be created until actual paper-trading evidence demonstrates consistent profitability. No verified profitability has been established in the conversation.

### Current sub-task

The active work is a **verification freeze** for a large, accumulated strategy-change stack. Static inspection indicates that the intended profitability and risk-control changes are present, but the stack remains incompletely verified.

Current known status:

- Profitability changes are believed to be present on disk but uncommitted.
- The last known HEAD was `9d19aec9971aa7dec2bd2153222d74b783ffceef`.
- The branch was believed to be `master`.
- Static verification was cross-validated by multiple agents.
- Runtime verification, complete Git diff review, protected-file verification, simulation, and paper-trading evidence were not reliably captured.
- No profitability claim has been made.
- No `PROFITABLE:` commit has been created.
- The execution tool…

</details>
- 1ab581b8: The project is Mooney, a Kalshi cryptocurrency market-making bot at:

<details><summary>1ab581b8 session excerpt</summary>

## 1. Request and Intent

### Enduring objective

The project is **Mooney**, a Kalshi cryptocurrency market-making bot at:

`C:\Users\thoma\Documents\Projects\mooney`

The overarching goal is to make the strategy profitable in paper trading. The bot previously declined from approximately `$10` to approximately `$0.92`, largely because it:

- Bought YES contracts at 80–92¢, creating poor risk/reward.
- Repeatedly attempted to add positions after reaching exposure limits.
- Lost capital gradually without adequate loss control.
- Generated exit signals whose orders did not fill.
- Failed to track settlements or use outcomes for calibration.

The original rationale that must remain preserved is:

> “Fix the risk/reward ratio — Don't buy YES at 80+ cents or NO at 80+ cents. The upside is too small relative to the downside. Add a max price cap (e.g., don't buy above 70 cents or below 30 cents on the respective side).”

> “Fix exit order fills — Exit orders are placed but don't fill. They need to cross the spread aggressively. Consider using market orders (cross the ask) for exits instead of limit orders.”

> “Track settlements — When a market settles, record whether we won or lost. Use this to adjust strategy.”

> “Reduce exposure limit rejects — Don't try to place orders on markets where we already have max exposure. Check before generating the order.”

> “Improve signal quality — The signal engine uses EMA/RSI/volatility but not the official settlement index. Wire in the CF…

</details>
- 451131ef: The project is Mooney, a Kalshi crypto market-making bot located at:

<details><summary>451131ef session excerpt</summary>

## 1. Request and Intent

### Enduring objective

The project is **Mooney**, a Kalshi crypto market-making bot located at:

`C:\Users\thoma\Documents\Projects\mooney`

The overarching goal is to make the strategy profitable in paper trading. The motivation is a severe capital decline: the bot reportedly fell from approximately `$10` to about `$0.92`. The user identified these primary causes:

- The bot buys YES/NO contracts around 80–92¢, creating poor risk/reward.
- One losing contract can erase many small wins.
- The bot repeatedly submits orders after reaching per-market exposure limits.
- Losses are not cut quickly enough.
- Exit orders are signaled but often fail to fill before settlement.
- Settlements are not reliably tracked, preventing learning from outcomes.

The intended end-state is:

> “When paper trading shows consistent positive returns across multiple 15-minute windows, make a commit with message "PROFITABLE: <description of what made it profitable>" to mark the split between unprofitable and profitable versions.”

There is currently no verified `PROFITABLE:` commit, no verified runtime profitability evidence, and no confirmed consistently positive completed 15-minute paper-trading windows. The bot must not be described as profitable.

### Current sub-task

A ten-part profitability stack has reportedly been implemented and statically reviewed, but remains unverified at runtime and uncommitted. The current focus is verification and repository inspection, not…

</details>
- 7837cbc0: The overarching objective is to make Mooney, a Kalshi cryptocurrency market-making bot, profitable in paper trading. The original…

<details><summary>7837cbc0 session excerpt</summary>

## 1. Request and Intent

### Enduring objective

The overarching objective is to make **Mooney**, a Kalshi cryptocurrency market-making bot, profitable in paper trading. The original motivation is that the bankroll fell from approximately **$10 to $0.92**, primarily because:

- The bot bought YES contracts at approximately **80–92¢**, creating poor risk/reward.
- **109 of 141 rejected orders** were attributed to per-market exposure limits.
- Cash declined from **$3.74 to $0.92**.
- Exit signals fired, but positions often failed to close before settlement.
- Settlement results were not being tracked, preventing learning and calibration.

The intended end state is a safer strategy that:

- Avoids expensive entries, approximately above **70¢**.
- Preserves maker-only entry behavior.
- Uses aggressive spread-crossing exits.
- Checks exposure before generating orders.
- Tracks settlement outcomes and applies bounded calibration.
- Preserves freshness checks, safety gates, cash accounting, and invariants.
- Demonstrates positive returns over multiple 15-minute paper-trading windows.
- Creates a separate commit beginning with:
  `PROFITABLE: <description of what made it profitable>`
  only after consistent positive paper-trading results.

The current sub-task is verification and consolidation of a broad profitability/risk-control implementation stack. Runtime verification has not been completed because command execution repeatedly failed with a connection-related permission error.…

</details>
- 0e353ba9: The overarching objective is to make Mooney, a Kalshi cryptocurrency market-making bot, profitable in paper trading. The original…

<details><summary>0e353ba9 session excerpt</summary>

## 1. Request and Intent

### Enduring objective

The overarching objective is to make **Mooney**, a Kalshi cryptocurrency market-making bot, profitable in paper trading. The original motivation was explicitly:

> “The bot currently LOSES money. It has gone from $10 to ~$0.92.”

The intended end state is:

- Positive post-fee returns across multiple 15-minute paper-trading windows.
- A tested, repeatable profitable strategy baseline.
- A final commit whose message begins with:

```text
PROFITABLE: <description of what made it profitable>
```

That commit must not be created until actual paper-trading evidence demonstrates consistent profitability. No such evidence has been captured, so no profitability claim or `PROFITABLE:` commit is justified.

### Current sub-task

The current work is a **verification freeze** for a large, accumulated strategy-change stack. The changes are believed to be present on disk but remain incompletely verified and uncommitted.

Known state:

- Repository: `C:\Users\thoma\Documents\Projects\mooney`
- Branch confirmed by reading `.git\HEAD`: `master`
- Last known HEAD: `9d19aec9971aa7dec2bd2153222d74b783ffceef`
- Static review was performed repeatedly and cross-validated.
- Runtime verification, complete diff review, protected-file verification, simulation, and real paper-trading evidence were not captured.
- No additional strategy features should be added until the existing stack is verified.
- The execution tool repeatedly failed with…

</details>
- 551e4ca5: The project is Mooney, a Kalshi cryptocurrency market-making bot located at:

<details><summary>551e4ca5 session excerpt</summary>

## 1. Request and Intent

### Enduring objective

The project is **Mooney**, a Kalshi cryptocurrency market-making bot located at:

`C:\Users\thoma\Documents\Projects\mooney`

The overarching goal is to make the strategy profitable in paper trading. The bot previously declined from about `$10` to approximately `$0.92`, primarily because it:

- Bought YES contracts at 80–92¢, creating poor risk/reward.
- Repeatedly attempted orders after reaching per-market exposure limits.
- Gradually lost capital without sufficient risk controls.
- Generated exit signals whose orders did not fill.
- Did not track settlements or use outcomes for calibration.

The original rationale that must remain preserved is:

> “Fix the risk/reward ratio — Don't buy YES at 80+ cents or NO at 80+ cents. The upside is too small relative to the downside. Add a max price cap (e.g., don't buy above 70 cents or below 30 cents on the respective side).”

> “Fix exit order fills — Exit orders are placed but don't fill. They need to cross the spread aggressively. Consider using market orders (cross the ask) for exits instead of limit orders.”

> “Track settlements — When a market settles, record whether we won or lost. Use this to adjust strategy.”

> “Reduce exposure limit rejects — Don't try to place orders on markets where we already have max exposure. Check before generating the order.”

> “Improve signal quality — The signal engine uses EMA/RSI/volatility but not the official settlement index. Wire in the CF…

</details>

<!-- related -->
## Related
- [[Devin sessions 2026-09 pt112]]
- [[Devin sessions 2026-09 pt114]]
- [[Devin sessions 2026-09 pt121]]
- [[Mission control]]
- [[Meridian]]
