// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

/**
 * Periodic check that someone still wants to keep an organisation's space (#811). Not an
 * automatic deletion: after 18 months without meaningful activity and with no upcoming event, the
 * administrators are asked whether to keep the space, reminded twice, and only then is it
 * deactivated, and later erased. A suspended organisation (abuse, #810) never goes through here.
 *
 * Rollout: `ORG_INACTIVITY=report` (the default) computes and lists everything, and sends,
 * deactivates and deletes nothing. `on` sends the three emails, each confirmed before the next
 * (src/lib/org-inactivity-steps.ts), and deactivates a space nobody answered for; erasure is not
 * enabled yet. Pure, Prisma-free.
 */

import { BLOCK_AFTER_DAYS, procedureView, type ProcedureInput } from "./org-inactivity-steps"
import type { useTranslations } from "next-intl"

/** The sentences of messages/fr/operator/operator-inactivity-status.json. */
type Texts = ReturnType<typeof useTranslations<"operatorInactivityStatus">>

export type InactivityMode = "off" | "report" | "on"

export function inactivityMode(env: Record<string, string | undefined> = process.env): InactivityMode {
  const v = env.ORG_INACTIVITY?.trim().toLowerCase()
  return v === "off" ? "off" : v === "on" ? "on" : "report"
}

/** Months without meaningful activity before the first « Souhaitez-vous conserver votre espace ? ». */
export const INACTIVITY_MONTHS = 18

/**
 * The theoretical schedule the report shows (days after the first email): second reminder, last
 * reminder, deactivation, erasure. The procedure itself (`on`) waits for each message to be
 * confirmed, so these are the earliest dates, never a promise.
 */
export const INACTIVITY_STEPS = [
  { key: "first", days: 0 },
  { key: "second", days: 30 },
  { key: "last", days: 60 },
  { key: "deactivate", days: 75 },
  { key: "erase", days: 165 },
] as const

export type InactivityStepKey = (typeof INACTIVITY_STEPS)[number]["key"]

export type InactivityFacts = {
  /** Latest meaningful activity (null: never measured; the migration sets it). */
  lastActivityAt: Date | null
  /** Latest « Conserver mon organisation » (not used yet: no email is sent in report mode). */
  lastRetentionConfirmedAt: Date | null
  /** An event that ends today or later: the procedure never starts or stops at once. */
  hasUpcomingEvent: boolean
  /** Ever published an event or received a registration (« utilisée ») or not (« jamais utilisée »). */
  everUsed: boolean
  suspended: boolean
  active: boolean
  /** The operator postponed the procedure: nothing happens before this date. */
  postponedUntil: Date | null
  /** The operator excluded the organisation for good: « Ne jamais désactiver automatiquement ». */
  exempt: boolean
}

export type InactivityAssessment =
  | { state: "excluded"; reason: "suspended" | "deactivated" | "exempt" | "upcoming-event" }
  | { state: "active"; firstEmailAt: Date }
  | { state: "due"; step: InactivityStepKey; firstEmailAt: Date; nextStep: { key: InactivityStepKey; at: Date } | null }

const DAY_MS = 24 * 60 * 60 * 1000

function addMonths(date: Date, months: number): Date {
  const d = new Date(date)
  d.setUTCMonth(d.getUTCMonth() + months)
  return d
}

/** The reference date: the later of the last activity and the last confirmation. */
export function inactivitySince(f: Pick<InactivityFacts, "lastActivityAt" | "lastRetentionConfirmedAt">, fallback: Date): Date {
  const dates = [f.lastActivityAt, f.lastRetentionConfirmedAt].filter((d): d is Date => d !== null)
  return dates.length > 0 ? new Date(Math.max(...dates.map((d) => d.getTime()))) : fallback
}

/** Where an organisation stands in the schedule today (what `on` would do; `report` only lists it). */
export function assessInactivity(f: InactivityFacts, now: Date, fallback: Date = now): InactivityAssessment {
  if (f.suspended) return { state: "excluded", reason: "suspended" }
  if (!f.active) return { state: "excluded", reason: "deactivated" }
  if (f.exempt) return { state: "excluded", reason: "exempt" }
  if (f.hasUpcomingEvent) return { state: "excluded", reason: "upcoming-event" }
  const scheduled = addMonths(inactivitySince(f, fallback), INACTIVITY_MONTHS)
  const firstEmailAt = f.postponedUntil && f.postponedUntil.getTime() > scheduled.getTime() ? f.postponedUntil : scheduled
  if (now.getTime() < firstEmailAt.getTime()) return { state: "active", firstEmailAt }
  const elapsedDays = Math.floor((now.getTime() - firstEmailAt.getTime()) / DAY_MS)
  let index = 0
  for (let i = 0; i < INACTIVITY_STEPS.length; i++) if (elapsedDays >= INACTIVITY_STEPS[i].days) index = i
  const step = INACTIVITY_STEPS[index]
  const next = INACTIVITY_STEPS[index + 1]
  return {
    state: "due",
    step: step.key,
    firstEmailAt,
    nextStep: next ? { key: next.key, at: new Date(firstEmailAt.getTime() + next.days * DAY_MS) } : null,
  }
}

/** What the operator can postpone the procedure by, in months (« Reporter »). */
export const POSTPONE_MONTHS = [3, 6, 12] as const
export type PostponeMonths = (typeof POSTPONE_MONTHS)[number]

export function isPostponeMonths(value: unknown): value is PostponeMonths {
  return (POSTPONE_MONTHS as readonly unknown[]).includes(value)
}

/**
 * The date a postponement of `months` from `now` holds the procedure until. Counted from today,
 * not from the scheduled date: « reporter de 6 mois » means six months of quiet from now on.
 */
