// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

/**
 * « Ce qui demande votre attention » on the dashboard (#372): situations an admin should act on,
 * derived from the data, each linking to where it's resolved. Pure: the dashboard loads the
 * facts (src/lib/attention-data.ts) and this decides what to say.
 *
 * Drafts are left out (the onboarding checklist covers setting an event up). Failed emails aren't
 * here yet: outbox rows aren't linked to an organization until #382.
 */

import { WORKLOAD_LIMITS } from "./workload"
import { APP_TIME_ZONE } from "./time-zone"
import { shiftStaffingState } from "./staffing"

const DAY = 24 * 60 * 60 * 1000
export const UNDERFILLED_WINDOW_DAYS = 7
export const OFFER_WARNING_HOURS = 12
export const INVITE_NUDGE_DAYS = 3
/** An ended event still published after this many days joins the grouped « archive them » item
 * (#1634): until then it keeps its own « L'archiver » line, the time for thank-yous, reports and
 * backups. Fixed, not a setting. */
export const ARCHIVE_GROUP_AFTER_DAYS = 30
/** Fewer events than this keep their own line. */
export const ARCHIVE_GROUP_MIN = 2

export type AttentionShift = { date: Date; capacity: number; active: number; /** Minimum of people (#949); null = the same as capacity. */ minVolunteers?: number | null }
export type AttentionEvent = {
  id: string
  title: string
  startDate: Date
  endDate: Date
  shifts: (AttentionShift & { roleName: string })[]
  leaderRoles: string[]
  /** Not done and past their due day in the organisation's zone (isMilestoneOverdue), by due date. */
  overdueMilestones: OverdueMilestone[]
  /** Invited people (invited more than INVITE_NUDGE_DAYS ago) still without a confirmed shift (#481). */
  unansweredInvites: number
  /** Volunteers with a workload warning on this event (#465), or over its protection's limits (#1171). */
  overloadedVolunteers?: number
  /**
   * How the event judges workload (#1171): the #465 warnings (default), its protection policy (the
   * people counted break a limit the event enforces), or a protection that does not parse.
   */
  workloadMode?: "warnings" | "policy" | "incomplete" | "off"
  /** Sign-up requests waiting for a decision on « Sur validation » shifts (#484). */
  pendingRequests?: number
}
/** `ownerName`: the milestone's owner (#985), null when it has none. */
export type OverdueMilestone = { title: string; ownerName: string | null }
/** Titles named in the message; the rest are counted (« et 2 autres »). */
export const OVERDUE_MILESTONES_LISTED = 3

