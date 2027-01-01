// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { frenchAnswers } from "@/i18n/answers"
import type { McpScope } from "./mcp-oauth"

const say = frenchAnswers("assistantRights")

/**
 * What a right lets an assistant do, on the consent page, in the settings and in the connector's own
 * answer. « read:contacts » and « read:answers » also give the person's first and last name, even
 * without read:registrations: their labels say so (audit E4). On the server only.
 */
export const mcpScopeLabel = (scope: McpScope): string => say(`scopes.${scope}`)
