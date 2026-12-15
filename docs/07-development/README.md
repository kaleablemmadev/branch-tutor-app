# Development guide

Requirements: Node.js 24, npm and a development PostgreSQL database.

Setup: npm ci; configure development environment; npm run dev.

Checks: npm test; npm run lint; npm run build.

Contribution: read workflow docs; branch from latest main; add regression tests; preserve behavior; run checks; open focused PR with risks/verification/rollback notes; update docs in the same PR.

Never use production credentials or real production user data locally.
