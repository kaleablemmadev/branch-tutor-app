# Performance review

Static code/schema review on 2026-12-15. Production latency measurements were not available.

## Observations
- PostgreSQL pool is process-local, max five connections, five-second connection timeout. Serverless process multiplication may multiply total connections; validate Vercel concurrency and Neon limits before changing pool size.
- Applicant list query combines joins and correlated JSON subqueries for availability/documents. Measure plan and latency on representative data before rewriting.
- refreshQueue performs eligibility matching and a NOT EXISTS lookup against queued notifications. Review indexes and EXPLAIN ANALYZE with representative data.
- List pages have not all been audited for pagination, over-fetching or N+1 patterns.
- Next.js cache components and partial prefetching are enabled. Validate freshness and authenticated data isolation.

## Measurement plan
Capture p50/p95/p99 for tutor search, offer detail, applicant list, parent request list and admin overview. Capture query duration, rows scanned, buffers and plans. Measure pool wait, connections/errors, mobile LCP/INP/CLS and route bundle sizes. Compare equivalent workloads after each optimization.

## Candidates
Tune indexes only after query-plan evidence; paginate unbounded lists; reduce repeated DB round trips; bound notification fan-out; review cache boundaries; tune pool strategy using actual concurrency and Neon limits. Every optimization must preserve behavior and demonstrate measurable improvement.

## Applied optimization
The tutor home dashboard previously made three sequential PostgreSQL round trips to load applied offer IDs, available-day count and saved offer IDs. These are now returned by one SQL statement using a single tutor lookup and three scalar aggregates. The displayed values and query result semantics are unchanged; this removes two request/response round trips from each tutor home load. Latency improvement still needs production measurement.

## Applied optimization: administrator dashboard
The admin dashboard had 17 sequential database queries on initial render. Its independent reads now run in four bounded batches (up to four concurrent queries), and the separate system-health query was removed because the same counts were already returned by the main metrics query. This reduces sequential database wait stages while keeping concurrency below the five-connection per-process pool maximum. Production latency impact still needs measurement.

## Applied optimization: parent and tutor application pages
The parent dashboard now loads request counts and the filtered request list in parallel after resolving the parent identity. The tutor applications page similarly loads status counts and application rows in parallel after session resolution. Each page removes one sequential database round trip without changing filters, row limits or returned data. Production latency impact still needs measurement.

## Measurement constraints
The connected Neon branch is very small (estimated 46 TelegramSubscriber, 12 TutoringOffer, 3 Organization and 55 AuditEvent rows; several application tables have zero estimated rows). pg_stat_statements is not enabled. Vercel advanced Observability metrics are unavailable on the connected Hobby plan. Do not treat this sample as representative or claim a measured p95 improvement from query-count reductions alone.
