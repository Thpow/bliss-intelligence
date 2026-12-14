[[Meridian]] [[Mission control]]

# Devin sessions 2026-09 pt112

## 2026-09-12
- b7c62855: The project is Mooney, a Kalshi crypto market-making bot at:

<details><summary>b7c62855 session excerpt</summary>

## 1. Request and Intent

### Enduring objective

The project is **Mooney**, a Kalshi crypto market-making bot at:

`C:\Users\thoma\Documents\Projects\mooney`

The overarching objective is to make the strategy profitable in paper trading. The user’s motivation is the bot’s severe capital loss:

- “Buying YES at 80-92 cents”
- “109 of 141 rejects are ‘Per-market exposure limit exceeded’”
- Cash falling from `$3.74` to `$0.92`
- Exit signals firing without fills, leaving positions to settle as losses
- Settlements not being tracked, preventing learning and calibration

The intended end-state is:

- Positive returns across multiple 15-minute paper-trading windows.
- Verified accounting, fills, exits, settlements, rejection reasons, drawdown, profit factor, and unresolved positions.
- A commit whose message begins with:

  `PROFITABLE: <description of what made it profitable>`

No direct runtime evidence of profitability has been obtained, and no verified `PROFITABLE:` commit exists.

### Current sub-task

The accumulated profitability-fix stack is frozen and must be release-gated before additional strategy work:

1. Compile the repository.
2. Run focused execution and runner tests.
3. Run the complete test suite.
4. Inspect Git status and diff.
5. Verify protected files were not changed.
6. Commit only after successful verification.
7. Run the four-window paper simulation.
8. Evaluate fills, equity, profit factor, settlements, rejection reasons, drawdown, and unresolved…

</details>
- 39ab0ad2: The project is Mooney, a Kalshi cryptocurrency market-making bot located at:

<details><summary>39ab0ad2 session excerpt</summary>

## 1. Request and Intent

### Enduring objective

The project is **Mooney**, a Kalshi cryptocurrency market-making bot located at:

`C:\Users\thoma\Documents\Projects\mooney`

The overarching goal is to make the strategy profitable in paper trading. The bot previously declined from approximately `$10` to about `$0.92`, driven by:

- Buying YES or NO contracts at prices around 80–92¢, creating poor risk/reward.
- Repeatedly exceeding per-market exposure limits.
- Continuing to lose cash without sufficiently effective exits.
- Generating exit signals whose orders did not fill, allowing positions to settle at a total loss.
- Not recording settlement outcomes or using them to improve the strategy.

The original motivation and requested changes were:

> “Fix the risk/reward ratio — Don't buy YES at 80+ cents or NO at 80+ cents. The upside is too small relative to the downside. Add a max price cap (e.g., don't buy above 70 cents or below 30 cents on the respective side).”

> “Fix exit order fills — Exit orders are placed but don't fill. They need to cross the spread aggressively. Consider using market orders (cross the ask) for exits instead of limit orders.”

> “Track settlements — When a market settles, record whether we won or lost. Use this to adjust strategy.”

> “Reduce exposure limit rejects — Don't try to place orders on markets where we already have max exposure. Check before generating the order.”

> “Improve signal quality — The signal engine uses EMA/RSI/volatility but…

</details>
- 27b37bba: The project is Mooney, a Kalshi crypto market-making bot. The overarching goal, stated by the user, is:

<details><summary>27b37bba session excerpt</summary>

## 1. Request and Intent

### Enduring objective

The project is Mooney, a Kalshi crypto market-making bot. The overarching goal, stated by the user, is:

> “GOAL: Make the strategy PROFITABLE”

The motivation is that the bot was losing money in paper trading, declining from approximately `$10` to about `$0.92`. The user identified these primary problems:

