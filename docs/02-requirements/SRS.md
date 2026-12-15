# Software Requirements Specification

Version 0.1 — discovery baseline. Reviewed 2026-12-15. Draft; not a signed-off product contract.

## Purpose and scope
BranchTutor is a Next.js web application supporting tutors, agencies/businesses, parents and administrators. Repository evidence includes role-specific routes, server actions, API handlers, PostgreSQL, Telegram messaging, document storage and Web Push.

## User classes
- Tutor: registration, profile, opportunity discovery, applications, availability, documents and progress.
- Agency user: organization/offer management, applicant review, team access and parent-request coordination.
- Parent: child information, tutoring requests, tutor introductions, feedback and notifications.
- Administrator: platform administration and oversight.

Exact permissions require a complete authorization audit.

## Observed functional requirements
- FR-01: separate tutor, business, parent and admin application areas.
- FR-02: tutors can browse/search offers and manage saved offers/searches.
- FR-03: registered tutors can apply to open offers subject to eligibility.
- FR-04: agencies can create, edit, open and close tutoring offers.
- FR-05: agencies can review registered applicants and update pipeline stages.
- FR-06: agencies can invite and review external applicants.
- FR-07: organization access can be delegated to members with permissions.
- FR-08: selected business actions record audit events.
- FR-09: parent workflows include children, requests and tutor introductions.
- FR-10: placement outcomes can record tutor and agency confirmation.
- FR-11: system supports in-app notifications, Telegram and Web Push.
- FR-12: administrators have a dedicated area.

These are high-level observations; validation, edge cases and transition matrices remain to be documented.

## Distinct application concepts
The database contains OfferApplication (registered offer applicant), ExternalTutorApplication (invited external applicant), TutorApplication (separate onboarding record linked to User), and Application (separate registered-offer model whose active usage must be traced). Do not treat these entities as interchangeable.

## External interfaces and constraints
Neon PostgreSQL, Telegram, Vercel Blob, Web Push, Vercel hosting/runtime and GitHub Actions CI. The web app shares PostgreSQL with a Telegram bot, so schema changes may affect another consumer. External providers can fail or rate-limit.

## Quality requirements to validate
Server-side authorization; idempotent retries; atomic critical state changes; observable external notification failures; bounded database connections; measurable query/route latency; private document access.

## Open questions
Which application record is authoritative for each journey? What are all status transitions and actors? What are data retention rules? What availability/latency objectives should be adopted? Which parent/agency placement steps are mandatory?
