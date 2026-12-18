// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { NO_STORE, authorizationServerMetadata, notFound, servesMcp } from "@/lib/mcp-http"
import { mcpGloballyEnabled } from "@/lib/mcp-oauth-store"

/** RFC 8414 metadata of the authorisation server of the MCP connector (#1742). 404 while it is closed. */
export const dynamic = "force-dynamic"

export async function GET(req: Request) {
  if (!servesMcp(req) || !(await mcpGloballyEnabled())) return notFound()
  return Response.json(authorizationServerMetadata(), { headers: { ...NO_STORE, "Access-Control-Allow-Origin": "*" } })
}