export function postponedUntil(now: Date, months: PostponeMonths): Date {
  return addMonths(now, months)
}

/** A write that counts as meaningful activity: throttle the update of the organisation's date. */
export const ACTIVITY_THROTTLE_MS = 60 * 60 * 1000

/** The org-scoped models whose writes are meaningful activity (logs and bookkeeping are not). */
export const MEANINGFUL_MODELS: readonly string[] = [
  "event", "shift", "volunteer", "registration", "memberInvite", "eventPage", "sectorLeader",
  "eventMilestone", "eventQuestion", "targetedMessage", "messageTemplate", "organizationLogo",
]

export const WRITE_OPERATIONS: readonly string[] = ["create", "createMany", "createManyAndReturn", "update", "updateMany", "updateManyAndReturn", "upsert", "delete", "deleteMany"]

export function isMeaningfulWrite(model: string, operation: string): boolean {
  return MEANINGFUL_MODELS.includes(model) && WRITE_OPERATIONS.includes(operation)
}

/**
 * One organisation's place in the check, in words, for its page in the super admin space.
 * `day` formats a date (the page's time zone); `now` tells a running postponement from an old one.
 */
export function inactivityStatusText(
  t: Texts,
  info: {
    lastActivityAt: Date | null
    postponedUntil: Date | null
    assessment: InactivityAssessment
    /** The procedure under way (`on`, #1114), and a deactivation it made. */
    procedure?: ProcedureInput | null
    deactivatedAt?: Date | null
  },
  mode: InactivityMode,
  now: Date,
  day: (d: Date) => string,
): string {
  const last = info.lastActivityAt ? t("last", { date: day(info.lastActivityAt) }) : t("lastUnknown")
  const say = (...sentences: (string | null)[]) => [last, ...sentences].filter((sentence) => sentence !== null).join(" ")
  if (mode === "off") return say(t("off"))
  const a = info.assessment
  if (info.deactivatedAt) return say(t("deactivated", { date: day(info.deactivatedAt) }))
  if (info.procedure && a.state === "due") return say(procedureText(t, info.procedure, now, day), mode === "report" ? t("paused") : null)
  if (a.state === "excluded") return say(t(`excluded.${a.reason}`))
  const postponed = info.postponedUntil && info.postponedUntil.getTime() > now.getTime() ? t("postponed", { date: day(info.postponedUntil) }) : null
  if (a.state === "active") return say(postponed, t("first", { date: day(a.firstEmailAt) }))
  return say(postponed, t("due", { date: day(a.firstEmailAt), stage: t(`stagesInSentence.${a.step}`) }), mode === "report" ? t("observed") : null)
}

type SentenceKey = "steps" | "next" | "planned" | `blocked.${"never" | "waiting" | "neverBefore" | "notBefore"}`

/**
 * The procedure under way, sentence by sentence, for the operator (#1114): each message queued, sent
 * or blocked, the real planned date, and what blocks it. `day` formats in the organisation's zone. The
 * page puts what `<strong>` holds in bold; `procedureText` gives the plain text.
 */
export function procedureSentences(t: Texts, p: ProcedureInput, now: Date, day: (d: Date) => string): { key: SentenceKey; values: Record<string, string> }[] {
  const v = procedureView(p, now)
  const state = { sent: "sent", queued: "queued", blocked: "stuck" } as const
  const steps = v.steps.map((s) => t(state[s.state], { message: t(`messages.${s.step}`), date: day(s.at) }))
  const done = steps.length > 0 ? [{ key: "steps" as const, values: { steps: steps.join(" ; ") } }] : []
  if (v.blocked) {
    // The outcome first: what the operator scans for.
    const legacy = v.blocked === "legacy"
    return [
      { key: legacy ? "blocked.never" : "blocked.waiting", values: { reason: t(`reasons.${v.blocked}`, { days: BLOCK_AFTER_DAYS }) } },
      ...done,
      ...(v.plannedAt ? [{ key: legacy ? "blocked.neverBefore" as const : "blocked.notBefore" as const, values: { date: day(v.plannedAt) } }] : []),
    ]
  }
  return [
    ...done,
    ...(v.next ? [{ key: "next" as const, values: { message: t(`stagesInSentence.${v.next.step}`), date: day(v.next.at) } }] : []),
    ...(v.deadline && v.plannedAt ? [{ key: "planned" as const, values: { deadline: day(v.deadline), date: day(v.plannedAt) } }] : []),
  ]
}

/** The same sentences as one plain text. */
export function procedureText(t: Texts, p: ProcedureInput, now: Date, day: (d: Date) => string): string {
  return procedureSentences(t, p, now, day).map(({ key, values }) => t.markup(key, { ...values, strong: (chunks) => chunks })).join(" ")
}

/** Days between an automatic deactivation and the planned erasure (step « erase » minus « deactivate »). */
export const ERASURE_AFTER_DEACTIVATION_DAYS = 90

/**
 * When a space deactivated for inactivity would be erased (#811, rollout 3). Shown to the operator
 * only: the erasure itself is not enabled, it waits for the owner's decision and the matching
 * change of the privacy policy, which today says such a space is kept while deactivated.
 */
export function erasureDate(deactivatedAt: Date): Date {
  return new Date(deactivatedAt.getTime() + ERASURE_AFTER_DEACTIVATION_DAYS * DAY_MS)
}

/** Whether that date has passed: the space would already be erased if erasure were enabled. */
export function erasureDue(deactivatedAt: Date, now: Date): boolean {
  return erasureDate(deactivatedAt).getTime() <= now.getTime()
}

export type InactivityEmailStep = "first" | "second" | "last"
