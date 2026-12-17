-- Audit E3: refused MCP calls get an access log line too, with why they were refused.
ALTER TABLE "McpAccessLog" ADD COLUMN "outcome" TEXT NOT NULL DEFAULT 'ok';
