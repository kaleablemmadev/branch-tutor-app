# API and integration catalogue

- [HTTP API catalogue](api-catalogue.md)
- [Integration contracts](integration-contracts.md)

Internal interfaces are Next.js route handlers under src/app/api and server actions colocated with route components. For each interface, record authentication, authorization, validation, data access, side effects and response contract.

External providers include Neon PostgreSQL, Telegram, Vercel Blob, Web Push, Vercel hosting and GitHub Actions. Provider failure, credentials and compatibility requirements are documented in integration contracts.
