// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { NO_STORE, notFound, protectedResourceMetadata, servesMcp } from "@/lib/mcp-http"
import { mcpGloballyEnabled } from "@/lib/mcp-oauth-store"

/** RFC 9728 metadata of the organiser MCP endpoint (#1742). 404 while the connector is closed. */
export const dynamic = "force-dynamic"

export async function GET(req: Request) {
  if (!servesMcp(req) || !(await mcpGloballyEnabled())) return notFound()
  return Response.json(protectedResourceMetadata(), { headers: { ...NO_STORE, "Access-Control-Allow-Origin": "*" } })
}
