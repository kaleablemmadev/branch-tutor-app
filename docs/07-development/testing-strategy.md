# Testing strategy

Current automation: Node built-in test runner using node --experimental-strip-types --test tests/*.test.mjs; ESLint; explicit TypeScript check (`npm run typecheck`); next build; GitHub Actions on PRs to main and pushes to main.

Priorities: auth/authorization; registered/external applications; applicant transitions/audit; placement confirmations/reminders; parent request/introduction; notification idempotency; organization/user isolation.

Layers: unit tests for pure rules; PostgreSQL integration tests for transactions; route/action tests for authorization and validation; end-to-end tests for key journeys; load tests for expensive queries/fan-out.

Use isolated test databases and stub external integrations. Never run destructive tests against production.
