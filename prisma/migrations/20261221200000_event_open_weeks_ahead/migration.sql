-- Rolling opening window (#1922): shifts open N weeks ahead; null keeps every shift open.
ALTER TABLE "Event" ADD COLUMN "openWeeksAhead" INTEGER;
ALTER TABLE "Event" ADD CONSTRAINT "Event_openWeeksAhead_range" CHECK ("openWeeksAhead" IS NULL OR ("openWeeksAhead" BETWEEN 1 AND 52));
