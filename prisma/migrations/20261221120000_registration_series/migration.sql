-- Sign-up to a series of dates (#1921): additive only. Old pods ignore the new tables and the
-- nullable Registration.seriesId. A member erased or merged by an old pod during the rollout keeps
-- its series row: the next production pass stops it (erased) or leaves it to the merge's record.

ALTER TABLE "Registration" ADD COLUMN "seriesId" TEXT;

CREATE TABLE "RegistrationSeries" (
    "id" TEXT NOT NULL,
    "eventId" TEXT NOT NULL,
    "volunteerId" TEXT NOT NULL,
    "recurrenceId" TEXT,
    "startTime" TEXT NOT NULL,
    "fromDay" TIMESTAMP(3) NOT NULL,
    "untilDay" TIMESTAMP(3),
    "status" TEXT NOT NULL DEFAULT 'active',
    "stoppedAt" TIMESTAMP(3),
    "reminderMode" TEXT,
    "source" TEXT NOT NULL DEFAULT 'public_form',
    "charterAcceptedHash" TEXT,
    "charterAcceptedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "RegistrationSeries_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "RegistrationSeriesDate" (
    "id" TEXT NOT NULL,
    "seriesId" TEXT NOT NULL,
    "day" TIMESTAMP(3) NOT NULL,
    "outcome" TEXT NOT NULL,
    "reason" TEXT,
    "registrationId" TEXT,
    "notifiedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "RegistrationSeriesDate_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "RegistrationSeries_eventId_idx" ON "RegistrationSeries"("eventId");
CREATE INDEX "RegistrationSeries_volunteerId_idx" ON "RegistrationSeries"("volunteerId");
CREATE INDEX "RegistrationSeries_recurrenceId_idx" ON "RegistrationSeries"("recurrenceId");
CREATE INDEX "RegistrationSeries_status_idx" ON "RegistrationSeries"("status");
CREATE INDEX "RegistrationSeriesDate_registrationId_idx" ON "RegistrationSeriesDate"("registrationId");
CREATE INDEX "RegistrationSeriesDate_seriesId_notifiedAt_idx" ON "RegistrationSeriesDate"("seriesId", "notifiedAt");
CREATE UNIQUE INDEX "RegistrationSeriesDate_seriesId_day_key" ON "RegistrationSeriesDate"("seriesId", "day");
CREATE INDEX "Registration_seriesId_idx" ON "Registration"("seriesId");

ALTER TABLE "Registration" ADD CONSTRAINT "Registration_seriesId_fkey" FOREIGN KEY ("seriesId") REFERENCES "RegistrationSeries"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "RegistrationSeries" ADD CONSTRAINT "RegistrationSeries_eventId_fkey" FOREIGN KEY ("eventId") REFERENCES "Event"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "RegistrationSeries" ADD CONSTRAINT "RegistrationSeries_volunteerId_fkey" FOREIGN KEY ("volunteerId") REFERENCES "Volunteer"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "RegistrationSeries" ADD CONSTRAINT "RegistrationSeries_recurrenceId_fkey" FOREIGN KEY ("recurrenceId") REFERENCES "ShiftRecurrence"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "RegistrationSeriesDate" ADD CONSTRAINT "RegistrationSeriesDate_seriesId_fkey" FOREIGN KEY ("seriesId") REFERENCES "RegistrationSeries"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "RegistrationSeriesDate" ADD CONSTRAINT "RegistrationSeriesDate_registrationId_fkey" FOREIGN KEY ("registrationId") REFERENCES "Registration"("id") ON DELETE SET NULL ON UPDATE CASCADE;
