# System review, 2026-12-15

Scope: the Branch Tutor web app (`main`) and the Telegram bot (`telegram-bot`), which share one Neon database.

## What was found and fixed

| Area | Finding | Status |
|---|---|---|
| Tutor dashboard | Production logs showed `Date.now()` read during prerender and a Slot error on `/tutor`. | Slot error fixed earlier. Clock reads now run after `connection()` on dynamic pages. Re-check after deploy. |
| Deployment | Vercel production was serving `ec825d5` (#112) while `main` was ahead. | Push of `313121b` triggered a new production build. Confirm it reaches READY and that runtime errors stop. |
| Bot alerts | Seven alert jobs ran in one `try`, so a failure skipped the rest of the cycle. | Fixed in `telegram-bot`: each job is isolated, takes a Postgres advisory lock, and has a 2-minute timeout. |
| Bot workers | Schedulers assume one worker. | Advisory lock makes the alert jobs safe with several replicas. Schedulers still need the same treatment. |

## Open risks (see risk register)

- **R-01 / R-02:** about 25 Telegram sends are awaited inside request paths after the database commit. A Telegram outage slows or fails user actions. Planned fix: a durable outbox (`OutboundMessage`), with the bot worker sending and retrying. Migration is in `db/migrations/20261215_outbox_and_indexes.sql`, and it needs approval.
- **R-05:** serverless connections multiply with each instance. Pool is capped at 5 per instance.
- **Missing indexes:** `Referral(referrerTelegramId)` and `PushDevice(subscriberId)`. Included in the proposed migration.
- **Notifications route:** GET awaits the Web Push send before responding. Planned: move it to `after()`.
- **CI:** no `tsc` step. Planned: add one.

## Not done (needs a decision)

- Legacy tables and folders (`backend/`, `frontend/`, `demo/`, `Application`, `Offer`, `Student`, and similar). Removing them needs owner confirmation.
- The bot's vitest setup fails to load its config on this machine. Build bundling passes. Fix the config before relying on the test step.
