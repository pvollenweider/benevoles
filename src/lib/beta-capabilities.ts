// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { dateText } from "@/lib/dates"
import { orgLinksOpen } from "./org-lifecycle"

/**
 * Beta access to advanced features (#1168): one gate shared by every capability still in the beta
 * programme (swaps, dated availability, drafts). For those, three levels are required:
 *
 * 1. operator: the capability is open for trial (PlatformSetting `beta.capabilities`, super admin
 *    space, « Fonctions bêta »), and shipped in this version of the code;
 * 2. organisation: an owner turned on the beta in Paramètres (`Organization.betaOptInAt`), and the
 *    organisation is active and not suspended;
 * 3. event: each capability has its own event option, offered only when levels 1 and 2 allow it
 *    (added by the lot that ships the capability).
 *
 * A capability that left the beta programme is marked `graduated` (#1311): it stays in the registry
 * so the type and the event options keep working, but the operator can no longer open it and no
 * organisation needs to join the beta. Only the organisation level remains (active, not suspended):
 * `betaAdoptionAllowed` answers it, so `canAdoptBeta` stays the single server entry point. Stored
 * ids of graduated capabilities are ignored when reading the open list, and kept by
 * `storedOpenList` like any id this version cannot manage: saving the operator screen never loses
 * them, and an older pod serving during a rollout still understands them.
 *
 * Contract for the lots that use it (BE06): `betaAdoptionAllowed` (and its loader `canAdoptBeta`
 * in beta-access.ts) gates NEW adoptions only. An event that already adopted a capability keeps
 * using it after the organisation leaves the beta or the operator closes the capability: callers
 * check « already adopted » first and never hide, disable or delete what is in use. Closing a
 * capability is the operator's emergency stop for new adoptions, nothing more.
 *
 * Not a plan, quota or permission builder: no per-user flag, no pricing. Pure and Prisma-free, so
 * client components can read the labels.
 */

export type BetaCapability = {
  label: string
  description: string
  /**
   * Whether this version of the code contains the capability. False until the lot that builds it
   * is merged (that lot flips it): the operator cannot open it, a stored « open » is ignored and
   * nobody can adopt it, so no owner is ever promised a feature that does not exist yet.
   */
  shipped: boolean
  /**
   * A capability that left the beta programme and is available to every active organisation
   * (#1311): never opened by the operator, never listed, never requiring `betaOptInAt`. Its event
   * option is still per event, off by default.
   */
  graduated?: boolean
}

export type BetaRegistry = Record<string, BetaCapability>

/** Every declared capability: still in the beta, or graduated and available to all. */
export const BETA_CAPABILITIES = {
  // #1147: the event option « Organiser les postes par secteurs » (src/lib/sectors.ts). Left the
  // beta programme in #1311: available to every active organisation, per event, off by default.
  sectors: {
    label: "Secteurs",
    description: "Regrouper plusieurs postes sous une même coordination.",
    shipped: true,
    graduated: true,
  },
  // #1169: a leader responsible for a whole sector (src/lib/leader-scope.ts). Needs an event that
  // adopted sectors; graduated with them in #1311.
  sectorLeaders: {
    label: "Responsables de secteur",
    description: "Confier tous les postes d'un secteur à un même responsable, en lecture seule.",
    shipped: true,
    graduated: true,
  },
  // #1174: the event option « Autoriser les demandes d'échange de créneaux » (src/lib/shift-swaps.ts),
  // with « Mes inscriptions », the organisers' approvals and the emails.
  shiftSwaps: {
    label: "Échanges de créneaux",
    description: "Permettre à deux bénévoles inscrits sur le même poste d'échanger leurs créneaux.",
    shipped: true,
  },
  // #1171: the event option « Protection des pauses et de la charge » (src/lib/workload-policy.ts),
  // its card on the event's information page, the findings on every assignment screen and the
  // organisation's default for new events.
  workloadProtection: {
    label: "Protection des pauses et de la charge",
    description: "Refuser toute affectation qui dépasse les limites de travail continu, de charge, de repos ou d'attente fixées pour l'événement.",
    shipped: true,
  },
  // #1146, lot A: the event option « Recueillir les disponibilités pour cet événement »
  // (src/lib/event-availability*.ts), the link « Indiquer mes disponibilités » and the organisers'
  // page « Disponibilités ». Drafts and publication (lots B, C) are not part of it yet.
  availability: {
    label: "Disponibilités datées",
    description: "Demander à chaque membre ses plages libres, date par date, par un lien personnel, et voir qui a répondu.",
    shipped: true,
  },
  // #1172: « Générer une proposition » on the page « Affectations en brouillon »: a proposal written
  // into the drafts, never published (src/lib/proposal-*.ts). Needs an event that uses dated
  // availability and a complete workload protection. Not shipped until its last lot is merged.
  assignmentProposals: {
    label: "Proposition d'affectations",
    description: "Proposer une répartition des créneaux en brouillon, selon les disponibilités, les règles de l'événement et l'objectif d'heures de chacun ; rien n'est publié sans vous.",
    shipped: true,
  },
  // #1742: the owner's switch « Activer les assistants IA » (Paramètres › Assistants IA): an AI
  // assistant reads the organisation's events, shifts and registrations on an organiser's behalf,
  // read-only (src/lib/mcp-*.ts). An organisation that already switched it on keeps it.
  aiAssistants: {
    label: "Assistants IA",
    description: "Autoriser un assistant IA, comme Claude, à lire les événements, les créneaux et les inscriptions de l'organisation, sans rien pouvoir modifier.",
    shipped: true,
  },
} as const satisfies BetaRegistry

