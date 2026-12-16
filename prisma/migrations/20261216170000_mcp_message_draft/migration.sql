-- MCP lot 4: message drafts prepared by an assistant, sent by the organiser (#1742).
-- CreateTable
CREATE TABLE "McpMessageDraft" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "eventId" TEXT NOT NULL,
    "grantId" TEXT,
    "clientName" TEXT NOT NULL,
    "subject" TEXT NOT NULL,
    "message" TEXT NOT NULL,
    "audience" JSONB NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "McpMessageDraft_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "McpMessageDraft_organizationId_expiresAt_idx" ON "McpMessageDraft"("organizationId", "expiresAt");

-- CreateIndex
CREATE INDEX "McpMessageDraft_eventId_idx" ON "McpMessageDraft"("eventId");

-- CreateIndex
CREATE INDEX "McpMessageDraft_expiresAt_idx" ON "McpMessageDraft"("expiresAt");

-- AddForeignKey
ALTER TABLE "McpMessageDraft" ADD CONSTRAINT "McpMessageDraft_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "McpMessageDraft" ADD CONSTRAINT "McpMessageDraft_eventId_fkey" FOREIGN KEY ("eventId") REFERENCES "Event"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "McpMessageDraft" ADD CONSTRAINT "McpMessageDraft_grantId_fkey" FOREIGN KEY ("grantId") REFERENCES "McpGrant"("id") ON DELETE SET NULL ON UPDATE CASCADE;

