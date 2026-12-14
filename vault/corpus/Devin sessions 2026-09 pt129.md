[[Meridian]] [[Mission control]]

# Devin sessions 2026-09 pt129

## 2026-09-12
- d9b90e45: The project is Mooney, a Kalshi crypto market-making bot located at:

<details><summary>d9b90e45 session excerpt</summary>

## 1. Request and Intent

### Enduring objective

The project is **Mooney**, a Kalshi crypto market-making bot located at:

`C:\Users\thoma\Documents\Projects\mooney`

The overarching goal is to make the strategy profitable in paper trading. The motivation is that the bot has suffered substantial losses:

- It was “Buying YES at 80-92 cents.”
- “109 of 141 rejects are ‘Per-market exposure limit exceeded’.”
- Cash fell from `$3.74` to approximately `$0.92`, after starting near `$10`.
- Exit signals fired, but positions did not fill and later settled as losses.
- Settlements were not tracked, so the strategy could not calibrate or learn.

The intended end state is:

- Positive returns across multiple 15-minute paper-trading windows.
- Verified fills, equity, profit factor, settlement wins/losses, rejection reasons, drawdown, and unresolved positions.
- A verified commit whose message begins with:

  `PROFITABLE: <description of what made it profitable>`

No verified profitability result, runtime output, or valid `PROFITABLE:` commit has been obtained.

### Explicit requested improvements

The user asked to:

1. Avoid buying YES or NO contracts at prices around 80–92 cents.
2. Add price caps and entry bands, approximately avoiding prices above 70 cents or below 30 cents for the relevant side.
3. Require sufficient payoff/risk and edge.
4. Make exits cross the spread aggressively using marketable/taker-style behavior or equivalent escalation.
5. Track whether positions win or…

</details>
- 5cae5999: The enduring objective is to make Mooney, a Kalshi cryptocurrency market-making bot, profitable in paper trading. The user explicitly…

<details><summary>5cae5999 session excerpt</summary>

1. Request and Intent

The enduring objective is to make **Mooney**, a Kalshi cryptocurrency market-making bot, profitable in paper trading. The user explicitly stated:

> “GOAL: Make the strategy PROFITABLE”

The motivation is that the bot reportedly declined from about **$10 to approximately $0.92**. The user identified these causes:

- YES contracts were purchased at **80–92¢**, creating small gains on wins but disproportionately large losses on misses.
- **109 of 141 rejects** were caused by “Per-market exposure limit exceeded.”
- Cash fell from **$3.74 to $0.92** because losses were not cut quickly enough.
- Exit signals fired but exit orders did not fill, leaving positions to settle as losses.
- Settlements, proceeds, wins, and losses were not tracked, preventing accounting and calibration.

The intended end state is a safer, empirically validated strategy that:

- Avoids expensive entries, with a target maximum entry price around **70¢**.
- Uses maker-only entry orders.
- Uses aggressive, spread-crossing exits.
- Checks exposure before generating orders.
- Tracks settlements, proceeds, wins, and losses.
- Uses bounded calibration based on settled outcomes.
- Preserves freshness checks, risk gates, cash accounting, and invariants.
- Demonstrates positive returns over multiple 15-minute paper-trading windows.
- Creates a separate commit whose message begins:
  ```text
  PROFITABLE: <description of what made it profitable>
  ```
  only after consistent positive…

</details>
- c7797fd0: The overarching objective is to make Mooney, a Kalshi cryptocurrency market-making bot, profitable in paper trading. The original…

<details><summary>c7797fd0 session excerpt</summary>

## 1. Request and Intent

### Enduring objective

The overarching objective is to make **Mooney**, a Kalshi cryptocurrency market-making bot, profitable in paper trading. The original motivation was:

> “The bot currently LOSES money. It has gone from $10 to ~$0.92.”

The desired end state is:

- Positive **post-fee** returns across multiple 15-minute paper-trading windows.
- A tested and repeatable profitable strategy baseline.
- A final commit whose message begins with:

```text
PROFITABLE: <description of what made it profitable>
```

That profitability claim and commit must not be made until actual paper-trading evidence demonstrates consistent positive post-fee returns.

### Current sub-task

