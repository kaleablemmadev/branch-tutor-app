# API and integration catalogue

Internal interfaces: Next.js route handlers under src/app/api and server actions colocated with route components. For each, record authentication, authorization, validation, data access, side effects and response contract.

External integrations:
- Neon PostgreSQL: persistence; connection limits, latency, availability.
- Telegram: identity and messaging; rate limits, delivery failure, secret handling.
- Vercel Blob: documents; access control, upload validation, orphaned objects.
- Web Push: browser notifications; expired subscriptions and delivery errors.
- Vercel: hosting/runtime; environment configuration and rollback.
- GitHub Actions: CI quality gates.

Full endpoint/action inventory and provider configuration audit remain outstanding.
