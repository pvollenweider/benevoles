-- Alert to the organisers when a shift is still below its minimum (#1924): days before the shift,
-- null = off (every existing event). The table keeps which shifts were already alerted.
ALTER TABLE "Event" ADD COLUMN "minimumAlertDays" INTEGER;
ALTER TABLE "Event" ADD CONSTRAINT "Event_minimumAlertDays_range" CHECK ("minimumAlertDays" IS NULL OR ("minimumAlertDays" BETWEEN 1 AND 3));

CREATE TABLE "ShiftMinimumAlert" (
    "shiftId" TEXT NOT NULL,
    "alertedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ShiftMinimumAlert_pkey" PRIMARY KEY ("shiftId")
);

ALTER TABLE "ShiftMinimumAlert" ADD CONSTRAINT "ShiftMinimumAlert_shiftId_fkey" FOREIGN KEY ("shiftId") REFERENCES "Shift"("id") ON DELETE CASCADE ON UPDATE CASCADE;
