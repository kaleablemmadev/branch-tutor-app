# Coding conventions

These are project-level guidelines; where current code differs, avoid broad cleanup without a focused change.

## TypeScript
- Prefer explicit types for database result rows and API inputs.
- Validate untrusted input at route/action boundaries.
- Avoid broad any types and unchecked casts for external payloads.
- Keep server-only modules out of client component imports.

## Database
- Use parameterized SQL values.
- Keep queries bounded with explicit limits/pagination.
- Use transactions for multi-write business operations.
- Do not add indexes without query-plan evidence.
- Use the existing shared pool; do not create per-request pools.

## Authorization
- Enforce permissions on the server for every protected operation.
- Scope data access by user/organization at query level where practical.
- Do not rely on hidden UI controls as access control.

## UI
- Reuse shared components and design tokens.
- Preserve keyboard accessibility and semantic controls.
- Keep client components small; prefer server rendering for data access.

## Reliability
- Bound external requests with timeouts.
- Handle provider errors without corrupting primary business state.
- Make retried state-changing operations idempotent.