1. Buying YES/NO contracts at poor risk/reward prices, especially 80–92 cents.
2. Excessive “Per-market exposure limit exceeded” rejects.
3. Slow cash bleed and insufficient loss control.
4. Exit signals firing without fills, leaving positions to settle at a 100% loss.
5. Settlements not being tracked, preventing learning from outcomes.

The intended end-state is a strategy with safer entry pricing, better exit fills, reduced reject churn, settlement tracking/calibration, and eventually demonstrated positive paper-trading returns. A `PROFITABLE:` commit is reserved for actual consistent positive returns across multiple 15-minute windows, not merely passing tests.

### Request evolution

The work began with a role instruction to act as Agent 1 / code writer: implement focused changes, run tests and compile checks, avoid unrelated edits, and report using:

```text
RESULT:
- Status: ...
- Changed: ...
- Issues: ...
```

The first concrete task was to verify and commit `#GATE-001`, which adds a minimum time-to-settlement safety gate for new entries. The expected behavior:

- `Settings.min_entry_seconds_to_settle` must be at…

</details>
- a8ea374d: The overarching goal is to make Mooney, a Kalshi cryptocurrency market-making bot, profitable in paper trading. The motivation is that the…

<details><summary>a8ea374d session excerpt</summary>

## 1. Request and Intent

### Enduring objective

The overarching goal is to make **Mooney**, a Kalshi cryptocurrency market-making bot, profitable in paper trading. The motivation is that the bankroll declined from approximately **$10 to approximately $0.92**.

The user identified these causes:

- “Buying YES at 80-92 cents” creates poor risk/reward: small gains when correct but large losses when wrong.
- **109 of 141 rejected orders** were caused by per-market exposure limits.
- Cash declined from **$3.74 to $0.92**.
- Exit signals fired, but positions often failed to close before settlement.
- Settlements were not tracked, preventing calibration and learning.

The intended end state is a safer strategy that:

- Avoids expensive entries, approximately above **70¢**.
- Preserves maker-only entry behavior.
- Uses aggressive spread-crossing exits.
- Performs exposure checks before generating orders.
- Tracks settlements and applies bounded calibration.
- Preserves freshness checks, safety gates, cash accounting, and invariants.
- Demonstrates positive returns over multiple 15-minute paper-trading windows.
- Creates a separate commit beginning with:
  `PROFITABLE: <description of what made it profitable>`
  only after consistent positive paper-trading results.

### Current sub-task

The work is currently in a **runtime verification and consolidation phase** for a previously implemented profitability stack. No additional strategy features should be added until authoritative…

</details>
- c23c7714: The overall objective is to make the Mooney Kalshi crypto market-making bot profitable in paper trading. The motivation is substantial…

<details><summary>c23c7714 session excerpt</summary>

## 1. Request and Intent

### Enduring objective

The overall objective is to make the Mooney Kalshi crypto market-making bot profitable in paper trading. The motivation is substantial capital loss: the bot declined from approximately `$10` to about `$0.92`.

The user specifically identified these causes:

- “Buying YES at 80-92 cents” creates poor risk/reward: modest gains when correct but very large losses when wrong.
- `109 of 141` rejected orders were caused by “Per-market exposure limit exceeded.”
- Cash fell from `$3.74` to `$0.92`.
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
- c8b54283: The overarching objective is to make Mooney, a Kalshi cryptocurrency market-making bot, profitable in paper trading. The original…

<details><summary>c8b54283 session excerpt</summary>

## 1. Request and Intent

### Enduring objective

The overarching objective is to make **Mooney**, a Kalshi cryptocurrency market-making bot, profitable in paper trading. The original motivation was:

> “The bot currently LOSES money. It has gone from $10 to ~$0.92.”

The intended end state is:

- Positive post-fee returns across multiple 15-minute paper-trading windows.
- A tested, repeatable profitable strategy baseline.
- A final commit named:

> `PROFITABLE: <description of what made it profitable>`

That commit must not be created until profitability has genuinely been demonstrated. No verified profitability has been established.

### Current sub-task

