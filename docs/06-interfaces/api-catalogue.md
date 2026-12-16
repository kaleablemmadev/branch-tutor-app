# HTTP API catalogue

This inventory is based on route handlers under src/app/api at baseline commit 94bee9536c81ec92a3a6714817d598a40aeec405. It lists observed methods and broad authorization. Exact request/response schemas and error codes should be added as contracts are audited.

| Route | Methods | Access summary |
|---|---|---|
| /api/admin/export | GET | Signed-in session plus ADMIN_TELEGRAM_ID match |
| /api/applicants/:offerId/:tutorId/pdf | GET | Signed-in session; applicant lookup enforces agency access |
| /api/applications | POST | Signed-in tutor session |
| /api/auth/logout | POST | Clears session cookie |
| /api/auth/mobile/poll | GET | One-time confirmed Telegram login token; returns a signed native session credential |
| /api/mobile/bootstrap | GET | Signed-in native client; returns role-scoped dashboard data |
| /api/auth/poll | GET | One-time login token; no existing session required |
| /api/auth/start | POST | Public login initiation with IP-hash rate limiting |
| /api/business/offers/:id/external-invites | GET, POST, DELETE | Signed-in organization user with invites:manage permission |
| /api/business/offers/:offerId/applicants.csv | GET | Signed-in organization user with applicants:view or applicants:manage |
| /api/business/parent-requests/:assignmentId/tutor-shares | POST, DELETE | Signed-in organization user; assignment authorization checked server-side |
| /api/documents/:id | GET | Signed-in tutor; document must belong to that tutor |
| /api/documents | POST | Signed-in tutor; file kind, MIME type and size validated |
| /api/notifications/:id | POST | Signed-in tutor; apply/far response |
| /api/notifications | GET | Signed-in tutor; refreshes and returns next offer notification |
| /api/push/subscribe | POST | Signed-in tutor; validates push endpoint and keys |
| /api/saved-offers | POST, DELETE | Signed-in tutor |
| /api/saved-searches | GET, POST, DELETE, PATCH | Signed-in tutor |

## Security notes
- Route-level authentication is not sufficient by itself; verify resource-level authorization for every object identifier.
- CSV exports must defend against spreadsheet formula injection.
- Public login endpoints need rate limiting, token expiry and one-time use.
- Document routes must never expose private Blob paths or cross-user documents.
- Keep response contracts stable and avoid returning sensitive data not required by the caller.

## Remaining work
Record each method's exact body schema, validation, response shape, status codes, rate limits, database writes, provider side effects and tests. Add OpenAPI only after the contracts have been verified.
