// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

/** What the operator's and the owners' requests about the beta do, or why they are refused. On the server only. */
import { frenchTexts, serverTexts } from "@/i18n/answers"
import { BETA_CAPABILITIES, idList, isOpenableCapability, parseOpenCapabilities, type BetaCapabilityId, type BetaRegistry } from "./beta-capabilities"

const operator = frenchTexts("operatorAnswers")
const settings = serverTexts("settingsAnswers")

/**
 * The operator's request (`{ open: string[] }`): the full list of capabilities to keep open. Unlike
 * a stored value, an id that cannot be opened is refused, so the screen never pretends it opened it.
 */
export function parseCapabilityRequest(body: unknown, registry: BetaRegistry = BETA_CAPABILITIES): { ok: true; open: BetaCapabilityId[] } | { ok: false; error: string } {
  const list = idList(body)
  if (!list || list.some((id) => typeof id !== "string")) return { ok: false, error: operator("beta.list") }
  if (list.some((id) => !isOpenableCapability(id, registry))) return { ok: false, error: operator("beta.unknown") }
  return { ok: true, open: parseOpenCapabilities(list, registry) }
}

export type BetaOptInDecision =
  | { ok: true; change: "opt_in" | "opt_out" | null }
  | { ok: false; status: 400 | 409; error: string }

/**
 * What an owner's request does. Joining needs something open to try; leaving is always possible.
 * Asking for the current state again changes nothing (no log entry). Neither touches an event.
 */
export function decideBetaOptIn(optedIn: boolean, request: unknown, openCapabilities: readonly string[]): BetaOptInDecision {
  const wanted = (request as { optIn?: unknown } | null | undefined)?.optIn
  if (typeof wanted !== "boolean") return { ok: false, status: 400, error: settings("beta.choice") }
  if (wanted === optedIn) return { ok: true, change: null }
  if (wanted && openCapabilities.length === 0) return { ok: false, status: 409, error: settings("beta.nothingOpen") }
  return { ok: true, change: wanted ? "opt_in" : "opt_out" }
}