The work is currently blocked in a verification freeze. A broad ten-feature strategy-change stack is reportedly present on disk, but authoritative runtime verification and repository-state confirmation have not been captured in this session.

The immediate task is to restore command execution or obtain pasted command output, then:

- Inspect the actual repository state.
- Review the complete diff.
- Verify protected files.
- Run compilation, focused tests, the full test suite, and the offline simulation.
- Investigate only concrete failures.
- Avoid adding more strategy features until verification is complete.

### Problems the accumulated changes aim to address

The changes reportedly target:

- Buying YES or NO contracts at unfavorable prices, particularly around 80–92 cents.
-…

</details>
- 65b87d82: The overarching goal is to make Mooney, a Kalshi cryptocurrency market-making bot, safer and profitable in paper trading. The bot…

<details><summary>65b87d82 session excerpt</summary>

## 1. Request and Intent

### Enduring objective

The overarching goal is to make **Mooney**, a Kalshi cryptocurrency market-making bot, safer and profitable in paper trading. The bot previously declined from approximately `$10` to about `$0.92` because it accepted poor risk/reward trades, repeatedly submitted orders after reaching exposure limits, failed to liquidate positions reliably, did not track settlements, and used incomplete signal inputs.

The original rationale that must be preserved is:

> “Fix the risk/reward ratio — Don't buy YES at 80+ cents or NO at 80+ cents. The upside is too small relative to the downside. Add a max price cap (e.g., don't buy above 70 cents or below 30 cents on the respective side).”

> “Fix exit order fills — Exit orders are placed but don't fill. They need to cross the spread aggressively. Consider using market orders (cross the ask) for exits instead of limit orders.”

> “Track settlements — When a market settles, record whether we won or lost. Use this to adjust strategy.”

> “Reduce exposure limit rejects — Don't try to place orders on markets where we already have max exposure. Check before generating the order.”

> “Improve signal quality — The signal engine uses EMA/RSI/volatility but not the official settlement index. Wire in the CF Benchmarks feed if available.”

The intended end state is a tested strategy that:

- Enforces entry price bands and payoff/risk constraints.
- Uses adaptive, aggressive exits that cross the spread.
-…

</details>
- b504b3e2: The overarching objective is to make Mooney, a Kalshi cryptocurrency market-making bot, profitable in paper trading. The user explicitly…

<details><summary>b504b3e2 session excerpt</summary>

## 1. Request and Intent

### Enduring objective

The overarching objective is to make **Mooney**, a Kalshi cryptocurrency market-making bot, profitable in paper trading. The user explicitly stated:

> “GOAL: Make the strategy PROFITABLE”

The motivation is that the bot reportedly declined from approximately **$10 to $0.92**. The user identified several concrete causes:

- YES contracts were bought at **80–92¢**, producing small gains on wins but very large losses on misses.
- **109 of 141 rejects** were attributed to “Per-market exposure limit exceeded.”
- Cash fell from **$3.74 to $0.92** because losses were not cut quickly enough.
- Exit signals were generated, but exit orders did not fill, leaving positions to settle as losses.
- Settlements, proceeds, wins, and losses were not tracked, preventing accurate accounting and strategy calibration.

The intended end state is a safer and empirically validated strategy that:

