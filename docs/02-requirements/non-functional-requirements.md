# Non-functional requirements

Numeric SLOs are not invented; establish baselines and approve targets.

Performance: measure route/query p50/p95/p99; avoid unbounded lists and N+1 access; respect Neon connection limits; track bundle size and Core Web Vitals.

Reliability: critical transitions atomic and concurrency-safe; retries idempotent; external notification failures observable and isolated from primary state; background work retryable; provider/database failures bounded; CI validates tests, lint and build.

Security/privacy: server-side authorization; bounded input validation; protect secrets, personal data and documents; prevent cross-organization leakage; audit sensitive operations.

Maintainability: clear domain ownership and testable rules; incremental backward-compatible changes; documentation updated with material changes.
