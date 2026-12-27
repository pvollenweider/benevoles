-- People who agreed to be written to when a place frees up (#1927): off for every existing event.
ALTER TABLE "Event" ADD COLUMN "replacementCallsEnabled" BOOLEAN NOT NULL DEFAULT false;

CREATE TABLE "ReplacementPoolMember" (
    "id" TEXT NOT NULL,
    "eventId" TEXT NOT NULL,
    "volunteerId" TEXT NOT NULL,
    "joinedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ReplacementPoolMember_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "ReplacementPoolMember_eventId_volunteerId_key" ON "ReplacementPoolMember"("eventId", "volunteerId");
CREATE INDEX "ReplacementPoolMember_volunteerId_idx" ON "ReplacementPoolMember"("volunteerId");

ALTER TABLE "ReplacementPoolMember" ADD CONSTRAINT "ReplacementPoolMember_eventId_fkey" FOREIGN KEY ("eventId") REFERENCES "Event"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "ReplacementPoolMember" ADD CONSTRAINT "ReplacementPoolMember_volunteerId_fkey" FOREIGN KEY ("volunteerId") REFERENCES "Volunteer"("id") ON DELETE CASCADE ON UPDATE CASCADE;
