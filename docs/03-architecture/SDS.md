# Software Design Specification

Version 0.1 — current-state baseline. Reviewed 2026-12-15. Draft pending full audit.

## Design overview
Next.js App Router application. UI routes, server/client components, server actions and API handlers live under src/app. Shared server capabilities live under src/lib; reusable UI lives under src/components.

## Runtime
Next.js 16.5.1, React 19, TypeScript; PostgreSQL via Node pg and DATABASE_URL; Neon database; Telegram identity/messaging; Vercel Blob; Web Push/service worker; GitHub Actions CI running npm ci, npm test, npm run lint and npm run build.

## Code organization
- src/app/tutor: tutor experience.
- src/app/business: agency/business experience.
- src/app/parent: parent experience.
- src/app/admin: administration.
- src/app/api: HTTP handlers.
- src/lib: database, session, access rules, queries, notifications and integrations.
- src/components: reusable UI.
- tests: Node test-runner tests.
- db/migrations: SQL migration files.

## Persistence
Shared PostgreSQL database used by web app and Telegram bot. Table groups include identity/subscribers, organizations/team members, offers, multiple application models, parent requests/assignments, placement outcomes, audit events, notifications, documents, saved searches/offers and geographic/curriculum data.

## Cross-cutting concerns
Authorization helpers protect organization and applicant access. SQL is issued from server-side libraries/actions. Selected business actions write audit events. Some actions invoke Telegram directly in the request path. Database pool is process-local with max five connections per process.

## Proposed direction
Candidate modules: identity, organizations, tutors, offers, applications, parent requests, introductions, placements, notifications and administration. Route handlers/actions become thin adapters. Module ownership must be validated against all callers and bot usage before extraction.
