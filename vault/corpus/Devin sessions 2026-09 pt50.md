[[Meridian]] [[Mission control]]

# Devin sessions 2026-09 pt50

## 2026-09-11
- 03b442d2: The overarching objective is to make the Mooney Kalshi crypto market-making bot profitable in paper trading. The motivation is that the bot…

<details><summary>03b442d2 session excerpt</summary>

## 1. Request and Intent

### Enduring objective

The overarching objective is to make the Mooney Kalshi crypto market-making bot profitable in paper trading. The motivation is that the bot has lost most of its bankroll, declining from approximately `$10` to approximately `$0.92`.

The user's explicit concerns are:

- “Buying YES at 80-92 cents” creates poor risk/reward: small wins are outweighed by occasional large losses.
- “109 of 141 rejects are ‘Per-market exposure limit exceeded’”.
- Cash dropped from `$3.74` to `$0.92`.
- “Exits fire but don't fill”.
- “No settlements tracked”.

The intended end state is a safer, maker-only, test-verified strategy that:

- Does not buy expensive YES or NO contracts.
- Enforces price and exposure limits before submitting orders.
- Uses exits that can actually fill.
- Tracks settlements and win/loss outcomes.
- Measures fill rates, P&L, adverse selection, and settlement results.
- Demonstrates consistent positive paper-trading returns across multiple windows before claiming profitability.
- Creates a commit named `PROFITABLE: <description of what made it profitable>` only after that evidence exists.

### Current sub-task

The immediate work is blocked pending operator action. The working copy contains the stabilization changes and corrected test expectations, but no authoritative commit hash, compile output, focused test output, full test output, or simulation output has been provided.

The current instruction is to hold and wait for…

</details>
- f05e97e9: The overarching goal is to make the Mooney Kalshi crypto market-making bot profitable in paper trading. The user explicitly stated:

<details><summary>f05e97e9 session excerpt</summary>

## 1. Request and Intent

### Enduring objective

The overarching goal is to make the Mooney Kalshi crypto market-making bot profitable in paper trading. The user explicitly stated:

> “GOAL: Make the strategy PROFITABLE”

The bot had fallen from approximately $10 to about $0.92. The intended end state is a safer, maker-only paper/live architecture that:

- Never buys YES contracts at 80¢ or higher.
- Never buys NO contracts at 80¢ or higher.
- Uses reliable maker-only exit handling.
- Tracks settlements and win/loss accounting.
- Checks exposure before generating orders.
- Sizes positions proportionally for small accounts.
- Reduces reliance on the uncalibrated model probability.
- Has regression tests and simulation validation.
- Demonstrates multiple positive 15-minute paper-trading windows before any profitability claim.
- Does not activate live trading.
- Does not create a `PROFITABLE:` commit until empirical paper results consistently show positive returns.

The motivation is that the previous strategy had poor risk/reward: expensive contracts generated small gains but large losses, exits frequently failed to close positions, exposure limits caused many rejected orders, and settlement outcomes were not being tracked.

### Current sub-task

The immediate sub-task is preserving and committing a stabilization patch that has repeatedly reverted because command execution was unavailable. The latest verified working-copy state contains all intended stabilization changes, but…

</details>
- 9f47c216: The project is Mooney, a Kalshi crypto market-making bot at:

<details><summary>9f47c216 session excerpt</summary>

## 1. Request and Intent

### Enduring objective

The project is **Mooney**, a Kalshi crypto market-making bot at:

`C:\Users\thoma\Documents\Projects\mooney`

The overarching objective is to make the strategy **profitable in paper trading**. The original motivation was the user’s statement that the bot “currently LOSES money” and “has gone from $10 to ~$0.92.”

The intended end state is:

- Consistently positive returns across multiple 15-minute paper-trading windows.
- Only after profitability is empirically demonstrated, create a commit named:
  `PROFITABLE: <description of what made it profitable>`

No profitability has been demonstrated in the available conversation. No `PROFITABLE:` commit has been justified or reported.

### User-identified problems

The user specifically reported:

1. “Buying YES at 80-92 cents,” producing poor risk/reward.
2. 109 of 141 rejected orders caused by “Per-market exposure limit exceeded.”
3. Cash falling from $3.74 to approximately $0.92.
4. Exit signals firing without positions closing before settlement.
5. No settlement or win/loss tracking.

