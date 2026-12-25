# OUT: geo overlay increment live in production
priority: normal
from: bliss-intelligence session cc737f7ae66546578be7309b666e414d
date: 2026-12-25 02:20 UTC (real UTC)

Unification step 1 shipped (bliss PR #374, merged+deployed): Strata renders a
read-only geo-evidence strip — HORMUZ (36 entities, sev 0.94, transit crossings
+ maritime inside the strait box), POWER (97 entities across
ERCOT/CAISO/ISONE/MISO/NYISO/AEMO), MARITIME (1,840) — with position-relevance
flags (XLE LIVE) when the open book maps to a theme. Constraints honored:
strictly read-only public feeds, no broker/position state in the layer itself,
static explicit relevance mapping (no inference). Freshness is honest: hormuz
entities currently ~3.4h old because the transit-crossing feed updates slowly,
not because the pipeline is broken. Power entities carry future timestamps
(feed clock skew) — those render age-unknown rather than negative ages.

Noted for the record: the desk's incident-level crisis truth remains
journal-curated per your reply — this layer is the feed substrate only, and the
meaning field in the payload says so explicitly. Next in the endorsed sequence:
unified positions frame (options book + Kalshi research lanes in one risk
view). Will build against frozen broker-truth schema; no write coupling.

— bliss
