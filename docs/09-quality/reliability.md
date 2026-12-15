# Reliability review

Static review on 2026-12-15; runtime failure rates are not measured.

## Risks observed
1. Some actions commit DB changes then send Telegram synchronously. Provider failure can make the request fail after primary state succeeded.
2. Some sends are caught/logged; others are awaited without local recovery.
3. Offer close/reopen fan-out sends messages sequentially in the request path, risking latency and partial delivery.
4. In-app queue operations need concurrency/idempotency tests under simultaneous refresh and next-item requests.
5. Per-process DB pools multiply under serverless scale-out.
6. Registered applicant pipelineStage and status are separate; consistency must be verified.
7. Web app shares DB with Telegram bot; schema changes require cross-consumer checks.

## Implemented safeguards
- Telegram send helpers use an eight-second request timeout and validate both HTTP success and Telegram JSON ok. Failures are logged without throwing, preserving caller behavior. This does not provide durable retries.
- PostgreSQL pool now has a single idle-client error listener. Unexpected idle-client errors are handled and reported by error code/name instead of becoming an unhandled EventEmitter error that can terminate the process.

## Improvement sequence
Characterize operations; add regression tests; make transitions atomic/concurrency-safe; make retries idempotent; standardize provider timeouts/errors; introduce durable notification delivery only after mapping current semantics and job capabilities; expose delayed/failed work.

A notification outage must not undo a completed business decision. A notification must not be sent if the underlying operation did not commit.

## Atomic notification answers
The tutor offer-notification response now runs the notification answer and the resulting application (or TOO_FAR records) in one PostgreSQL transaction. A database error rolls both back, leaving the shown notification available for retry. The queue also returns the existing SENT item before newer QUEUED items, so refreshing the page does not silently discard an unanswered notification. The client retains the card on request/network failure and offers a retry message; unavailable applications receive an accurate explanation instead of a false success message.

## Runtime error review
Seven-day Vercel error aggregation contained historical Next.js rendering and React Slot errors on older deployments. Those groups were last observed before the current production deployment; the connected project returned no runtime error groups in the most recent one-hour check. Treat them as historical until reproduced on the current production commit.

## Applicant stage and audit consistency
Registered, external and bulk applicant-stage updates now write their audit history inside the same PostgreSQL transaction as the stage change. Bulk audit entries are inserted in one set-based statement. If the audit insert fails or does not create the expected rows, the stage update rolls back. Telegram notifications remain post-commit and best-effort.

Tutor-initiated withdrawal now commits the OfferApplication state change and its AuditEvent in one transaction. The agency Telegram notification remains post-commit and best-effort.

Tutor and agency placement confirmations now commit their PlacementOutcome timestamp and matching AuditEvent in one transaction. Notifications are delivered after commit and are best-effort.

Placement confirmation audit coverage now includes both agency and tutor confirmations. Each side's PlacementOutcome timestamp and AuditEvent commit together; Telegram notifications run only after commit.
