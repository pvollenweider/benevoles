-- Checks the existing rows, in its own migration: the tables stay writable meanwhile.
ALTER TABLE "Event" VALIDATE CONSTRAINT "Event_kind_check";
ALTER TABLE "Organization" VALIDATE CONSTRAINT "Organization_eventKindDefault_check";
