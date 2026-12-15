# Known issues and investigation queue

- Vercel production deployment appears behind main: latest observed production commit is PR #112 while main includes PR #134 (2026-12-15). Automatic deployment configuration needs verification; no manual deployment has been run.
- Vercel advanced Observability metric queries are unavailable on the connected Hobby plan; end-to-end latency baselines are not yet measured.
- ESLint 10.17.0 triggers peer-range warnings from eslint-plugin-import, eslint-plugin-jsx-a11y and eslint-plugin-react. A downgrade to ESLint 9.39.5 removed the warnings but npm marked that version unsupported/deprecated; it was closed without merge. Keep ESLint 10 until compatible plugin releases are available or Next.js updates its dependency set.
