-- What an event is (#2049): « benevolat » (default, every existing event) or « activite », and the
-- kind a new event of an organisation starts with.
-- Additive: a constant default fills the existing rows without rewriting the tables.
ALTER TABLE "Event" ADD COLUMN "kind" TEXT NOT NULL DEFAULT 'benevolat';
ALTER TABLE "Event" ADD CONSTRAINT "Event_kind_check" CHECK ("kind" IN ('benevolat', 'activite')) NOT VALID;
ALTER TABLE "Organization" ADD COLUMN "eventKindDefault" TEXT NOT NULL DEFAULT 'benevolat';
ALTER TABLE "Organization" ADD CONSTRAINT "Organization_eventKindDefault_check" CHECK ("eventKindDefault" IN ('benevolat', 'activite')) NOT VALID;
