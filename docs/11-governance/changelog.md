# Documentation and product change log

## 2026-12-15
- Added initial BranchTutor documentation system.
- Replaced generated Next.js starter README with BranchTutor overview.
- Recorded current architecture, requirements, workflow boundaries, database observations and quality risks.
- Added bounded Telegram requests and API-level success validation.
- Added a single PostgreSQL idle-client error listener; no database schema change.
- Reduced tutor home dashboard summary loading from three sequential PostgreSQL round trips to one query; no schema change.
- Made tutor offer-notification answers and their database effects transactional; preserved retryable notifications after transient failures and clarified unavailable-application feedback.
- Batched independent admin dashboard reads into four bounded query groups and removed a redundant health query; no schema change.
- Parallelized independent parent dashboard reads and tutor application status/list reads to remove one sequential database round trip from each page.
- Patched the vulnerable transitive Zod dependency through a scoped same-major npm override and added a high-severity npm audit CI gate.
- Made registered, external and bulk applicant stage changes atomic with their audit records; bulk audit entries use one set-based insert.
- Made tutor-initiated application withdrawal atomic with its audit event; Telegram notification remains post-commit.
- Made tutor and agency placement confirmations atomic with their audit events; moved Telegram messages after commit.
- Added tutor-side placement audit history and made both sides' placement confirmations transactional with their audit events.
