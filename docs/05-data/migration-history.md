# Migration history and schema drift

Initial observations on 2026-12-15:
- Repository contains db/migrations/20261215_external_applicant_owner_note.sql.
- Connected Neon Prisma migration ledger initially showed only 0_init.
- The SQL migration adds ExternalTutorApplication.ownerNote.
- Live table definition includes ownerNote.

This may indicate different migration mechanisms; it does not alone prove drift. Identify every migration mechanism, compare files with live schema, determine who applies migrations, verify bot/web deployment order and document a single safe process. No migration is proposed here.
