# Private remote access (M4.12)

The cockpit is not exposed directly. The optional `remote` compose profile runs a Cloudflare Tunnel connector with outbound-only connectivity, while Cloudflare Access provides SSO and a signed `Cf-Access-Jwt-Assertion` for every request. Bliss verifies that JWT against Cloudflare's published Access keys, issuer, expiry, and the configured application audience before serving the remote hostname.

## Configure Cloudflare

1. In Cloudflare Zero Trust, create a tunnel and copy its connector token into the secrets manager as `CLOUDFLARE_TUNNEL_TOKEN`.
2. Add a public hostname such as `meridian.example.com` and point its service at `http://bliss-server:4317`. Do not map any other path or port.
3. Create an Access application for exactly that hostname. Require the intended SSO identity provider/group. Copy the application AUD tag.
4. Keep the host-bound ports loopback-only; the tunnel must be the only remote path.

## Configure Bliss

Inject secrets and set:

```bash
MERIDIAN_REMOTE_HOST=meridian.example.com
CLOUDFLARE_ACCESS_TEAM_DOMAIN=your-team.cloudflareaccess.com
CLOUDFLARE_ACCESS_AUDIENCE=<application-aud-tag>
MERIDIAN_REMOTE_OPERATOR_EMAILS=operator@example.com
```

`CLOUDFLARE_TUNNEL_TOKEN` must be non-empty when the remote profile is enabled; without it cloudflared cannot connect. Then start:

```bash
COMPOSE_PROFILES=remote ./infra/stack.sh
```

`MERIDIAN_REMOTE_OPERATOR_EMAILS` is a comma-separated allowlist. Remote users are read-only by default: they can load cockpits and use non-mutating query/trace actions. Only allowlisted remote operators can file or decide approvals; decisions are sealed with `remote:<email>` provenance. Source activation, job creation, steering, cancellation, cost imports, and every other mutation return 403 through the remote hostname.

## Verification

- Unauthenticated browser access must be stopped by Cloudflare Access.
- A direct origin request for the remote hostname without a valid Access JWT returns 403.
- A valid non-operator can read but receives 403 for mutations.
- A valid operator can file/decide approvals, and the approval card/corpus entry records the remote email.
- Re-run `node tools/security-checklist.mjs --output runtime/security-checklist.json` after deployment.

If Cloudflare Access keys cannot be fetched or the JWT is missing/expired/wrong audience, Bliss fails closed with 403.
