-- The organisation's notes to a poste, naming nobody (#1928).
-- CreateTable
CREATE TABLE "PosteNote" (
    "id" TEXT NOT NULL,
    "eventId" TEXT NOT NULL,
    "roleName" TEXT NOT NULL,
    "text" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PosteNote_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "PosteNote_eventId_roleName_createdAt_idx" ON "PosteNote"("eventId", "roleName", "createdAt");

-- CreateIndex
CREATE INDEX "PosteNote_createdAt_idx" ON "PosteNote"("createdAt");

-- AddForeignKey
ALTER TABLE "PosteNote" ADD CONSTRAINT "PosteNote_eventId_fkey" FOREIGN KEY ("eventId") REFERENCES "Event"("id") ON DELETE CASCADE ON UPDATE CASCADE;
