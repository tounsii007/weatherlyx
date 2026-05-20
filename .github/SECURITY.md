# Security Policy

## Supported versions

| Version | Supported |
| ------- | --------- |
| main    | ✅ Yes     |
| older   | ❌ No      |

We only provide security fixes for the current `main` branch. Older tagged
releases do not receive backported patches.

## Reporting a vulnerability

**Please do not open a public GitHub issue for security vulnerabilities.**

Report vulnerabilities via one of the following channels:

1. **GitHub private vulnerability reporting** (preferred):
   Use the [Security → Report a vulnerability](../../security/advisories/new)
   button in this repository. Reports go directly to the maintainers without
   public disclosure.

2. **Email**: [security@weatherlyx.app](mailto:security@weatherlyx.app)
   PGP key fingerprint: *(to be published — see `.well-known/security.txt`)*

3. **`security.txt`**: A machine-readable disclosure file is served at
   `https://weatherlyx.app/.well-known/security.txt` (RFC 9116).

## Response timeline

| Stage | Target |
| ----- | ------ |
| Acknowledgement | 48 hours |
| Initial triage + severity assessment | 5 business days |
| Fix shipped (CRITICAL / HIGH) | 14 days from confirmation |
| Fix shipped (MEDIUM) | 60 days from confirmation |
| Public disclosure | After fix is released + 7 days |

We follow coordinated disclosure. Reporters who give us reasonable time to fix
an issue before publishing will be credited in the advisory unless they prefer
anonymity.

## Scope

In scope:
- `weatherlyx.app` and all subdomains
- The WeatherlyX mobile app (iOS + Android)
- This repository's CI/CD pipeline if it can lead to code execution or secret
  exfiltration

Out of scope:
- Volumetric DoS / DDoS (handled at the CDN layer)
- Social engineering of team members
- Findings in third-party dependencies — please report those upstream; we
  track them via Dependabot

## Vulnerability disclosure history

*(None yet — this policy is new.)*
