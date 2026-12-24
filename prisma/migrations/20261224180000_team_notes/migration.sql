-- Notes between the successive teams of a poste (#1928): off for every existing event.
ALTER TABLE "Event" ADD COLUMN "teamNotesEnabled" BOOLEAN NOT NULL DEFAULT false;

CREATE TABLE "TeamNote" (
    "id" TEXT NOT NULL,
    "eventId" TEXT NOT NULL,
    "shiftId" TEXT NOT NULL,
    "volunteerId" TEXT NOT NULL,
    "text" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "TeamNote_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "TeamNote_eventId_createdAt_idx" ON "TeamNote"("eventId", "createdAt");
CREATE INDEX "TeamNote_shiftId_idx" ON "TeamNote"("shiftId");
CREATE INDEX "TeamNote_volunteerId_idx" ON "TeamNote"("volunteerId");
CREATE INDEX "TeamNote_createdAt_idx" ON "TeamNote"("createdAt");

ALTER TABLE "TeamNote" ADD CONSTRAINT "TeamNote_eventId_fkey" FOREIGN KEY ("eventId") REFERENCES "Event"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "TeamNote" ADD CONSTRAINT "TeamNote_shiftId_fkey" FOREIGN KEY ("shiftId") REFERENCES "Shift"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "TeamNote" ADD CONSTRAINT "TeamNote_volunteerId_fkey" FOREIGN KEY ("volunteerId") REFERENCES "Volunteer"("id") ON DELETE CASCADE ON UPDATE CASCADE;
