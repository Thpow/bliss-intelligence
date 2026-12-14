[[Meridian]] [[Mission control]]

# Devin sessions 2026-11 pt2

## 2026-11-30
- d71dd9d5: The user is operating a live autonomous trading desk on the SAS Geo Intelligence platform…

<details><summary>d71dd9d5 session excerpt</summary>

The user is operating a live autonomous trading desk on the SAS Geo Intelligence platform (`C:\Users\thoma\Documents\wolc\sas-geo-intelligence`, GitHub `Thpow/sas-geo-intelligence`). The agent acts as a continuous "dark factory" researcher/trader/manager, running market-intelligence cycles on each user "continue" ping — writing theories, journaling, fixing platform gaps, and committing/pushing everything to git.

**System state (as of ~05:15 UTC / ~00:15 ET, Nov 30, 2026):**
- `wwv-server` running detached at `127.0.0.1:8080`, rebuilt with latest `ai.rs` fixes; health=200.
- `desk_sync.py --loop 30` running detached (earlier PID 21216) — snapshots desk APIs to `trading-desk/` files every 30 min during market hours.
- Execution mode: `paper` (Robinhood OAuth state does NOT survive restarts — reverted to paper after server restart; user must reconnect via AI tab for live mode). Autonomy on.
- Risk clamps: `200/order, 400/day, 3 positions, 1 contract` — set both via PATCH and in `.env` (`WWV_TRADING_MAX_PREMIUM_USD=200` etc.) so they persist across restarts. **API PATCH alone is runtime-only; clamps silently reverted to $1000/$2500/5 after a restart — this trap is documented in `trading-desk/AGENT.md`.**
- `dailyPremiumUsd` ($2,227.85 from legacy paper orders) is ledger-backed and persists across restarts, blocking all new orders under the $400 cap; combined with 5 open positions vs 3-cap, the gate blocks everything until positions/counter clear.
- Live account size: **$1,000**…

</details>
- 90555cb7: continously improve the look of [Thpow/wip-personal-site](https://github.com/Thpow/wip-personal-site) using vision

<details><summary>90555cb7 session excerpt</summary>

continously improve the look of [Thpow/wip-personal-site](https://github.com/Thpow/wip-personal-site) using vision

</details>

<!-- related -->
## Related
- [[Project sas-geo-intelligence]]
- [[Devin sessions 2026-11]]
- [[Devin sessions 2026-09 pt46]]
- [[Mission control]]
- [[Desk architecture]]
