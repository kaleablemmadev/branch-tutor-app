# System context

Status: observed high-level context. Some provider settings remain unverified.

```mermaid
flowchart LR
  Tutor[Tutor]
  Agency[Agency]
  Parent[Parent / Guardian]
  Admin[Administrator]
  App[BranchTutor Next.js application]
  DB[(Neon PostgreSQL)]
  TG[Telegram Bot API]
  Blob[Vercel Blob]
  Push[Web Push services]
  Vercel[Vercel hosting]
  Tutor --> App
  Agency --> App
  Parent --> App
  Admin --> App
  App --> DB
  App --> TG
  App --> Blob
  App --> Push
  Vercel --> App
```

The PostgreSQL database is also used by a Telegram bot. That second consumer must be considered before schema changes.