export type BetaCapabilityId = keyof typeof BETA_CAPABILITIES

export const BETA_CAPABILITY_IDS = Object.keys(BETA_CAPABILITIES) as BetaCapabilityId[]

/** The PlatformSetting row holding the operator's list (value `{ open: string[] }`). */
export const BETA_SETTING_KEY = "beta.capabilities"

export function isBetaCapabilityId(id: unknown, registry: BetaRegistry = BETA_CAPABILITIES): id is BetaCapabilityId {
  return typeof id === "string" && Object.prototype.hasOwnProperty.call(registry, id)
}

/**
 * Whether the operator may open `id` in this version: a known capability that is shipped and still
 * in the beta programme. A graduated capability is never openable, so a stored id of it is ignored
 * when the open list is read.
 */
export function isOpenableCapability(id: unknown, registry: BetaRegistry = BETA_CAPABILITIES): id is BetaCapabilityId {
  return isBetaCapabilityId(id, registry) && registry[id].shipped === true && registry[id].graduated !== true
}

/** The capabilities « Fonctions bêta » lists and the operator may open: shipped, not graduated. */
export const OPENABLE_CAPABILITY_IDS = BETA_CAPABILITY_IDS.filter((id) => isOpenableCapability(id))

function idList(value: unknown): unknown[] | null {
  const list = Array.isArray(value) ? value : (value as { open?: unknown } | null | undefined)?.open
  return Array.isArray(list) ? list : null
}

/**
 * The capabilities effectively open, from the stored value: openable ids only, each once, in the
 * registry's order. Anything else (unknown id, a capability removed from the code or not shipped
 * yet, a malformed value, no row) is ignored: it never opens anything.
 */
export function parseOpenCapabilities(value: unknown, registry: BetaRegistry = BETA_CAPABILITIES): BetaCapabilityId[] {
  const list = idList(value)
  if (!list) return []
  const wanted = new Set(list.filter((id) => isOpenableCapability(id, registry)))
  return (Object.keys(registry) as BetaCapabilityId[]).filter((id) => wanted.has(id))
}

/**
 * The operator's request (`{ open: string[] }`): the full list of capabilities to keep open. Unlike
 * a stored value, an id that cannot be opened is refused, so the screen never pretends it opened it.
 */
export function parseCapabilityRequest(body: unknown, registry: BetaRegistry = BETA_CAPABILITIES): { ok: true; open: BetaCapabilityId[] } | { ok: false; error: string } {
  const list = idList(body)
  if (!list || list.some((id) => typeof id !== "string")) return { ok: false, error: "Indiquez la liste des fonctions à ouvrir." }
  if (list.some((id) => !isOpenableCapability(id, registry))) return { ok: false, error: "Cette fonction n'existe pas ou n'est pas disponible dans cette version." }
  return { ok: true, open: parseOpenCapabilities(list, registry) }
}

/**
 * The list to store for the operator's new open list: those ids, plus the stored ids this version
 * cannot open (another version's capability during a deploy, one not shipped here), kept as they
 * were so that saving this screen never closes what it does not show.
 */
export function storedOpenList(open: readonly BetaCapabilityId[], stored: unknown, registry: BetaRegistry = BETA_CAPABILITIES): string[] {
  const kept = (idList(stored) ?? []).filter((id): id is string => typeof id === "string" && !isOpenableCapability(id, registry))
  return [...new Set([...open, ...kept])]
}

