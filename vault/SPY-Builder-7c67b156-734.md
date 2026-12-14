# Builder / SPY

[[Meridian]] [[atlas-api]] [[Mission control]] [[SPY-Research-bea63e89-bd5]] [[Devin sessions 2026-09 pt94]] [[order_checks_error()]]

Advance outlet "Catalyst Atlas" (embeddable map, $29/mo, target MRR $348). Evidence: 36 located events / 218 unmapped headlines. Gate: 2 analysts renew after one dated refresh. Produce the next concrete artifact or validation step.

**Scoped artifact:** Catalyst Atlas embeddable preview — a static map rendering the 36 located events, packaged behind one iframe route, with one dated refresh for analyst evaluation. No trading inference or live decisions.
**Files**
- `outlets/catalyst-atlas/index.html` — embeddable map shell
- `outlets/catalyst-atlas/client.mjs` — point rendering, filters, severity/date tooltips
- `outlets/catalyst-atlas/events/2026-12-13.json` — normalized located-event snapshot
- `outlets.mjs` — add `/embed/catalyst-atlas`
- `scripts/verify-catalyst-atlas.mjs` — local schema/render validation
**Interfaces**
```ts
AtlasEvent = {
  id: string
  title: string
  kind: string
  severity: number
  coords: [lon: number, lat: number]
  city?: string
  theme?: string
  source?: string
  date: string
}
```
Embed:
```html
<iframe src="/embed/catalyst-atlas" width="720" height="480"></iframe>
```
**Verification:** `node scripts/verify-catalyst-atlas.mjs` validates exactly 36 events, rejects invalid coordinates/dates, boots the local server, and confirms the iframe HTML and event markers render.
