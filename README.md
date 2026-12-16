# BranchTutor

BranchTutor is a tutoring coordination platform connecting tutors, agencies, parents and administrators. It supports tutoring opportunity discovery and applications, agency offer and applicant management, parent tutoring requests and introductions, placement coordination and administration.

## Stack
Next.js 16.5.1 App Router, React 19, TypeScript, PostgreSQL on Neon via pg, Telegram identity/messaging, Vercel Blob, Web Push, Node test runner, ESLint and GitHub Actions CI.

## Local development
Requirements: Node.js 24 and npm.
1. npm ci
2. Configure environment variables described in docs/08-operations/environment-variables.md.
3. npm run dev
4. npm test, npm run lint and npm run build

## Main experiences
- Tutors: registration, profile, availability, documents, offers, applications and notifications.
- Agencies: organization setup, offers, applicant review, invitations, teams, parent requests and analytics.
- Parents: children, tutoring requests, tutor introductions, feedback and notifications.
- Administrators: platform administration and oversight.

Start at docs/README.md for the complete documentation index. Preserve existing user-facing behavior unless a change is explicitly approved. Measure performance before optimizing; never commit secrets or real user data.

## Native mobile app

The standalone React Native app lives in [mobile/](mobile/). It shares the existing API and account system with the web app while using native screens and secure device storage. See [mobile/README.md](mobile/README.md) for local development and APK builds.
