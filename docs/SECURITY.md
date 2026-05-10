# Security

## Threat model

Primary attackers:
1. **Bot scrapers** trying to bypass our API to harvest the underlying paid weather APIs.
2. **Account takeover** via leaked passwords or credential stuffing.
3. **Push abuse** trying to use our infra to spam.
4. **Map tile abuse** — high-volume scraping of radar tiles.

## Key handling

- **No third-party API key ever ships to the frontend.** All provider calls go through the backend, which signs/authenticates them. The frontend talks only to our `/v1/*` endpoints.
- Backend secrets are loaded from environment variables. In production, secrets are SOPS-encrypted in the repo and decrypted at deploy time using an age key stored in the CI secret store.
- JWT signing keys: `JWT_ACCESS_SECRET` (15 min TTL) + `JWT_REFRESH_SECRET` (30 d TTL with rotation).

## Auth flow

1. Signup/login → `{ access, refresh }` JSON; `refresh` is HttpOnly + Secure + SameSite=Lax.
2. Refresh token rotation: every refresh issues a new pair and invalidates the previous.
3. Compromise heuristic: if a refresh is reused within 30s, we revoke both and force re-auth.

## Rate limiting

Two-layer:
1. **Edge**: Cloudflare WAF rules — 600 req/IP/min hard ceiling, bot challenge on suspicion.
2. **App**: NestJS `ThrottlerGuard` per route group:
   - `/v1/weather`: 60/min anon, 600/min user, 3000/min premium
   - `/v1/places/search`: 30/min anon, 300/min user
   - `/v1/auth/*`: 5/min/IP
   - `/v1/ai/summary`: 10/min/user (LLM cost)

State in Redis with `INCR + EXPIRE` token buckets, granularity per route+identity.

## Input validation

- All request bodies and query strings → `class-validator` DTOs with explicit `@IsLatitude`, `@IsLongitude`, `@IsEmail`, `@MinLength`, allowlist enums.
- Reject unknown fields (`forbidNonWhitelisted`).
- Server-side response validation via Zod (`packages/shared`) catches accidental schema drift between provider adapters.

## Data at rest

- Postgres: TLS-only connections. Row-level security on user-owned tables (`favorites`, `push_subs`).
- Passwords: scrypt with 16-byte salt, 64-byte hash, params N=16384 r=8 p=1.
- Email column: `CITEXT` for case-insensitive matching, never logged at INFO level.

## CSP

```
default-src 'self';
img-src 'self' data: https: blob:;
style-src 'self' 'unsafe-inline';
script-src 'self' 'unsafe-inline'; -- replace with hashed scripts in production
connect-src 'self' https://api.weatherlyx.app https://demotiles.maplibre.org;
worker-src 'self' blob:;
frame-ancestors 'none';
```

`'unsafe-inline'` for scripts is a stop-gap; production replaces it with `nonce-` per request via Next.js middleware.

## CORS

Allowlist exact origins. No wildcard. Credentials only for `app.weatherlyx.com` and `localhost:3000` in dev.

## Logging

- All logs JSON, passed through a PII scrubber that drops `email`, `password`, `token`, `authorization`, `set-cookie`, `x-api-key` keys before they hit the log shipper.
- `reqId` (uuid v4) per request, propagated to provider calls so trace can be correlated end-to-end.

## Push notifications

- Web push uses VAPID with a key per environment.
- iOS uses APNs token-based auth (no .p12 files).
- Android uses FCM service account JSON, mounted as a Kubernetes Secret (never in image).

## Maps & tiles

- Radar tiles are cached in R2/S3 keyed by `{layer}/{z}/{x}/{y}/{ts}` with a TTL matching the upstream refresh cadence.
- Backend issues a signed URL; tile route checks signature + TTL to prevent hot-linking.

## Mobile binary protection

- iOS: no plaintext API URL in `Info.plist`; baked at build time via `--dart-define`.
- Android: `network_security_config.xml` enforces TLS, no cleartext outside debug.
- Both: certificate pinning on the API hostname (rotation playbook documented).

## Vulnerability response

- `npm audit --omit=dev` and `pnpm audit` gate every PR via CI.
- Renovate keeps dependencies fresh. Critical CVEs trigger automatic PRs and a Slack page.
- A security.txt is served at `https://weatherlyx.app/.well-known/security.txt`.
