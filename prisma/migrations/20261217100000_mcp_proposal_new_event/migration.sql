-- A proposal can create an event (#1742, lot 5b): no event yet.
ALTER TABLE "McpChangeProposal" ALTER COLUMN "eventId" DROP NOT NULL;
