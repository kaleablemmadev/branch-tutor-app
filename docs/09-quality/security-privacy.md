# Security and privacy review

Controls observed: HMAC-signed session cookie with timing-safe signature comparison; 30-day expiry; centralized server-side session retrieval; security headers in Next config; organization membership permissions checked in access code; applicant queries include owner/member access predicates; parameterized SQL in inspected queries.

Verify next: cookie flags at every setter; CSRF protections; rate limiting for login/public invite/upload routes; tenant isolation on reads/writes/exports/documents; Blob access and signed URL expiry; upload validation; data retention/deletion/export; secret leakage in logs/client bundles; admin authorization and audit coverage.

This is not a penetration test or security certification.