/** What the operator's change opens and closes, for the operator log. */
export function capabilityChanges(before: readonly BetaCapabilityId[], after: readonly BetaCapabilityId[]): { opened: BetaCapabilityId[]; closed: BetaCapabilityId[] } {
  return {
    opened: after.filter((id) => !before.includes(id)),
    closed: before.filter((id) => !after.includes(id)),
  }
}

export type BetaOrgState = {
  active: boolean
  suspendedAt: Date | string | null
  betaOptInAt: Date | string | null
}

/**
 * Whether the organisation may adopt `capabilityId` on a new event (or switch it on for an event
 * that does not use it yet). A capability still in the beta needs the operator's open list and the
 * organisation's opt-in; a graduated one needs only an organisation whose links are open (active
 * and not suspended). Levels 1 and 2 only; see the contract above for what is already in use.
 */
export function betaAdoptionAllowed(org: BetaOrgState | null | undefined, openCapabilities: readonly string[], capabilityId: string, registry: BetaRegistry = BETA_CAPABILITIES): boolean {
  if (!isBetaCapabilityId(capabilityId, registry)) return false
  const capability = registry[capabilityId]
  if (capability.shipped !== true) return false
  if (capability.graduated === true) return orgLinksOpen(org)
  if (!openCapabilities.includes(capabilityId)) return false
  return orgLinksOpen(org) && !!org?.betaOptInAt
}

/**
 * Whether Paramètres shows the beta card: while something is open to try, or while the
 * organisation takes part (so that it can always leave). Otherwise the page is exactly what it
 * was before the beta existed (BE01).
 */
export function betaCardVisible(openCapabilities: readonly string[], optedIn: boolean): boolean {
  return optedIn || openCapabilities.length > 0
}

export type BetaOptInDecision =
  | { ok: true; change: "opt_in" | "opt_out" | null }
  | { ok: false; status: 400 | 409; error: string }

export const BETA_NOTHING_OPEN_ERROR = "Aucune fonction bêta n'est ouverte à l'essai pour le moment."

/**
 * What an owner's request does. Joining needs something open to try; leaving is always possible.
 * Asking for the current state again changes nothing (no log entry). Neither touches an event.
 */
export function decideBetaOptIn(optedIn: boolean, request: unknown, openCapabilities: readonly string[]): BetaOptInDecision {
  const wanted = (request as { optIn?: unknown } | null | undefined)?.optIn
  if (typeof wanted !== "boolean") return { ok: false, status: 400, error: "Indiquez s'il faut activer ou non les fonctions bêta." }
  if (wanted === optedIn) return { ok: true, change: null }
  if (wanted && openCapabilities.length === 0) return { ok: false, status: 409, error: BETA_NOTHING_OPEN_ERROR }
  return { ok: true, change: wanted ? "opt_in" : "opt_out" }
}

// ── Texts of the Paramètres card (owners) and of the organisers' read-only row ────────────────

export type BetaParticipation = { optedIn: boolean; optedInAt: string | null; optedInByName: string | null }

export const BETA_SWITCH_LABEL = "Essayer les fonctions avancées en bêta"

const dateLabel = (iso: string, timeZone: string) => dateText(new Date(iso), "fr", { timeZone, day: "numeric", month: "long", year: "numeric" })

/** The state line above the switch: since when, and who turned it on when the account still exists. */
export function betaStateSentence(p: BetaParticipation, timeZone: string): string {
  if (!p.optedIn) return "Votre organisation ne participe pas à la bêta."
  const since = p.optedInAt ? ` depuis le ${dateLabel(p.optedInAt, timeZone)}` : ""
  const name = p.optedInByName?.trim()
  return `Votre organisation participe à la bêta${since}${name ? ` (activée par ${name})` : ""}.`
}

/** The switch's description: what turning it on or off does, or why it cannot be turned on. */
export function betaSwitchHint(optedIn: boolean, somethingOpen: boolean): string {
  if (optedIn) return "Ne plus activer de nouvelles fonctions bêta : désactivez l'interrupteur. Ce que vos événements utilisent déjà continue de fonctionner, rien n'est supprimé. Vous pourrez revenir à la bêta plus tard."
  if (!somethingOpen) return "Vous pourrez participer de nouveau dès qu'une fonction sera ouverte à l'essai."
  return "Vos événements existants ne changent pas : chaque fonction se choisit ensuite dans les paramètres de l'événement. Rien n'est envoyé à vos bénévoles."
}

/** The organisers' read-only row « Participation à la bêta ». */
export function betaReadOnlyValue(p: BetaParticipation, timeZone: string): string {
  if (!p.optedIn) return "non"
  return p.optedInAt ? `oui, depuis le ${dateLabel(p.optedInAt, timeZone)}` : "oui"
}
