# Known issues and discovery gaps

These are engineering questions/risks, not necessarily confirmed user-facing defects.

- Complete endpoint/server-action inventory is outstanding.
- Authorization matrix is incomplete.
- Application model ownership and usage need tracing.
- Migration mechanism and live schema provenance need reconciliation.
- Notification delivery behavior is inconsistent across inspected action paths.
- Production performance baseline and telemetry are not established.
- Document storage/access lifecycle needs review.
- Backup/restore procedures and recovery objectives need confirmation.

- Vercel production deployment appears behind main: latest observed production commit is PR #112 while main includes PR #131 (2026-12-15). Automatic deployment configuration needs verification; no manual deployment has been run.
- Resolved in PR #134: four high-severity npm audit entries came from one nested Zod advisory. The lockfile now resolves the @vercel/cli-config dependency to Zod 4.6.7 through a same-major override; CI includes an npm audit high-severity gate.
- Vercel advanced Observability metric queries are unavailable on the connected Hobby plan; end-to-end latency baselines are not yet measured.
