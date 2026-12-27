-- One more allowed value of Registration.source, « replacement_call » (#1927): a place taken by
-- answering a replacement call. Validated by the next migration, without blocking the table.
ALTER TABLE "Registration" DROP CONSTRAINT "Registration_source_check";
ALTER TABLE "Registration" ADD CONSTRAINT "Registration_source_check" CHECK ("source" IN ('public_form', 'admin_manual', 'admin_draft', 'replacement_call')) NOT VALID;
