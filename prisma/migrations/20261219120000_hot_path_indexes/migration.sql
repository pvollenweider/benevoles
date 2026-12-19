-- Indexes on hot foreign keys and the retention purge (#1830). Postgres does not index foreign
-- keys by itself: shifts and registrations filtered by event, registrations by member, and the
-- cascades of an event or member deletion scanned the whole table; the nightly purge deletes
-- DeliveryOutcome rows by createdAt alone. Plain CREATE INDEX (not CONCURRENTLY, which can't run
-- in a migration's transaction): these tables are small, the lock lasts milliseconds.

CREATE INDEX IF NOT EXISTS "Shift_eventId_idx" ON "Shift"("eventId");
CREATE INDEX IF NOT EXISTS "Registration_eventId_idx" ON "Registration"("eventId");
CREATE INDEX IF NOT EXISTS "Registration_volunteerId_idx" ON "Registration"("volunteerId");
CREATE INDEX IF NOT EXISTS "DeliveryOutcome_createdAt_idx" ON "DeliveryOutcome"("createdAt");
