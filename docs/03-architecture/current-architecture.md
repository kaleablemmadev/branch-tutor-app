# Current architecture map

Baseline commit: 405d8d2cc45bf627f82a52726a6ef8351123a20c.

## Request path
1. Browser requests a Next.js route.
2. Server component, action or API handler executes.
3. Session and authorization checks run server-side.
4. Shared library/action performs PostgreSQL queries.
5. External effects may call Telegram, Blob or Web Push.
6. Next.js redirect/revalidation updates the user experience.

## Key files
Session: src/lib/session.ts. Database pool: src/lib/db.ts. Applicant reads: src/lib/applicants.ts. Registered offer application: src/lib/apply.ts. In-app offer queue: src/lib/notification-queue.ts. Business authorization: src/lib/business-access.ts. Audit: src/lib/business-audit.ts. Telegram: src/lib/telegram.ts.

The app is a modularly organized monolith in deployment, but business logic is not consistently isolated. SQL is embedded in libraries and server actions. Some external notifications run in request paths. Web app shares its database with a Telegram bot.

This is an initial map, not a full dependency graph. Inventory all actions, handlers, scheduled endpoints, integrations and authorization boundaries next.
