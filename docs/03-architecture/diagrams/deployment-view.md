# Deployment view

```mermaid
flowchart TB
  Browser[Browser / mobile browser]
  GitHub[GitHub repository and Actions CI]
  Vercel[Vercel Next.js runtime]
  Neon[(Neon PostgreSQL)]
  Telegram[Telegram Bot API]
  Storage[Vercel Blob]
  WebPush[Push provider]
  Browser -->|HTTPS| Vercel
  Vercel -->|DATABASE_URL / pg pool| Neon
  Vercel -->|HTTPS API| Telegram
  Vercel -->|object storage API| Storage
  Vercel -->|Web Push| WebPush
  GitHub -->|Git integration / CI| Vercel
```

The exact production branch, automatic deployment settings, environment configuration and function scaling limits must be verified in Vercel. This diagram does not imply that every merge has already reached production.
