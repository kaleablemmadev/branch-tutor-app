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

## Implemented delivery checks
Telegram send helpers now use an eight-second request timeout and validate both HTTP success and Telegram's JSON ok field. This detects API-level rejections that HTTP 200 alone would miss. The helpers continue to log and resolve rather than throw, preserving existing caller behavior.

This is not durable delivery: failed messages are not automatically retried or persisted by this change.

## Improvement sequence
Characterize operations; add regression tests; make transitions atomic/concurrency-safe; make retries idempotent; standardize provider timeouts/errors; introduce durable notification delivery only after mapping current semantics and job capabilities; expose delayed/failed work.

A notification outage must not undo a completed business decision. A notification must not be sent if the underlying operation did not commit.
