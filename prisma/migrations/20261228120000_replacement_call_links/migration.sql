-- The links of the replacement calls (#1927): one per person and shift, only the token's hash.
CREATE TABLE "ReplacementCallLink" (
    "id" TEXT NOT NULL,
    "eventId" TEXT NOT NULL,
    "shiftId" TEXT NOT NULL,
    "poolMemberId" TEXT NOT NULL,
    "tokenHash" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ReplacementCallLink_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "ReplacementCallLink_tokenHash_key" ON "ReplacementCallLink"("tokenHash");
CREATE INDEX "ReplacementCallLink_eventId_idx" ON "ReplacementCallLink"("eventId");
CREATE INDEX "ReplacementCallLink_shiftId_idx" ON "ReplacementCallLink"("shiftId");
CREATE INDEX "ReplacementCallLink_poolMemberId_idx" ON "ReplacementCallLink"("poolMemberId");

ALTER TABLE "ReplacementCallLink" ADD CONSTRAINT "ReplacementCallLink_eventId_fkey" FOREIGN KEY ("eventId") REFERENCES "Event"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "ReplacementCallLink" ADD CONSTRAINT "ReplacementCallLink_shiftId_fkey" FOREIGN KEY ("shiftId") REFERENCES "Shift"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "ReplacementCallLink" ADD CONSTRAINT "ReplacementCallLink_poolMemberId_fkey" FOREIGN KEY ("poolMemberId") REFERENCES "ReplacementPoolMember"("id") ON DELETE CASCADE ON UPDATE CASCADE;
