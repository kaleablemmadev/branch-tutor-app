# Environment variables

Initial inventory only; full source and hosting configuration audit required.

| Variable | Use | Handling |
|---|---|---|
| DATABASE_URL | PostgreSQL connection | Secret |
| SESSION_SECRET | HMAC session signing; minimum 32 characters | Secret |
| ADMIN_TELEGRAM_ID | Admin identity/config | Sensitive |
| Telegram bot credentials | Telegram API | Secret; exact names to verify |
| Vercel Blob credentials | Object storage | Secret/platform-provided |
| Web Push keys | Browser push | Private key is secret |

Never commit values. Separate dev, preview and production credentials. Record required/optional status and rotation after full audit.
