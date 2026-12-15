# Performance baseline and measurement constraints

Reviewed 2026-12-15. This is a baseline inventory, not an SLA or load-test report.

## What is measurable now
- GitHub Actions provides deterministic test, lint and build checks.
- Vercel runtime error aggregation is available.
- Vercel team is on the Hobby plan; advanced Observability metric queries are not available in the connected account.
- The connected Neon branch had estimated row counts of 46 TelegramSubscriber, 12 TutoringOffer, 3 Organization, 55 AuditEvent and zero in several application/notification tables. This dataset is too small to model production-scale load.
- pg_stat_statements is not enabled in the inspected database.

## What is not yet measured
- Route p50/p95/p99 latency.
- Database query duration and pool wait time.
- Real concurrent-user capacity.
- Mobile Core Web Vitals by route.
- Production bundle transfer and hydration costs under real devices.

## Current performance work
- Tutor home: three sequential summary queries consolidated into one.
- Admin dashboard: independent reads grouped into four bounded batches; redundant health query removed.
- Parent dashboard: counts and request rows fetched concurrently.
- Tutor applications: status counts and application rows fetched concurrently.

These changes reduce database round trips/waves, but their end-to-end latency impact remains unmeasured.

## Next measurement steps
1. Enable an affordable Web Vitals collection path (evaluate Vercel Speed Insights availability before adding a custom telemetry store).
2. Use representative non-production fixtures for query plans and load tests.
3. Capture query timings and pool saturation without logging personal data.
4. Set p95 targets only after baseline collection.
