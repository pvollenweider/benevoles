-- Series asked on the public form before the address is proven (#1921). Additive column and
-- foreign key; the one-live-series index now covers active series only (a pending request, maybe
-- by someone else, never blocks the person). The index is narrowed, never widened: no existing
-- row can violate it.
ALTER TABLE "RegistrationSeries" ADD COLUMN "signupConfirmationId" TEXT;
ALTER TABLE "RegistrationSeries" ADD CONSTRAINT "RegistrationSeries_signupConfirmationId_fkey" FOREIGN KEY ("signupConfirmationId") REFERENCES "SignupConfirmation"("id") ON DELETE SET NULL ON UPDATE CASCADE;
CREATE INDEX "RegistrationSeries_signupConfirmationId_idx" ON "RegistrationSeries"("signupConfirmationId");
DROP INDEX "RegistrationSeries_live_key";
CREATE UNIQUE INDEX "RegistrationSeries_live_key" ON "RegistrationSeries"("volunteerId", "recurrenceId", "startTime") WHERE status = 'active';
