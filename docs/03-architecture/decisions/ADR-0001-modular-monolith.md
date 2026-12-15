# ADR-0001: Modular monolith and strict behavior preservation

- Status: Accepted planning direction
- Date: 2026-12-15

## Context
BranchTutor has several user domains, a shared PostgreSQL database and growing server actions/API handlers. The product is active and its main workflows must remain stable.

## Decision
Keep one deployable Next.js application and the existing PostgreSQL database. Introduce domain boundaries incrementally. Preserve existing behavior unless a specific improvement is discussed and approved.

## Alternatives
- Full rewrite: rejected because it risks working workflows and data.
- Microservices: rejected because distributed operational complexity is not currently justified.
- No module boundaries: rejected because ownership and testing become harder.

## Consequences
Discover boundaries from actual code/data; add characterization tests before extraction; avoid schema changes without need; isolate external effects incrementally.
