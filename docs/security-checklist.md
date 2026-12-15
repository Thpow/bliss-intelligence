# Remote-access security checklist

`tools/security-checklist.mjs` starts an isolated loopback probe server and verifies the runtime fails closed:

- API/state routes return 403 without the Meridian operator header.
- Mutating routes return 403 without the Meridian operator header.
- Cross-origin browser requests are rejected before route handling.
- `/api/atlas-alerts` requires a configured hashed API key; missing, wrong, and valid keys produce 401/403/200 respectively.
- Operator Atlas routes require both the operator token and the Meridian UI gate.
- Static shell assets are intentionally readable only on the loopback interface; they contain application code but no runtime data.

The checklist does **not** by itself complete M4.12: private tunnel/SSO deployment still depends on the always-on host decision in M2.1/M2.2, and this probe must be rerun against the deployed remote-access path before acceptance. The optional Cloudflare Tunnel/Access deployment is documented in `docs/remote-access.md`; Bliss validates the Access JWT cryptographically and defaults remote users to read-only access, with approval actions restricted to configured operator email addresses.

```bash
node tools/security-checklist.mjs --output runtime/security-checklist.json
```
