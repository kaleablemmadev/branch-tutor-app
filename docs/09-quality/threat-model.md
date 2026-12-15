# Threat model (initial)

Status: initial qualitative review; not a penetration test.

## Assets
- Account/session credentials and Telegram login tokens.
- Tutor identity, phone numbers, profile, availability and uploaded documents.
- Parent and child identity, location, tutoring needs and contact information.
- Agency organization data, team permissions, offers, applicants and private notes.
- Placement and audit history.
- Push subscription endpoints and provider credentials.

## Trust boundaries
- Browser/client to Next.js server actions and API routes.
- Tutor/parent/agency/admin role boundaries.
- Organization-to-organization tenant boundary.
- Web application to shared PostgreSQL database.
- Web application to Telegram, Vercel Blob and Web Push providers.
- GitHub repository/CI to Vercel deployment and environment secrets.

## Threat scenarios and controls
| Threat | Existing/observed control | Remaining verification |
|---|---|---|
| Session forgery or theft | HMAC-signed session cookie, timing-safe signature comparison | Cookie flags, rotation, replay and logout behavior |
| Unauthorized applicant access | Applicant lookup and organization access checks | Exhaustive cross-tenant tests for every action/export |
| Public login abuse | IP-hash rate limit and one-time login tokens | Distributed rate-limit behavior, proxy header trust |
| Document disclosure | Private Blob access and owner/agency lookup | Signed URL lifetime, deletion, path traversal and upload validation |
| CSV formula injection | CSV values beginning with formula characters are prefixed | Verify all exports use the shared safe encoder |
| SQL injection | Parameterized values in inspected queries | Audit dynamic SQL fragments and every query |
| Notification abuse | Session-bound actions and idempotent DB constraints | Replay/concurrency tests and rate limits |
| Provider outage | Bounded Telegram timeout and error logging | Durable retries, dead-letter visibility and alerting |
| Secret leakage | Environment-based credentials | Scan logs, CI artifacts, source maps and client bundles |

## Priority follow-up
1. Complete authorization matrix and cross-organization tests.
2. Audit public routes, file upload and token lifecycle.
3. Review all sensitive data exports and admin actions.
4. Define data retention and deletion controls.
5. Perform a scoped security test before broad public launch.
