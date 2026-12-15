-- PROPOSED, NOT APPLIED. Needs owner approval before running on production.
-- Additive only: one new table and two indexes. No existing data is changed.
-- Run each CREATE INDEX CONCURRENTLY statement on its own (not inside a transaction).

-- Durable outbound Telegram queue: the web app writes here, the bot worker sends.
CREATE TABLE IF NOT EXISTS "OutboundMessage" (
  id             uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  recipient      bigint      NOT NULL,
  text           text        NOT NULL,
  status         text        NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING', 'SENT', 'FAILED')),
  attempts       integer     NOT NULL DEFAULT 0,
  "nextAttemptAt" timestamptz NOT NULL DEFAULT now(),
  "lastError"    text,
  "createdAt"    timestamptz NOT NULL DEFAULT now(),
  "sentAt"       timestamptz
);

CREATE INDEX CONCURRENTLY IF NOT EXISTS "OutboundMessage_pending_idx"
  ON "OutboundMessage" ("nextAttemptAt") WHERE status = 'PENDING';

-- Early-access check counts a referrer's used referrals on every offer search.
CREATE INDEX CONCURRENTLY IF NOT EXISTS "Referral_referrer_used_idx"
  ON "Referral" ("referrerTelegramId") WHERE "usedByTelegramId" IS NOT NULL;

-- Push sends look up devices by subscriber; there is no index on that column today.
CREATE INDEX CONCURRENTLY IF NOT EXISTS "PushDevice_subscriberId_idx"
  ON "PushDevice" ("subscriberId");
