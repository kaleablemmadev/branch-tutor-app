# Proposed modular monolith

Status: proposed; this document alone does not authorize implementation.

Keep one deployable Next.js app and the existing PostgreSQL database. Introduce explicit domain boundaries incrementally. Keep route handlers/actions thin; make business rules testable; enforce authorization server-side; isolate external providers; preserve current data contracts and user-visible behavior.

Candidate modules:
- identity: sessions, users and authentication tokens.
- organizations: membership, roles and permissions.
- tutors: profiles, availability and documents.
- offers: lifecycle, eligibility and discovery.
- applications: registered/external applications and review history.
- parent-requests: parent, child and request lifecycle.
- introductions: parent/tutor sharing and responses.
- placements: confirmation and outcomes.
- notifications: in-app, Telegram and Web Push.
- administration: admin-only operations.

Migration: characterize behavior; add regression tests; extract one operation; preserve SQL semantics/results; migrate callers gradually; remove old code only after proving it unused.

No microservices, database replacement or broad rewrite is planned.
