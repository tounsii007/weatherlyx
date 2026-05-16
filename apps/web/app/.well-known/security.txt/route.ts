/**
 * RFC 9116 security.txt — disclosure policy for security researchers.
 *
 * Served at /.well-known/security.txt (the spec location). Returning plain
 * text from a route handler instead of dropping a static file so we can:
 *   - keep the contact / expiration centralised in env
 *   - regenerate the Expires header on every deploy
 *   - sign it later via OpenPGP if we ever want that step
 */
const SECURITY_CONTACT = process.env.SECURITY_CONTACT ?? 'mailto:security@weatherlyx.app';
const POLICY_URL       = process.env.SECURITY_POLICY_URL ?? 'https://weatherlyx.app/security';
const ACKNOWLEDGEMENTS = process.env.SECURITY_ACKS_URL ?? 'https://weatherlyx.app/security#thanks';
const PREFERRED_LANG   = 'en, de';

export const dynamic = 'force-static';

export function GET(): Response {
  // 12-month rolling expiration. The spec is strict that this must be a
  // future timestamp, and ideally regenerated on each deploy so a stale
  // file doesn't slowly become non-compliant.
  const expires = new Date(Date.now() + 365 * 24 * 60 * 60 * 1000).toISOString();
  const body = [
    `Contact: ${SECURITY_CONTACT}`,
    `Expires: ${expires}`,
    `Encryption: ${process.env.SECURITY_PGP_URL ?? 'https://weatherlyx.app/.well-known/pgp-key.txt'}`,
    `Preferred-Languages: ${PREFERRED_LANG}`,
    `Canonical: https://weatherlyx.app/.well-known/security.txt`,
    `Policy: ${POLICY_URL}`,
    `Acknowledgments: ${ACKNOWLEDGEMENTS}`,
    '',
    '# WeatherlyX takes responsible disclosure seriously. Please report any',
    '# security finding to the address above before public disclosure; we',
    '# aim to acknowledge within 1 business day and resolve critical issues',
    '# within 14 days.',
    '',
  ].join('\n');
  return new Response(body, {
    status: 200,
    headers: {
      'content-type': 'text/plain; charset=utf-8',
      'cache-control': 'public, max-age=3600, s-maxage=86400',
    },
  });
}
