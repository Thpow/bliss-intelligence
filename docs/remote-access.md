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

Executable fail-closed evidence runs locally without secrets and without activating any tunnel:

```bash
node tools/verify-remote-access.mjs
cat runtime/m4-12-remote-access-evidence.json
```

The harness spawns the real `server.mjs` as a child process configured with a harness remote host, team domain, audience, and operator allowlist. Ephemeral RSA keys are generated per run; only the public JWK reaches the server through a test-only `--import` preload (`tools/test-access-cert-stub.mjs`) that intercepts the Access certs fetch, so positive-path JWT verification exercises the real cryptographic signature/issuer/audience/expiry checks. Real HTTP probes then prove: loopback traffic is unaffected; missing, malformed, tampered, expired, wrong-audience, wrong-issuer, unknown-key, and wrong-key tokens all fail closed with 403; a valid non-operator can read but is blocked with the read-only 403 for steering and approval mutations; an allowlisted operator passes the remote gate for approval routes (probed with a deliberately invalid payload so nothing is written) yet remains blocked for every other mutation; foreign origins and unlisted hostnames are rejected. The artifact is redacted: statuses and check results only, never tokens or key material.

Deployment verification on the real path still requires:

- Unauthenticated browser access must be stopped by Cloudflare Access.
- A direct origin request for the remote hostname without a valid Access JWT returns 403.
- A valid non-operator can read but receives 403 for mutations.
- A valid operator can file/decide approvals, and the approval card/corpus entry records the remote email.
- Re-run `node tools/security-checklist.mjs --output runtime/security-checklist.json` after deployment.

If Cloudflare Access keys cannot be fetched or the JWT is missing/expired/wrong audience, Bliss fails closed with 403. The harness proves origin-server behavior only; Cloudflare edge enforcement and real tunnel connectivity are not exercised by it.
