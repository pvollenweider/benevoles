-- Checks the existing rows, in its own migration: sign-ups go on while it reads the table.
ALTER TABLE "Registration" VALIDATE CONSTRAINT "Registration_source_check";