The current work is verification of a large accumulated strategy-change stack. Static review indicates that the changes address the reported loss mechanisms, but compilation, tests, simulation, complete Git diff review, and committing remain incomplete because command execution is repeatedly failing at the permission/connection layer.

Latest known state:

- The repository is at `C:\Users\thoma\Documents\Projects\mooney`.
- `master` still points to commit `9d19aec9971aa7dec2bd2153222d74b783ffceef`.
- The profitability-oriented changes are believed to remain uncommitted on disk.
- No trustworthy compile, test, simulation, Git status, or diff output has been obtained.
- No verified paper-trading profitability exists.
- A session restart or operator-provided command output is required before verification can continue.

## 2.…

</details>
- 40ac7c65: The project is Mooney, a Kalshi crypto market-making bot located at:

<details><summary>40ac7c65 session excerpt</summary>

## 1. Request and Intent

### Enduring objective

The project is **Mooney**, a Kalshi crypto market-making bot located at:

`C:\Users\thoma\Documents\Projects\mooney`

The overarching objective is to make the strategy profitable in paper trading. The motivation is significant capital loss: the bot reportedly fell from approximately `$10` to `~$0.92`. The user identified these causes:

- Buying YES/NO contracts around 80–92¢ creates poor risk/reward.
- A single losing contract can erase many small wins.
- The bot repeatedly submits orders after reaching per-market exposure limits.
- Losses are not controlled quickly enough.
- Exit orders are signaled but frequently fail to fill before settlement.
- Settlements are not reliably tracked, preventing outcome learning.

The intended end state is:

> “When paper trading shows consistent positive returns across multiple 15-minute windows, make a commit with message "PROFITABLE: <description of what made it profitable>" to mark the split between unprofitable and profitable versions.”

There is no verified `PROFITABLE:` commit, no runtime profitability evidence, and no confirmed consistently positive paper-trading windows.

### Current sub-task

A ten-part profitability stack was implemented and statically reviewed, but remains unverified at runtime and uncommitted. The immediate task is verification and repository inspection, not additional strategy design.

Required sequence:

1. Restore command execution access or obtain manually…

</details>
- 0fadbb1c: The project is Mooney, a Kalshi cryptocurrency market-making bot at:

<details><summary>0fadbb1c session excerpt</summary>

## 1. Request and Intent

### Enduring objective

The project is **Mooney**, a Kalshi cryptocurrency market-making bot at:

`C:\Users\thoma\Documents\Projects\mooney`

The overarching goal is to make the strategy profitable in paper trading. The bot previously fell from approximately `$10` to about `$0.92`, primarily because it:

- Bought YES contracts around 80–92¢, producing poor risk/reward.
- Repeatedly exceeded per-market exposure limits.
- Continued losing cash without effective exits.
- Generated exits that did not fill, allowing positions to settle at a total loss.
- Did not record settlements or use outcomes for learning.

The original user rationale and requested changes were:

> “Fix the risk/reward ratio — Don't buy YES at 80+ cents or NO at 80+ cents. The upside is too small relative to the downside. Add a max price cap (e.g., don't buy above 70 cents or below 30 cents on the respective side).”

> “Fix exit order fills — Exit orders are placed but don't fill. They need to cross the spread aggressively. Consider using market orders (cross the ask) for exits instead of limit orders.”

> “Track settlements — When a market settles, record whether we won or lost. Use this to adjust strategy.”

> “Reduce exposure limit rejects — Don't try to place orders on markets where we already have max exposure. Check before generating the order.”

> “Improve signal quality — The signal engine uses EMA/RSI/volatility but not the official settlement index. Wire in the CF…

</details>

<!-- related -->
## Related
- [[Devin sessions 2026-09 pt114]]
- [[Devin sessions 2026-09 pt121]]
- [[Devin sessions 2026-09 pt124]]
- [[Mission control]]
- [[Meridian]]
