-- Scheduled production of the series (#1921): additive. lastPassAt orders the hourly pass (oldest
-- first), leaseUntil keeps two passes off the same series. Old pods ignore both columns.
ALTER TABLE "RegistrationSeries" ADD COLUMN "lastPassAt" TIMESTAMP(3);
ALTER TABLE "RegistrationSeries" ADD COLUMN "leaseUntil" TIMESTAMP(3);
CREATE INDEX "RegistrationSeries_status_lastPassAt_idx" ON "RegistrationSeries"("status", "lastPassAt");
