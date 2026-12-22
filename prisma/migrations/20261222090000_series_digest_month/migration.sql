-- Monthly digest of a series (#1933, lot 4b): the last month whose digest was sent for the
-- person and event of this series, "YYYY-MM". Claimed for all the person's series of the event
-- together, so one digest goes per person, event and month.
ALTER TABLE "RegistrationSeries" ADD COLUMN "digestMonth" TEXT;
ALTER TABLE "RegistrationSeries" ADD CONSTRAINT "RegistrationSeries_digestMonth_check" CHECK ("digestMonth" IS NULL OR "digestMonth" ~ '^[0-9]{4}-(0[1-9]|1[0-2])$');