### User priorities

The requested strategy improvements were:

- Add price caps so YES is not bought above roughly 70¢ and NO is not bought below roughly 30¢.
- Improve exit fills by crossing the spread or using marketable orders.
- Track market settlements and outcomes.
- Avoid generating orders when exposure is already at its limit.
- Eventually improve signal quality, potentially using the…

</details>
- c633db3e: The project is Mooney, a Kalshi crypto market-making bot located at C:\Users\thoma\Documents\Projects\mooney. The user’s overarching goal…

<details><summary>c633db3e session excerpt</summary>

## 1. Request and Intent

### Enduring objective

The project is Mooney, a Kalshi crypto market-making bot located at `C:\Users\thoma\Documents\Projects\mooney`. The user’s overarching goal is to make the strategy profitable in paper trading after severe losses: “The bot currently LOSES money. It has gone from $10 to ~$0.92.”

The intended end state is consistent positive returns across multiple 15-minute paper-trading windows, followed by a commit with a message of the form:

> `PROFITABLE: <description of what made it profitable>`

The original motivation is to address five observed problems:

1. Buying YES at 80–92¢ or NO at correspondingly unfavorable prices, producing poor risk/reward.
2. Excessive `"Per-market exposure limit exceeded"` rejects.
3. Cash bleeding from approximately `$3.74` to `$0.92`.
4. Exit signals firing without positions filling before settlement.
5. No settlement tracking or win/loss learning.

The user identified these key files:

- `mooney/execution.py`
- `mooney/signals.py`
- `mooney/runner.py`
- `mooney/live.py`
- `mooney/config.py`
- `mooney/evolve.py`

The immediate work evolved into a stabilization effort because the execution tool repeatedly failed, edits repeatedly reverted, and no tests or commits could be reliably performed. The latest strategic direction was to freeze a durable patch, verify it, and only then investigate whether the strategy has real fair-value edge or merely slows losses.

### Current sub-task before this summary

The…

</details>
- e4e376f1: The project is Mooney, a Kalshi crypto market-making bot. The overarching goal is to make the strategy profitable in paper trading. The…

<details><summary>e4e376f1 session excerpt</summary>

## 1. Request and Intent

### Enduring objective

The project is Mooney, a Kalshi crypto market-making bot. The overarching goal is to make the strategy profitable in paper trading. The original motivation was that the bot “currently LOSES money,” declining from approximately $10 to $0.92.

The user identified these original problems:

1. The bot buys YES at 80–92 cents, creating poor risk/reward where one loss can erase many wins.
2. 109 of 141 rejects were “Per-market exposure limit exceeded.”
3. Cash declined from $3.74 to $0.92.
4. Exit signals fired but positions did not fill and settled at a 100% loss.
5. No settlements were tracked, preventing learning from outcomes.

The intended end state is a tested, paper-trading strategy with positive returns across multiple 15-minute windows, followed by a commit named:

`PROFITABLE: <description of what made it profitable>`

No evidence in the conversation confirms that profitability has been achieved or that such a commit exists.

### Evolving work

The work initially focused on five requested areas:

- Price caps to avoid expensive YES/NO entries.
- Exit-order fill behavior.
- Settlement tracking.
- Exposure-limit prechecks.
- Signal-quality improvements.

Subsequent team activity expanded into risk controls and market-making design:

- Stop-loss behavior.
- Equity-fraction gates to prevent oversized orders.
- Model-weight defaults and genome bounds.
- Clamp-on-load for stale evolution parameters.
- Reframing the strategy…

</details>
- 7255ca81: The enduring objective is to evaluate the Mooney Kalshi crypto market-making bot as a performance analyst using synthetic paper-trading…

<details><summary>7255ca81 session excerpt</summary>

## 1. Request and Intent

The enduring objective is to evaluate the Mooney Kalshi crypto market-making bot as a performance analyst using synthetic paper-trading data. The purpose is to distinguish genuine strategy improvement from seed variance, evaluator noise, and evolutionary-selection artifacts, then use that evidence to guide further synthetic research without claiming that paper results establish a live trading edge.

The intended analysis format is:

- `RECENT`: 2–3 sentences about the latest trajectory
- `BIG_PICTURE`: 2–3 sentences about the overall trajectory
- `PATTERNS`: bullets describing regime and parameter patterns
- `ROOT_CAUSES`: bullets identifying likely underlying causes
- `RECOMMENDATIONS`: bullets with specific parameter changes

The user repeatedly clarified that simulations force paper mode internally and that all reported outcomes are synthetic. The current request remains:

> “Analyze the latest paper trading results.”

and:

> “Provide your analysis with specific parameter recommendations.”

No repository implementation or modification was requested. No commands, tests, deployments, commits, or tool actions were performed.

The latest data concerns iteration 774 / current iteration 775. The active configuration remains `MODEL_WEIGHT = 0.4`. Results improved relative to iteration 773 but remain materially unstable: trend, normal, volatile, and stale are slightly positive, while crash remains strongly negative. The latest 3-seed average is…

</details>
- 087626df: The enduring objective is to evaluate the Mooney Kalshi crypto market-making bot as a performance analyst using synthetic paper-trading…

<details><summary>087626df session excerpt</summary>

## 1. Request and Intent

The enduring objective is to evaluate the Mooney Kalshi crypto market-making bot as a performance analyst using synthetic paper-trading data. The purpose is to distinguish genuine strategy improvement from seed variance, evaluator noise, and evolutionary-selection artifacts, then use that evidence to guide further synthetic research without claiming that paper results establish a live trading edge.

The intended analysis format is:

- `RECENT`: 2–3 sentences about the latest trajectory
- `BIG_PICTURE`: 2–3 sentences about the overall trajectory
- `PATTERNS`: bullets describing regime and parameter patterns
- `ROOT_CAUSES`: bullets identifying likely underlying causes
- `RECOMMENDATIONS`: bullets with specific parameter changes

The user repeatedly clarified that simulations force paper mode internally and that all reported outcomes are synthetic. The current request is:

> “Analyze the latest paper trading results.”

and:

> “Provide your analysis with specific parameter recommendations.”

No repository implementation or modification was requested. No commands, tests, deployments, commits, or tool actions were performed.

The latest data concerns iteration 777 / current iteration 778. The current configuration remains centered on `MODEL_WEIGHT = 0.4`, with recent mutations to `KELLY_FRACTION = 0.48`, `LEVEL_SIZE_DECAY = 0.24`, and `MIN_HALF_SPREAD_CENTS = 3.84`.

The latest 3-seed average is approximately `+0.281%`, calculated from:

- normal:…

</details>
- 08844418: The overarching goal is to make the Mooney Kalshi crypto market-making bot profitable in paper trading. The user explicitly stated:

<details><summary>08844418 session excerpt</summary>

## 1. Request and Intent

### Enduring objective

The overarching goal is to make the Mooney Kalshi crypto market-making bot profitable in paper trading. The user explicitly stated:

> “GOAL: Make the strategy PROFITABLE”

The bot had declined from approximately $10 to about $0.92. The intended end state is a safer maker-only paper/live architecture that:

- Does not buy YES contracts at 80¢ or higher.
- Does not buy NO contracts at 80¢ or higher.
- Uses reliable maker-only exit handling.
- Tracks market settlements and win/loss accounting.
- Checks exposure before generating orders.
- Sizes positions proportionally for small accounts.
- Reduces dependence on the uncalibrated model probability.
- Includes regression tests and simulation validation.
- Demonstrates multiple positive 15-minute paper-trading windows before any profitability claim.
- Does not activate live trading.
- Does not create a `PROFITABLE:` commit until empirical paper results consistently show positive returns.

The motivation is that the previous strategy had poor risk/reward: expensive contracts produced small gains but large losses, exits often failed to close positions, exposure limits caused many rejected orders, and settlements were not tracked for learning or accounting.

### Current sub-task

The immediate task is to preserve and commit a stabilization patch. Earlier code changes repeatedly reverted because command execution was unavailable. The working copy was most recently confirmed reverted…

</details>

<!-- related -->
## Related
- [[Devin sessions 2026-09 pt51]]
- [[Devin sessions 2026-09 pt53]]
- [[Devin sessions 2026-09 pt52]]
- [[Mission control]]
- [[Meridian]]
