-- Default language of an association, and fixed language of an event (#1981, beta capability
-- « languages »). Additive: null = French, and null = the browser's language. No table is rewritten.
ALTER TABLE "Organization" ADD COLUMN "defaultLanguage" TEXT;
ALTER TABLE "Event" ADD COLUMN "language" TEXT;
