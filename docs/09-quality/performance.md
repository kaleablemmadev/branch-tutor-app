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
