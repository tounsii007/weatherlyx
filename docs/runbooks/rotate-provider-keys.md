# Runbook: rotate weather provider API keys

> Owner: backend-on-call. Time-to-complete: ~15 min if no surprises.

## When to run

- Quarterly, as part of the rotation calendar.
- Immediately on a leak (key in a screenshot, public commit, etc.).
- After a contributor with key access leaves.

## Steps

1. **Mint a new key** in the provider dashboard. Mark the old one for deletion in 24h, not immediately.
2. **Encrypt** the new key into the appropriate `.env.production.encrypted` file:
   ```
   sops --set '["OPENWEATHERMAP_KEY"] "new-value"' .env.production.encrypted
   ```
3. **Deploy backend** to staging. Watch `/v1/health` — the provider should report `ok: true` with no error spike.
4. **Promote to production** following the standard deploy.
5. **Confirm rotation** from a staging pod by running the rotation health check against the specific provider:
   ```
   PROVIDER=openweathermap pnpm --filter @weatherlyx/backend run rotate:keys
   ```
   - Exit 0 → all targeted providers report `health.ok=true` against the new key, breaker is `closed`.
   - Exit 1 → at least one provider returned `ok=false`. The script prints which one and why. Don't promote until this is green.
6. **Delete the old key** in the provider dashboard, confirm via curl from a staging pod that the OLD key returns 401.
7. **Audit logs** for the last 24h: any unexplained calls before the change → security ticket.

## If a key was leaked publicly

Skip the 24h delay; revoke immediately. Accept that there will be a brief window where requests using the old key fail and the router falls back to other providers. Open a postmortem ticket.

## Operator notes

- `rotate:keys` never logs the actual key value — only the provider name, p95 latency, and rolling error rate. If a postmortem needs the key, pull it from the secret manager directly.
- Without `PROVIDER=<name>` the script runs every registered provider, which is the right default when you're not sure which key was leaked.
- The circuit breaker state is also printed so you can confirm a previously-tripped breaker has closed after the rotation.
