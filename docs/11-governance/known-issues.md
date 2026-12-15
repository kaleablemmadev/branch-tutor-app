# Known issues and investigation queue

- Vercel production deployment appears behind main: latest observed production commit is PR #112 while main includes PR #137 (2026-12-15). Automatic deployment configuration needs verification; no manual deployment has been run.
- Vercel advanced Observability metric queries are unavailable on the connected Hobby plan; end-to-end latency baselines are not yet measured.
- ESLint 10.17.0 triggers peer-range warnings from eslint-plugin-import, eslint-plugin-jsx-a11y and eslint-plugin-react. A downgrade to ESLint 9.39.5 removed the warnings but npm marked that version unsupported/deprecated; it was closed without merge. Keep ESLint 10 until compatible plugin releases are available or Next.js updates its dependency set.
- Application table has no confirmed active Next.js caller; identify its owner (possibly the Telegram bot or legacy workflow) before schema changes.
- OfferApplication.phoneRevealedAt is read by the web applicant projection, but no writer was found in inspected Next.js actions or database triggers. Identify the external writer/consumer.
- External applicant single-stage updates can change an ACCEPTED or REJECTED stage, while bulk updates exclude those final stages. Agree whether final decisions are reversible before changing the single-action behavior.
- Tutor-initiated withdrawal updates application state and audit history in separate operations; review for atomicity.
