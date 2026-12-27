-- A place held outside volunteering (#1929): employee, intern, civic service. Additive, with a
-- constant default: existing rows stay volunteering and running pods keep writing without it.
ALTER TABLE "Registration" ADD COLUMN "outsideVolunteering" BOOLEAN NOT NULL DEFAULT false;
