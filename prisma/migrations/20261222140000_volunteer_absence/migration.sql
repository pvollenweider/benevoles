-- A person's long absence from the organisation (#1923, lot 5a). Additive: a new table only.

-- CreateTable
CREATE TABLE "VolunteerAbsence" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "volunteerId" TEXT NOT NULL,
    "fromDay" TIMESTAMP(3) NOT NULL,
    "untilDay" TIMESTAMP(3) NOT NULL,
    "createdByType" TEXT NOT NULL DEFAULT 'volunteer',
    "createdById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "VolunteerAbsence_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "VolunteerAbsence_volunteerId_untilDay_idx" ON "VolunteerAbsence"("volunteerId", "untilDay");
CREATE INDEX "VolunteerAbsence_organizationId_untilDay_idx" ON "VolunteerAbsence"("organizationId", "untilDay");

-- AddForeignKey
ALTER TABLE "VolunteerAbsence" ADD CONSTRAINT "VolunteerAbsence_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "VolunteerAbsence" ADD CONSTRAINT "VolunteerAbsence_volunteerId_fkey" FOREIGN KEY ("volunteerId") REFERENCES "Volunteer"("id") ON DELETE CASCADE ON UPDATE CASCADE;
