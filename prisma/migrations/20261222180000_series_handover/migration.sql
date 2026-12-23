-- Handover of a registration series to another person (#1923, lot 5d).
CREATE TABLE "SeriesHandover" (
    "id" TEXT NOT NULL,
    "eventId" TEXT NOT NULL,
    "seriesId" TEXT NOT NULL,
    "volunteerId" TEXT NOT NULL,
    "recipientEmail" TEXT NOT NULL,
    "recipientId" TEXT,
    "tokenHash" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'open',
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "termsHash" TEXT,
    "acceptedAt" TIMESTAMP(3),
    "charterAcceptedHash" TEXT,
    "charterAcceptedAt" TIMESTAMP(3),
    "decidedById" TEXT,
    "decidedAt" TIMESTAMP(3),
    "appliedAt" TIMESTAMP(3),
    "newSeriesId" TEXT,
    "endedAt" TIMESTAMP(3),
    "endReason" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "SeriesHandover_pkey" PRIMARY KEY ("id")
);
ALTER TABLE "SeriesHandover" ADD CONSTRAINT "SeriesHandover_status_check" CHECK ("status" IN ('open', 'approval', 'applied', 'withdrawn', 'refused', 'expired', 'impossible'));

CREATE UNIQUE INDEX "SeriesHandover_tokenHash_key" ON "SeriesHandover"("tokenHash");
CREATE UNIQUE INDEX "SeriesHandover_series_live_key" ON "SeriesHandover"("seriesId") WHERE status IN ('open', 'approval');
CREATE INDEX "SeriesHandover_eventId_status_idx" ON "SeriesHandover"("eventId", "status");
CREATE INDEX "SeriesHandover_volunteerId_idx" ON "SeriesHandover"("volunteerId");
CREATE INDEX "SeriesHandover_recipientId_idx" ON "SeriesHandover"("recipientId");
CREATE INDEX "SeriesHandover_status_expiresAt_idx" ON "SeriesHandover"("status", "expiresAt");

ALTER TABLE "SeriesHandover" ADD CONSTRAINT "SeriesHandover_eventId_fkey" FOREIGN KEY ("eventId") REFERENCES "Event"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "SeriesHandover" ADD CONSTRAINT "SeriesHandover_seriesId_fkey" FOREIGN KEY ("seriesId") REFERENCES "RegistrationSeries"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "SeriesHandover" ADD CONSTRAINT "SeriesHandover_volunteerId_fkey" FOREIGN KEY ("volunteerId") REFERENCES "Volunteer"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "SeriesHandover" ADD CONSTRAINT "SeriesHandover_recipientId_fkey" FOREIGN KEY ("recipientId") REFERENCES "Volunteer"("id") ON DELETE SET NULL ON UPDATE CASCADE;
