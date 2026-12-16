-- Audit E5: a used authorisation code is kept until it expires, with the token family it issued,
-- so a replay deletes that family.
ALTER TABLE "McpAuthCode" ADD COLUMN "usedAt" TIMESTAMP(3),
ADD COLUMN "family" TEXT;
