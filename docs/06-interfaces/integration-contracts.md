# Integration contracts

## PostgreSQL / Neon
- Purpose: primary relational persistence.
- Access: Node pg pool from server-side code.
- Failure modes: connection exhaustion, timeout, SSL/network interruption, query errors.
- Requirements: bounded pool use, parameterized SQL, transaction boundaries for multi-step state changes, observable pool errors.
- Compatibility: shared with Telegram bot; coordinate schema/migration changes.

## Native mobile client
- Purpose: native Android/iOS client built with React Native and Expo, sharing the existing Next.js API and PostgreSQL data.
- Authentication: confirmed one-time Telegram login token exchanged for a signed bearer session; native client stores it with Expo SecureStore (Android Keystore / iOS Keychain).
- Authorization: the API validates the same signed session format used by the web cookie. Role and resource checks remain server-side; the mobile app receives only account-scoped dashboard fields.
- No bot token, database credential or session-signing secret is bundled in the mobile binary.

## Telegram Bot API
- Purpose: login confirmation and outbound messages.
- Authentication: bot token stored as secret configuration.
- Failure modes: network timeout, provider rejection, rate limit, blocked/deleted chat.
- Current helper behavior: eight-second timeout; validates HTTP and JSON ok; logs failures without throwing.
- Gap: delivery is not durably retried by this helper.

## Vercel Blob
- Purpose: private tutor document storage.
- Requirements: validate file type/size before upload; persist object reference; authorize every download; handle orphan cleanup.

## Web Push
- Purpose: browser notification delivery.
- Requirements: validate subscription input and endpoint host; handle expired subscriptions and provider errors.

## Vercel hosting
- Purpose: Next.js runtime and deployment.
- Verify production branch, automatic deployment behavior, environment variables, function runtime and rollback in provider configuration.

## GitHub Actions
- Quality workflow: npm ci, npm test, npm run lint, npm run build.
- Merge only after required checks pass.
