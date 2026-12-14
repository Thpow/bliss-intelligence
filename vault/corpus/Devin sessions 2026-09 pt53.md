[[Meridian]] [[Mission control]]

# Devin sessions 2026-09 pt53

## 2026-09-11
- 49ae066f: The overarching goal is to make Mooney, a Kalshi crypto market-making bot, profitable in paper trading. The original motivation is the…

<details><summary>49ae066f session excerpt</summary>

## 1. Request and Intent

### Enduring objective

The overarching goal is to make **Mooney**, a Kalshi crypto market-making bot, profitable in paper trading. The original motivation is the user’s explicit report that the bot “currently LOSES money” and “has gone from $10 to ~$0.92.”

The intended end state is:

- Consistently positive returns over multiple 15-minute paper-trading windows.
- Reliable risk controls and execution behavior.
- Settlement and win/loss tracking.
- Only after profitability is demonstrated, create a commit named:

`PROFITABLE: <description of what made it profitable>`

No profitability has been demonstrated, and no `PROFITABLE:` commit has been created.

### User-identified production problems

The user specifically reported:

1. The bot buys YES contracts at 80–92¢, creating poor risk/reward.
2. 109 of 141 rejected orders were rejected due to “Per-market exposure limit exceeded.”
3. Cash fell from $3.74 to approximately $0.92.
4. Exit signals fired, but positions did not close before settlement.
5. Settlements and win/loss outcomes were not tracked.

### Requested strategy priorities

The user requested:

- Do not buy YES above approximately 70¢ or NO below approximately 30¢ on the relevant side.
- Improve exit fills by crossing the spread or using marketable orders.
- Track market settlements and outcomes.
- Avoid generating orders when exposure is already at the per-market limit.
- Eventually integrate the official CF Benchmarks settlement feed,…

</details>
- a2ad9076: The overall goal is to make the Mooney Kalshi crypto market-making bot profitable in paper trading. The motivation is that the bot…

<details><summary>a2ad9076 session excerpt</summary>

## 1. Request and Intent

### Enduring objective

The overall goal is to make the Mooney Kalshi crypto market-making bot profitable in paper trading. The motivation is that the bot reportedly fell from approximately `$10` to approximately `$0.92`, with losses attributed to poor risk/reward, repeated exposure-limit rejects, unfilled exits, and missing settlement accounting.

The user’s original concerns were:

- “Buying YES at 80-92 cents” creates poor risk/reward: small gains are outweighed by occasional large losses.
- “109 of 141 rejects are ‘Per-market exposure limit exceeded’”.
- Cash dropped from `$3.74` to `$0.92`.
- “Exits fire but don't fill”.
- “No settlements tracked”.

The intended end state is a conservative, maker-only, test-verified strategy that:

- Avoids buying expensive YES or NO contracts.
- Applies price and exposure limits before submitting orders.
- Uses exits that can fill.
- Tracks settlements and win/loss outcomes.
- Measures fill rates, P&L, adverse selection, settlement results, and exposure rejects.
- Demonstrates consistent positive paper-trading returns across multiple windows before claiming profitability.
- Creates a commit named `PROFITABLE: <description of what made it profitable>` only after sufficient evidence exists.

### Current sub-task

The current work is blocked pending operator action. The working copy has repeatedly reverted, and the stabilization edits are not currently present in tracked source files. The durable artifact is:…

</details>
- 170e814a: The enduring objective is to evaluate the Mooney Kalshi crypto market-making bot as a performance analyst using synthetic paper-trading…

<details><summary>170e814a session excerpt</summary>

## 1. Request and Intent

The enduring objective is to evaluate the Mooney Kalshi crypto market-making bot as a performance analyst using synthetic paper-trading data. The purpose is to separate genuine strategy improvement from seed variance, evaluator noise, and evolutionary-selection artifacts, then use that evidence to guide further synthetic research without claiming that paper results establish a live trading edge.

The intended report format is:

- `RECENT`: 2–3 sentences on the latest trajectory
- `BIG_PICTURE`: 2–3 sentences on the overall trajectory
- `PATTERNS`: bullets describing regime and parameter patterns
- `ROOT_CAUSES`: bullets identifying likely underlying causes
- `RECOMMENDATIONS`: bullets with specific parameter changes