/** « 2 jalons sont en retard : « A » (qui s'en occupe : Samira Diallo), « B ». » */
export function overdueMilestonesMessage(milestones: OverdueMilestone[]): string {
  const n = milestones.length
  const named = milestones.slice(0, OVERDUE_MILESTONES_LISTED)
    .map((m) => `« ${m.title} »${m.ownerName ? ` (qui s'en occupe : ${m.ownerName})` : ""}`)
  const rest = n - named.length
  const list = rest > 0 ? `${named.join(", ")} et ${rest} ${plural(rest, "autre", "autres")}` : named.join(", ")
  return `${n} ${plural(n, "jalon est en retard", "jalons sont en retard")} : ${list}.`
}

export type AttentionInput = {
  now: Date
  /** Published events only. */
  events: AttentionEvent[]
  /** Waitlist offers (status "offered") of the organization, with their expiry. */
  offers: { eventId: string; expiresAt: Date | null }[]
  /** Members whose current address needs checking because an important kind (confirmation,
   * waitlist offer, reminder) failed permanently (#599, owner decision 2026-10-04) — never for a
   * temporary incident alone. Org-wide, not tied to one event. */
  addressesToVerifyCount?: number
  /** IANA time zone of the organisation (#1580); defaults to APP_TIME_ZONE. */
  timeZone?: string
  /** What an AI assistant prepared and the organiser has not reviewed yet (#1742), any event. */
  assistantWork?: AssistantWork[]
}

/**
 * A message draft or a proposal an assistant prepared (#1742), waiting for the organiser: nothing
 * is sent or changed before they review it in the application. `eventId` null: a new event, whose
 * proposed title is `eventTitle`.
 */
export type AssistantWork = { kind: "draft" | "changes" | "new_event"; id: string; eventId: string | null; eventTitle: string; clientName: string }

export type AttentionItem = {
  id: string
  severity: "high" | "medium" | "low"
  eventTitle: string
  message: string
  action: string
  href: string
  /** Set when the action is archiving this event (#1098): the list shows a button that opens the
   * archive confirmation in place, not a link (`href` stays the event's overview). */
  archiveEventId?: string
  /** Set on the grouped item (#1634): the events ended for more than ARCHIVE_GROUP_AFTER_DAYS and
   * still published, oldest first. The list shows « Les archiver… » with a confirmation listing them. */
  archiveEvents?: ArchivableEvent[]
}

export type ArchivableEvent = { id: string; title: string; /** ISO date (YYYY-MM-DD), the last day. */ endDate: string }

const startOfUtcDay = (d: Date) => Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate())
function startOfDayInZone(d: Date, timeZone: string): number {
  const isoDay = d.toLocaleDateString("sv-SE", { timeZone })
  return Date.parse(`${isoDay}T00:00:00Z`)
}
const plural = (n: number, one: string, many: string) => (n > 1 ? many : one)

/** The assistants' names, in a sentence: « Claude », « Claude et ChatGPT ». */
function clientNames(work: AssistantWork[]): string {
  const names = [...new Set(work.map((w) => w.clientName))]
  return names.length > 1 ? `${names.slice(0, -1).join(", ")} et ${names[names.length - 1]}` : names[0]
}

/**
 * One item per event and kind of work (#1742): the drafts of an event, its proposed changes, each
 * proposed new event. Always named by the event, so the organiser knows which one it is about.
 */
export function assistantAttentionItems(work: AssistantWork[] = []): AttentionItem[] {
  const items: AttentionItem[] = []
  const groups = new Map<string, AssistantWork[]>()
  for (const w of work) {
    const key = w.kind === "new_event" ? `assistant-event:${w.id}` : `${w.kind === "draft" ? "assistant-drafts" : "assistant-changes"}:${w.eventId}`
    groups.set(key, [...(groups.get(key) ?? []), w])
  }
  for (const [id, list] of groups) {
    const first = list[0]
    const by = clientNames(list)
    const several = new Set(list.map((w) => w.clientName)).size > 1
    const n = list.length
    if (first.kind === "draft") {
      items.push({
        id, severity: "medium", eventTitle: first.eventTitle,
        message: `${by} ${several ? "ont" : "a"} préparé ${n} ${plural(n, "brouillon de message", "brouillons de message")}. Rien n'est envoyé avant que vous ${plural(n, "le relisiez et l'envoyiez", "les relisiez et les envoyiez")}.`,
        action: plural(n, "Relire le brouillon", "Relire les brouillons"), href: `/admin/events/${first.eventId}/message`,
      })
    } else if (first.kind === "changes") {
      items.push({
        id, severity: "medium", eventTitle: first.eventTitle,
        message: `${by} ${several ? "proposent" : "propose"} des changements à cet événement. Rien ne change avant que vous ${plural(n, "la relisiez et l'appliquiez", "les relisiez et les appliquiez")}.`,
        action: plural(n, "Relire la proposition", "Relire les propositions"),
        href: n === 1 ? `/admin/events/${first.eventId}/proposals/${first.id}` : `/admin/events/${first.eventId}`,
      })
    } else {
      items.push({
        id, severity: "medium", eventTitle: `${first.eventTitle} (proposé)`,
        message: `${by} propose de créer cet événement. Il n'existe pas encore : relisez la proposition, puis créez-le en brouillon ou rejetez-la.`,
        action: "Relire l'événement", href: `/admin/events/proposed/${first.id}`,
      })
    }
  }
  return items
}

export function attentionItems({ now, events, offers, addressesToVerifyCount = 0, timeZone = APP_TIME_ZONE, assistantWork = [] }: AttentionInput): AttentionItem[] {
  const today = startOfDayInZone(now, timeZone)
  const items: AttentionItem[] = []
  // Ended for longer than ARCHIVE_GROUP_AFTER_DAYS: lined up here, grouped after the loop.
  const longEnded: AttentionEvent[] = []
  const endedItem = endedItemFor

  items.push(...assistantAttentionItems(assistantWork))

  if (addressesToVerifyCount > 0) {
    items.push({
      id: "addresses-to-verify", severity: "medium", eventTitle: "Membres",
      message: `${addressesToVerifyCount} ${plural(addressesToVerifyCount, "membre a", "membres ont")} une adresse à vérifier : un message important (confirmation, proposition de liste d'attente ou rappel) a été refusé définitivement par le serveur destinataire.`,
      action: "Voir les membres concernés", href: "/admin/members?verify=1",
    })
  }

  for (const e of events) {
    const base = `/admin/events/${e.id}`
    const ended = startOfUtcDay(e.endDate) < today

    if (ended) {
      if ((today - startOfUtcDay(e.endDate)) / DAY > ARCHIVE_GROUP_AFTER_DAYS) longEnded.push(e)
      else items.push(endedItem(e))
      continue
    }

    // Shifts of the coming days that still have free spots.
    const soon = e.shifts.filter((s) => {
      const day = startOfUtcDay(s.date)
      return day >= today && day <= today + UNDERFILLED_WINDOW_DAYS * DAY && s.active < s.capacity
    })
    if (soon.length > 0) {
      const free = soon.reduce((n, s) => n + (s.capacity - s.active), 0)
      // A shift that reached its minimum (#949) can run: it isn't what makes the next two days urgent.
      // Without a minimum, a shift needs all its places, as before.
      const reached = (s: AttentionShift) => shiftStaffingState(s) === "minimum_reached"
      const within2Days = soon.some((s) => startOfUtcDay(s.date) <= today + 2 * DAY && !reached(s))
      const below = soon.filter((s) => shiftStaffingState(s) === "below_minimum").length
      const belowText = below > 0 ? `, dont ${below} sous ${plural(below, "son", "leur")} minimum` : ""
      items.push({
        id: `underfilled:${e.id}`, severity: within2Days ? "high" : "medium", eventTitle: e.title,
        message: `${soon.length} ${plural(soon.length, "créneau", "créneaux")} des ${UNDERFILLED_WINDOW_DAYS} prochains jours ${plural(soon.length, "n'est pas complet", "ne sont pas complets")}${belowText} (${free} ${plural(free, "place libre", "places libres")}).`,
        // Straight to the shifts to complete, critical first, when some have a minimum.
        action: "Voir les créneaux", href: below > 0 ? `${base}/staffing` : `${base}/shifts`,
      })
    }

    const expiring = offers.filter((o) => o.eventId === e.id && o.expiresAt
      && o.expiresAt.getTime() > now.getTime() && o.expiresAt.getTime() <= now.getTime() + OFFER_WARNING_HOURS * 60 * 60 * 1000)
    if (expiring.length > 0) {
      items.push({
        id: `offers:${e.id}`, severity: "medium", eventTitle: e.title,
        message: `${expiring.length} ${plural(expiring.length, "place proposée", "places proposées")} en liste d'attente ${plural(expiring.length, "expire", "expirent")} dans les ${OFFER_WARNING_HOURS} prochaines heures sans réponse.`,
        action: "Voir les inscriptions", href: `${base}/registrations`,
      })
    }

    const requests = e.pendingRequests ?? 0
    if (requests > 0) {
      items.push({
        id: `requests:${e.id}`, severity: "high", eventTitle: e.title,
        message: `${requests} ${plural(requests, "demande d'inscription attend", "demandes d'inscription attendent")} votre décision sur des créneaux sur validation.`,
        action: "Les traiter", href: `${base}/registrations?demandes=1`,
      })
    }

    if (e.overdueMilestones.length > 0) {
      items.push({
        id: `milestones:${e.id}`, severity: "high", eventTitle: e.title,
        message: overdueMilestonesMessage(e.overdueMilestones),
        action: "Voir les jalons", href: `${base}#jalons`,
      })
    }

    const overloaded = e.overloadedVolunteers ?? 0
    if (e.workloadMode === "incomplete") {
      items.push({
        id: `workload:${e.id}`, severity: "high", eventTitle: e.title,
        message: "La protection des pauses et de la charge est incomplète : plus aucune inscription n'est acceptée tant qu'elle n'est pas complétée.",
        action: "La compléter", href: `${base}/edit#protection-charge`,
      })
    } else if (e.workloadMode === "policy" && overloaded > 0) {
      items.push({
        id: `workload:${e.id}`, severity: "high", eventTitle: e.title,
        message: `Le programme de ${overloaded} ${plural(overloaded, "bénévole", "bénévoles")} dépasse les limites de pauses et de charge de l'événement, par exemple après une annulation.`,
        action: "Voir les inscriptions", href: `${base}/registrations`,
      })
    } else if (overloaded > 0) {
      items.push({
        id: `workload:${e.id}`, severity: "medium", eventTitle: e.title,
        message: `${overloaded} ${plural(overloaded, "bénévole a", "bénévoles ont")} une charge élevée : plus de ${WORKLOAD_LIMITS.dailyMinutes / 60} h dans la journée, ou plus de ${WORKLOAD_LIMITS.continuousMinutes / 60} h d'affilée sans vraie pause.`,
        action: "Voir les inscriptions", href: `${base}/registrations`,
      })
    }

    if (e.unansweredInvites > 0) {
      items.push({
        id: `invites:${e.id}`, severity: "medium", eventTitle: e.title,
        message: `${e.unansweredInvites} ${plural(e.unansweredInvites, "personne invitée", "personnes invitées")} il y a plus de ${INVITE_NUDGE_DAYS} jours ${plural(e.unansweredInvites, "n'a", "n'ont")} encore aucun créneau confirmé.`,
        action: "Leur écrire", href: `${base}/message?audience=invited`,
      })
    }

    const roles = [...new Set(e.shifts.map((s) => s.roleName))]
    const withoutLeader = roles.filter((r) => !e.leaderRoles.includes(r))
    if (withoutLeader.length > 0 && withoutLeader.length < roles.length) {
      // Only once the organization uses sector leaders on this event: otherwise every event
      // would nag about a feature it doesn't need.
      items.push({
        id: `leaders:${e.id}`, severity: "low", eventTitle: e.title,
        message: `${withoutLeader.length} ${plural(withoutLeader.length, "poste n'a", "postes n'ont")} pas de responsable : ${withoutLeader.join(", ")}.`,
        action: "Désigner", href: `${base}/sector-leaders`,
      })
    }

    const daysToStart = Math.round((startOfUtcDay(e.startDate) - today) / DAY)
    if (daysToStart >= 0 && daysToStart <= 7) {
      items.push({
        id: `starting:${e.id}`, severity: "low", eventTitle: e.title,
        message: daysToStart === 0 ? "L'événement commence aujourd'hui." : `L'événement commence dans ${daysToStart} ${plural(daysToStart, "jour", "jours")}.`,
        action: "Ouvrir l'événement", href: base,
      })
    }
  }

  if (longEnded.length >= ARCHIVE_GROUP_MIN) {
    const archiveEvents = longEnded
      .map((e) => ({ id: e.id, title: e.title, endDate: new Date(startOfUtcDay(e.endDate)).toISOString().slice(0, 10) }))
      .sort((a, b) => a.endDate.localeCompare(b.endDate))
    items.push({
      id: "ended-group", severity: "low", eventTitle: `${archiveEvents.length} événements`,
      message: `Terminés depuis plus de ${ARCHIVE_GROUP_AFTER_DAYS} jours et toujours publiés.`,
      action: "Les archiver", href: "/admin/events", archiveEvents,
    })
  } else {
    for (const e of longEnded) items.push(endedItem(e))
  }

  const rank = { high: 0, medium: 1, low: 2 }
  return items.sort((a, b) => rank[a.severity] - rank[b.severity])
}

/** The events the grouped item holds (#1634), for a page that has the events but not the whole
 * attention input (the events list): published, ended for more than ARCHIVE_GROUP_AFTER_DAYS, and
 * only once there are ARCHIVE_GROUP_MIN of them. Oldest first. */
export function archivableEvents(
  events: { id: string; title: string; endDate: Date; publicStatus: string }[],
  now: Date,
  timeZone: string = APP_TIME_ZONE,
): ArchivableEvent[] {
  const today = startOfDayInZone(now, timeZone)
  const long = events
    .filter((e) => e.publicStatus === "published" && (today - startOfUtcDay(e.endDate)) / DAY > ARCHIVE_GROUP_AFTER_DAYS)
    .map((e) => ({ id: e.id, title: e.title, endDate: new Date(startOfUtcDay(e.endDate)).toISOString().slice(0, 10) }))
    .sort((a, b) => a.endDate.localeCompare(b.endDate))
  return long.length >= ARCHIVE_GROUP_MIN ? long : []
}

/** What the event page's « À traiter » leaves to its other blocks: the coming shifts to complete
 * are « Où manque-t-il du monde ? », and « L'événement commence » is the header's « Jour J ». */
// « Changements proposés par un assistant » has its own block on the overview (#1742).
const COVERED_ON_EVENT_PAGE = new Set(["underfilled", "starting", "assistant-changes"])

/** The items of one event, for its overview page: the dashboard's list, without what that page
 * already says elsewhere. */
export function eventAttentionItems(items: AttentionItem[], eventId: string): AttentionItem[] {
  const own = items.filter((i) => {
    const [kind, id] = i.id.split(":")
    return id === eventId && !COVERED_ON_EVENT_PAGE.has(kind)
  })
  // The grouped item (#1634) belongs to no single event, yet this event's page keeps its own
  // « L'archiver » when it is one of the events the group holds.
  const grouped = items.find((i) => i.archiveEvents?.some((e) => e.id === eventId))?.archiveEvents?.find((e) => e.id === eventId)
  return grouped ? [...own, endedItemFor(grouped)] : own
}

function endedItemFor(e: { id: string; title: string }): AttentionItem {
  return {
    id: `ended:${e.id}`, severity: "low", eventTitle: e.title,
    message: "L'événement est terminé mais toujours publié.",
    action: "L'archiver", href: `/admin/events/${e.id}`, archiveEventId: e.id,
  }
}
