-- CreateTable
CREATE TABLE "McpChangeProposal" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "eventId" TEXT NOT NULL,
    "grantId" TEXT,
    "clientName" TEXT NOT NULL,
    "operations" JSONB NOT NULL,
    "baseline" JSONB NOT NULL,
    "preview" JSONB NOT NULL,
    "revision" INTEGER NOT NULL DEFAULT 1,
    "digest" TEXT NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "McpChangeProposal_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "McpChangeProposal_organizationId_expiresAt_idx" ON "McpChangeProposal"("organizationId", "expiresAt");

-- CreateIndex
CREATE INDEX "McpChangeProposal_eventId_idx" ON "McpChangeProposal"("eventId");

-- CreateIndex
CREATE INDEX "McpChangeProposal_expiresAt_idx" ON "McpChangeProposal"("expiresAt");

-- AddForeignKey
ALTER TABLE "McpChangeProposal" ADD CONSTRAINT "McpChangeProposal_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "McpChangeProposal" ADD CONSTRAINT "McpChangeProposal_eventId_fkey" FOREIGN KEY ("eventId") REFERENCES "Event"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "McpChangeProposal" ADD CONSTRAINT "McpChangeProposal_grantId_fkey" FOREIGN KEY ("grantId") REFERENCES "McpGrant"("id") ON DELETE SET NULL ON UPDATE CASCADE;