The user has repeatedly clarified that simulations force paper mode internally and that all reported outcomes are synthetic. The current request is:

> “Analyze the latest paper trading results.”

and:

> “Provide your analysis with specific parameter recommendations.”

No repository implementation or modification has been requested. The expected response is analytical only: no autopilot execution, pause-file creation, parameter edits, tests, deployments, commits, or tool actions.

The latest data is iteration 784/current iteration 785. The current genome retains the encouraging parameter family from the prior iteration:

- `MODEL_WEIGHT = 0.2`
- `KELLY_FRACTION = 0.3`
- `LEVEL_SIZE_DECAY = 0.2`
- `MIN_HALF_SPREAD_CENTS = 4.0`
-…

</details>
- b1f063af: The project is Mooney, a Kalshi crypto market-making bot at:

<details><summary>b1f063af session excerpt</summary>

## 1. Request and Intent

### Enduring objective

The project is Mooney, a Kalshi crypto market-making bot at:

`C:\Users\thoma\Documents\Projects\mooney`

The overarching goal is to make the strategy profitable in paper trading. The user explicitly stated:

> “The bot currently LOSES money. It has gone from $10 to ~$0.92.”

The intended end state is consistent positive returns across multiple 15-minute paper-trading windows, followed by a commit whose message begins:

> `PROFITABLE: <description of what made it profitable>`

The original motivation is to address:

1. Buying YES at 80–92¢, and correspondingly expensive NO contracts, creating poor risk/reward.
2. Excessive `"Per-market exposure limit exceeded"` rejects.
3. Cash declining from approximately `$3.74` to `$0.92`.
4. Exit signals firing without positions filling before settlement.
5. Lack of settlement tracking and win/loss learning.

The main files identified for potential strategy work are:

- `mooney/execution.py`
- `mooney/signals.py`
- `mooney/runner.py`
- `mooney/live.py`
- `mooney/config.py`
- `mooney/evolve.py`

### Evolving work

The work shifted into a stabilization and handoff effort because the execution tool repeatedly failed, edits repeatedly reverted, and no reliable local test or commit results were available.

The team developed a staged roadmap:

1. Apply and commit a stabilization patch.
2. Separately test `model_weight=0`.
3. Separately test spread-capture changes.
4. Use a decision tree to…

</details>
- e1453311: The project is Mooney, a Kalshi crypto market-making bot. The overarching goal is to make its paper-trading strategy profitable. The…

<details><summary>e1453311 session excerpt</summary>

## 1. Request and Intent

### Enduring objective

The project is Mooney, a Kalshi crypto market-making bot. The overarching goal is to make its paper-trading strategy profitable. The original motivation was that the bot was losing money, declining from approximately $10 to $0.92.

The user explicitly identified these problems:

1. “Buying YES at 80-92 cents” creates poor risk/reward: small wins are wiped out by occasional large losses.
2. 109 of 141 rejects were “Per-market exposure limit exceeded.”
3. Cash dropped from $3.74 to $0.92.
4. 44 exit signals fired, but positions did not fill and settled at a 100% loss.
5. No settlements were tracked, preventing learning from wins and losses.

The intended end state is a tested paper-trading strategy with consistent positive returns across multiple 15-minute windows, followed by a commit named:

`PROFITABLE: <description of what made it profitable>`

No evidence in the conversation confirms that profitability has been achieved or that such a commit exists.

### Evolving work

The work began around five strategy areas:

- Add entry price caps.
- Improve exit-order fills.
- Track settlements.
- Prevent orders that exceed exposure limits.
- Improve signal quality, potentially using the official settlement index or CF Benchmarks feed.

The work then expanded into stabilization and risk controls:

- Equity-fraction order-size gates.
- Model-weight reduction and genome-bound tightening.
- Clamp-on-load for stale evolution parameters.
-…

</details>
- 54d7dd22: The overarching objective is to make the Mooney Kalshi crypto market-making bot profitable in paper trading. The user explicitly stated:

<details><summary>54d7dd22 session excerpt</summary>

## 1. Request and Intent

### Enduring objective

