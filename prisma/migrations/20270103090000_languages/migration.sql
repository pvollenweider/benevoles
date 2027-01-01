-- English (#1981, beta capability « languages »): the languages an association offers besides French,
-- and the one a person reads. Additive: a constant default or null, no table is rewritten.
ALTER TABLE "Organization" ADD COLUMN "languages" TEXT[] DEFAULT ARRAY[]::TEXT[];
ALTER TABLE "Volunteer" ADD COLUMN "language" TEXT;
ALTER TABLE "AdminUser" ADD COLUMN "language" TEXT;
