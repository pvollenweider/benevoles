-- Checks the existing rows, in its own migration: the table stays writable meanwhile.
ALTER TABLE "Organization" VALIDATE CONSTRAINT "Organization_registrantWord_check";