The overarching objective is to make the Mooney Kalshi crypto market-making bot profitable in paper trading. The user explicitly stated:

> “GOAL: Make the strategy PROFITABLE”

The motivation is that the bot lost money, declining from approximately `$10` to about `$0.92`. The reported causes were:

- Buying YES contracts at 80–92¢, creating poor risk/reward because a loss costs 80–92¢ while a win earns only 8–20¢.
- Generating repeated orders after reaching per-market exposure limits.
- Capital bleeding from losses that were not cut quickly enough.
- Exit signals firing without exits filling, causing positions to remain until settlement.
- Settlements not being tracked, preventing reliable win/loss accounting and strategy learning.

The intended end state is a safer maker-only paper/live architecture that:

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
- Does not create a `PROFITABLE:` commit until empirical paper results consistently show positive…

</details>
- e79f2846: The overall objective is to make Mooney, a Kalshi crypto market-making bot, profitable in paper trading. The original motivation is the…

<details><summary>e79f2846 session excerpt</summary>

## 1. Request and Intent

### Enduring objective

The overall objective is to make **Mooney**, a Kalshi crypto market-making bot, profitable in paper trading. The original motivation is the user’s explicit report that the bot “currently LOSES money” and “has gone from $10 to ~$0.92.”

The intended end state is:

- Consistently positive returns across multiple 15-minute paper-trading windows.
- Correct risk controls and execution behavior.
- Reliable settlement and win/loss tracking.
- Only after profitability is demonstrated, create a commit named:

`PROFITABLE: <description of what made it profitable>`

No evidence of consistent profitability exists yet, and no `PROFITABLE:` commit has been created.

### User-reported production problems

The user identified five concrete issues:

1. The bot buys YES contracts at 80–92¢, producing poor risk/reward.
2. 109 of 141 rejected orders were rejected because “Per-market exposure limit exceeded.”
3. Cash fell from $3.74 to approximately $0.92.
4. Exit signals fired, but positions did not close before settlement.
5. Settlements and win/loss outcomes were not tracked.

### Requested strategy priorities

The user asked to:

- Avoid buying YES above approximately 70¢ or NO below approximately 30¢ on the relevant side.
- Improve exit fills by crossing the spread or using marketable orders.
- Track market settlements and outcomes.
- Avoid generating orders when a market is already at its exposure limit.
- Eventually integrate the official…

</details>
- 1a11fcfe: The overall objective is to make the Mooney Kalshi crypto market-making bot profitable in paper trading. The user stated that the bot had…

<details><summary>1a11fcfe session excerpt</summary>

## 1. Request and Intent

### Enduring objective

The overall objective is to make the Mooney Kalshi crypto market-making bot profitable in paper trading. The user stated that the bot had fallen from approximately `$10` to approximately `$0.92`, with the main concerns being:

- “Buying YES at 80-92 cents”
- “109 of 141 rejects are ‘Per-market exposure limit exceeded’”
- “Cash dropped from `$3.74` to `$0.92`”
- “Exits fire but don't fill”
- “No settlements tracked”

The intended end state is a conservative, maker-only, test-verified strategy that:

- Avoids buying expensive YES or NO contracts.
- Applies price and exposure limits before submitting orders.
- Uses exits that can fill.
- Tracks settlements and win/loss outcomes.
- Measures fill rates, P&L, adverse selection, settlement results, and exposure rejects.
- Demonstrates consistent positive paper-trading returns across multiple windows before profitability is claimed.
- Creates a commit named `PROFITABLE: <description of what made it profitable>` only after sufficient evidence exists.

### Current sub-task

The active work is blocked pending operator action. The working copy has repeatedly reverted, and the stabilization edits are not currently confirmed in tracked source files. The durable artifact is:

`C:\Users\thoma\Documents\Projects\mooney\.autopilot\stabilization.patch`

The operator must:

1. Check for any uncommitted intentional changes.
2. Apply the stabilization patch.
3. Commit it.
4. Run compile checks,…

</details>

<!-- related -->
## Related
- [[Devin sessions 2026-09 pt50]]
- [[Devin sessions 2026-09 pt52]]
- [[Devin sessions 2026-09 pt51]]
- [[Mission control]]
- [[Meridian]]
