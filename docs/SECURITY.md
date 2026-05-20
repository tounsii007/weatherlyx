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
2. Refresh token rotation: every refresh issues a new pair and invalidates the previous (matched on `jti` + `token_hash`).
3. Replay defence: a used refresh token re-presented triggers `revokeAll(user)` — every active refresh is invalidated and the user must re-auth on every device.
4. Password floor: 12 chars minimum (NIST 800-63B); no zoo-of-character-classes rule.
5. Failed-login lockout: per-email **and** per-IP rolling counter (defaults: 8 attempts in 15 min → 30 min lockout). Either axis tripping locks the credential.
6. Per-route throttle on `/v1/auth/{signup,login,refresh}` is tighter than the global cap so the lockout window is reached before the global limiter.
7. Every login attempt (ok / fail / blocked) writes to `audit_log` with masked email + IP. The `audit_log.meta` JSONB column has its values scrubbed by `redactMeta()` before insert — passwords / tokens / cookies are dropped; emails are masked to `f…r@domain`.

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

Production policy (emitted per-request by `apps/web/middleware.ts`, nonce freshly generated per response):

```
default-src 'self';
script-src 'self' 'nonce-<per-request>' 'strict-dynamic';
style-src 'self' 'nonce-<per-request>';
img-src 'self' data: https: blob:;
font-src 'self' data:;
connect-src 'self' <API_URL> https://*.weatherlyx.app https://demotiles.maplibre.org;
worker-src 'self' blob:;
frame-ancestors 'none';
object-src 'none';
base-uri 'self';
form-action 'self';
require-trusted-types-for 'script';
trusted-types nextjs#bundler;
```

Key properties:
- `'unsafe-inline'` is absent from `script-src` in production; the nonce + `'strict-dynamic'` replaces it.
- The nonce is forwarded on the **request** headers (`x-weatherlyx-nonce`) so server components can inject it into `<script nonce>` tags.
- `require-trusted-types-for 'script'` + `trusted-types nextjs#bundler` blocks any DOM XSS sink that doesn't go through the Next.js bundler's named Trusted Types policy. The `default` catch-all policy name is intentionally omitted.
- In development, `'unsafe-eval'` is added to `script-src` and `style-src` uses `'unsafe-inline'` (HMR requirement).

`next/image` `remotePatterns` is intentionally empty — tile servers (MapLibre, OSM) are fetched directly by the browser, not proxied through Next.js image optimisation.

## CORS

Allowlist exact origins. No wildcard. Credentials only for `app.weatherlyx.com` and `localhost:3000` in dev.

## API surface exposure

- **Swagger UI** (`/docs`): served in dev, **gated off in production** unless `EXPOSE_SWAGGER=1` is set. The full OpenAPI schema (request/response models, auth requirements, error envelopes) is reconnaissance-grade information for an attacker, so the default is opt-out.
- **`/v1/health`** is intentionally unauthenticated (k8s readiness probe + status pages need it). It exposes Redis / Postgres / provider-router liveness plus the per-provider circuit-breaker state — enough for an SRE to triage, not enough to fingerprint internals.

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
- Android: TLS enforced via Flutter's default `HttpClient` (no cleartext outside debug).
- **Certificate pinning**: not yet implemented. Planned via `http_certificate_pinning`
  package (Flutter) and `network_security_config.xml` (Android). See
  [#roadmap: mobile cert pinning]. Until pinning is in place, the backend relies on
  OS certificate store validation against the CA bundle.

## Vulnerability response

- `npm audit --omit=dev` and `pnpm audit` gate every PR via CI.
- Dependabot keeps Actions + npm deps fresh. Critical CVEs trigger automatic PRs.
- A signed `security.txt` is served at `/.well-known/security.txt` (RFC 9116) — see `apps/web/app/.well-known/security.txt/route.ts`. Contact / expiration are env-driven and the `Expires` is regenerated on every deploy.

## Resilience

- **Circuit breaker** per provider (`backend/src/providers/circuit-breaker.ts`): closed → open after 5 failures in 60s → half-open after 5s cooldown (exponential, capped at 5 min). Open breakers short-circuit the next provider in the chain in <1ms.
- **Chain deadline budget**: `PROVIDER_CHAIN_DEADLINE_MS` (default 6s) caps total wall-clock spent walking the fallback chain. Once a provider's remaining budget < 400ms we skip it and surface the earlier failures.
- **Per-request timeout**: `RequestTimeoutInterceptor` caps every non-SSE HTTP handler at `REQUEST_TIMEOUT_MS` (default 10s) and returns 408 without forcibly cancelling the underlying handler.
- **DB pool guards** (`backend/src/db/pg.service.ts`): `statement_timeout`, `lock_timeout`, `idle_in_transaction_session_timeout` all set per-connection so a runaway query is killed by Postgres before it ties up a pool slot.
- **Graceful shutdown**: `enableShutdownHooks()` + a `SIGTERM` handler that calls `app.close()` within `SHUTDOWN_TIMEOUT_MS` (default 25s) so in-flight requests, BullMQ workers, Redis client, and PG pool drain cleanly.
- **Push frequency cap**: max 6 deliveries per `push_sub` per rolling hour — stops alert spam when an upstream re-issues a warning every few minutes.
- **Stripe + RevenueCat webhook idempotency**: every event id is claimed in `stripe_processed_events` before dispatch; duplicate retries return `{ duplicate: true }` without replaying the side effect.

## GDPR

- `GET /v1/me/export` — Art. 20 portability export (profile + favorites + push subs + 1000-row audit slice).
- `DELETE /v1/me` — Art. 17 erasure. `ON DELETE CASCADE` cleans favorites / push_subs / refresh_tokens; `audit_log.user_id` is set NULL so the security record survives.
