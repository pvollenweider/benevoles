-- Monthly pattern of a recurring permanence (#1920): positions of the weekdays in the month
-- (1 to 4, -1 for the last). Additive with a default: existing rules keep their weekly pattern,
-- running pods that don't know the column keep working.
ALTER TABLE "ShiftRecurrence" ADD COLUMN "monthWeeks" INTEGER[] NOT NULL DEFAULT ARRAY[]::INTEGER[];
