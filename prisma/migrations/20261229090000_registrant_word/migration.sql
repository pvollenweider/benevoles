-- How an organisation calls the people who sign up (#1919): « benevole » (default) or « membre ».
-- Additive: a constant default fills the existing rows without rewriting the table.
ALTER TABLE "Organization" ADD COLUMN "registrantWord" TEXT NOT NULL DEFAULT 'benevole';
ALTER TABLE "Organization" ADD CONSTRAINT "Organization_registrantWord_check" CHECK ("registrantWord" IN ('benevole', 'membre')) NOT VALID;