- Avoids expensive entries, targeting a maximum entry price near **70¢**.
- Uses maker-only entry orders.
- Uses aggressive, spread-crossing exits.
- Checks exposure before generating orders.
- Tracks settlements, proceeds, wins, losses, and realized profit.
- Uses bounded calibration based on settled outcomes.
- Preserves freshness checks, risk gates, cash accounting, and invariants.
- Demonstrates positive returns across multiple 15-minute paper-trading windows.
- Creates a separate commit whose message begins:
  ```text
  PROFITABLE: <description of what…

</details>
- 8252201a: The overarching objective is to make Mooney, a Kalshi cryptocurrency market-making bot, profitable in paper trading. The original…

<details><summary>8252201a session excerpt</summary>

## 1. Request and Intent

### Enduring objective

The overarching objective is to make **Mooney**, a Kalshi cryptocurrency market-making bot, profitable in paper trading. The original motivation was:

> “The bot currently LOSES money. It has gone from $10 to ~$0.92.”

The intended end state is:

- Positive **post-fee** returns across multiple 15-minute paper-trading windows.
- A tested, repeatable profitable strategy baseline.
- A final commit whose message begins with:

```text
PROFITABLE: <description of what made it profitable>
```

That profitability claim and commit must not be made until real paper-trading evidence demonstrates consistent positive post-fee returns.

### Current sub-task

The work is blocked in a verification freeze. A broad ten-feature strategy-change stack is reportedly present on disk, but authoritative runtime verification and repository-state confirmation have not been captured in this session.

The immediate task is to restore command execution or obtain pasted command output, then:

- Inspect the actual repository state.
- Review the complete diff.
- Verify protected files.
- Run compilation, focused tests, the full test suite, and the offline simulation.
- Investigate only concrete failures.
- Avoid adding more strategy features until verification is complete.

The most recent agent role is **Output Reviewer / Next Steps**. The correct response has repeatedly been that there is no new review information until runtime tooling works or the…

</details>
- 9cf4ed46: The overarching objective is to make the Mooney Kalshi crypto market-making bot profitable in paper trading. The motivation is significant…

<details><summary>9cf4ed46 session excerpt</summary>

## 1. Request and Intent

### Enduring objective

The overarching objective is to make the Mooney Kalshi crypto market-making bot profitable in paper trading. The motivation is significant capital loss: the bot reportedly fell from approximately `$10` to about `$0.92`.

The user identified the main causes:

- The bot buys YES contracts at `80–92¢`, creating small gains when correct but very large losses when wrong.
- `109 of 141` rejected orders were caused by “Per-market exposure limit exceeded.”
- Cash declined from `$3.74` to `$0.92`.
- Exit signals were generated but orders did not fill, causing positions to settle at a 100% loss.
- Settlements were not tracked, preventing performance feedback and learning.

The intended end state is:

- Avoid expensive directional bets.
- Improve risk/reward.
- Reduce exposure-limit rejects.
- Make exits cross the spread aggressively.
- Track settlements and realized wins/losses.
- Improve signal quality and calibration.
- Safely complete profitable YES/NO pairs.
- Verify positive performance over multiple 15-minute paper-trading windows.
- Only then create a milestone commit whose message starts with `PROFITABLE:`.

The original requirements included:

> “Fix the risk/reward ratio — Don't buy YES at 80+ cents or NO at 80+ cents.”

> “Fix exit order fills — Exit orders are placed but don't fill. They need to cross the spread aggressively.”

> “Track settlements — When a market settles, record whether we won or lost.”

> “Reduce exposure…

</details>
- f470ca09: The overall objective is to make Mooney, a Kalshi cryptocurrency market-making bot, safer and profitable in paper trading. The bot…

<details><summary>f470ca09 session excerpt</summary>

## 1. Request and Intent

### Enduring objective

The overall objective is to make **Mooney**, a Kalshi cryptocurrency market-making bot, safer and profitable in paper trading. The bot previously declined from approximately `$10` to about `$0.92` because it accepted poor risk/reward trades, repeatedly attempted orders after reaching exposure limits, failed to liquidate positions reliably, did not track settlements, and used incomplete signal inputs.

The original rationale to preserve is:

> “Fix the risk/reward ratio — Don't buy YES at 80+ cents or NO at 80+ cents. The upside is too small relative to the downside. Add a max price cap (e.g., don't buy above 70 cents or below 30 cents on the respective side).”

> “Fix exit order fills — Exit orders are placed but don't fill. They need to cross the spread aggressively. Consider using market orders (cross the ask) for exits instead of limit orders.”

> “Track settlements — When a market settles, record whether we won or lost. Use this to adjust strategy.”

> “Reduce exposure limit rejects — Don't try to place orders on markets where we already have max exposure. Check before generating the order.”

> “Improve signal quality — The signal engine uses EMA/RSI/volatility but not the official settlement index. Wire in the CF Benchmarks feed if available.”

The intended end state is a tested strategy that:

- Enforces entry price bands and payoff/risk constraints.
- Uses adaptive, aggressive exits that cross the spread.
- Filters…

</details>

<!-- related -->
## Related
- [[Devin sessions 2026-09 pt131]]
- [[Devin sessions 2026-09 pt130]]
- [[Devin sessions 2026-09 pt133]]
- [[Mission control]]
- [[Meridian]]
