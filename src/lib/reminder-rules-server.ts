// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

/**
 * Claim and queue the custom reminders of the events that have their own rules (#1139).
 *
 * Legacy events never enter this module: the cron route keeps its existing query and adds
 * `reminderRules: { none: {} }` to it, so an event without a row goes through the old code path
 * unchanged. Here, a unique `ReminderOccurrence` is created for (event, volunteer, local day,
 * rule), claimed with a conditional `updateMany`, and the outbox row is enqueued in the same
 * transaction: two concurrent cron runs can only queue once. The outbox re-reads everything
 * before delivery (`reminder-occurrence-delivery.ts`).
 */

import { frenchAnswers } from "@/i18n/answers"
import { prisma } from "@/lib/prisma"
import type { Prisma } from "@/generated/prisma/client"
import { groupRemindersByDay, type GroupableRegistration, type ReminderGroup } from "./reminder-groups"
import { orgTimeZone } from "./time-zone"
import {
  eventUsesCustomReminderRules,
  HOURS_PER_DAY,
  isReminderRuleUnit,
  nextReminderAttemptAt,
  reminderPlaceActiveAt,
  reminderRuleAppliedAt,
  reminderRuleDueAt,
  reminderRuleHours,
  reminderShiftStart,
  REMINDER_RULE_BOUNDS,
  rescheduleQueuedOccurrences,
  type ReminderRuleInput,
  triggeredCustomReminders,
  reminderRuleProblemText,
  validateReminderRules,
} from "./reminder-rules"
import { frenchReminders } from "./reminders-answer"
import { enqueueNotifications } from "./notifications/outbox"
import { reportError } from "./report-error"
import { dayReminderPolicy, seriesRuleFilter } from "./series-reminders"
import {
  buildCustomReminderPayload,
  customReminderEventSelect,
  customReminderRegistrationInclude,
  activeRuleSelect,
  type CustomReminderGroup,
} from "./reminder-occurrence-delivery"

// Why a reminder was not sent, in the organisers' email history. Stored: always in French.
const why = frenchAnswers("reminderOutcomes")

export type CustomReminderRun = {
  events: number
  rules: number
  /** (group, rule) pairs the pure evaluator found due this run. */
  eligible: number
  queued: number
  /** Time moved later between the claim and the current registrations: left for a later run. */
  deferred: number
  /** Queued occurrences whose due instant moved with their shifts this run. */
  rescheduled: number
  cancelled: number
  /** Another run already claimed or sent it. */
  handled: number
  failed: number
}

const EMPTY_RUN: CustomReminderRun = { events: 0, rules: 0, eligible: 0, queued: 0, deferred: 0, rescheduled: 0, cancelled: 0, handled: 0, failed: 0 }

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Db = any

/**
 * The transaction-scoped advisory lock that serialises every writer of an event's reminder rules
 * (#1139): the settings save, the queued-occurrence reschedule and each claim. Chosen over a row
 * lock on `Event`: the cron never updates that row, so it would not make the cron wait, and a row
 * lock would block unrelated event edits. Every writer takes it as its first statement, so two
 * saves or a save and the hourly run cannot interleave.
 */
export async function lockReminderRules(tx: Db, eventId: string): Promise<void> {
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`reminder-rules:${eventId}`}))`
}

/** The rule fields every custom-reminder loader reads. */
export const customReminderRuleSelect = {
  id: true,
  unit: true,
  value: true,
  enabled: true,
  displayOrder: true,
  archivedAt: true,
  activeSince: true,
  createdAt: true,
} as const

/**
 * Explicit transaction budget for every writer of an event's reminder rules (#1139): a settings
 * save may hold the advisory lock for up to its own 20 s timeout, so the hourly run must wait
 * longer than that or a save would make the cron fail. `maxWait` covers the pool connection.
 */
export const REMINDER_RULES_TRANSACTION = { maxWait: 10_000, timeout: 30_000 } as const

/** Archived rows are history: never loaded as rules, never counted, never sent. */
export function isActiveReminderRule(rule: { archivedAt?: Date | null }): boolean {
  return !rule.archivedAt
}

/** Event fields of a custom-reminder evaluation: the delivery's select plus the event's rules. */
export const customReminderEventWithRulesSelect = {
  ...customReminderEventSelect,
  reminderRules: {
    orderBy: [{ displayOrder: "asc" }, { createdAt: "asc" }],
    select: customReminderRuleSelect,
  },
} satisfies Prisma.EventSelect

export type CustomReminderEventWithRules = Prisma.EventGetPayload<{ select: typeof customReminderEventWithRulesSelect }>

/** Every occurrence of the event, as both the preview and the cron read them. */
export async function loadCustomReminderOccurrences(db: Db, eventId: string) {
  return db.reminderOccurrence.findMany({
    where: { eventId },
    select: { id: true, eventId: true, volunteerId: true, localDay: true, ruleId: true, dueAt: true, status: true, outboxId: true },
  })
}

/** Only the queued occurrences, for the bounded reschedule transaction. */
export async function loadQueuedReminderOccurrences(db: Db, eventId: string) {
  return db.reminderOccurrence.findMany({
    where: { eventId, status: "queued" },
    select: { id: true, eventId: true, volunteerId: true, localDay: true, ruleId: true, dueAt: true, status: true, outboxId: true },
  })
}

/**
 * Fields the grouping evaluator reads, for every loader below: identity of the place, its
 * volunteer, its stored local day and start time, and when the place became active (late sign-ups).
 * The preview can therefore load every eligible registration of an event without dragging the
 * whole row, its volunteer and its shift.
 */
export const customReminderGroupingSelect = {
  id: true,
  volunteerId: true,
  eventId: true,
  createdAt: true,
  shift: { select: { date: true, startTime: true } },
  signupConfirmation: { select: { confirmedAt: true } },
  // A day held only through series follows their reminder choice (#1933).
  series: { select: { reminderMode: true } },
} satisfies Prisma.RegistrationSelect

type CustomReminderGroupingRegistration = Prisma.RegistrationGetPayload<{ select: typeof customReminderGroupingSelect }>

/** A group built by `loadCustomReminderGroups`, with only the columns its callers evaluate. */
export type CustomReminderLoadedGroup = ReminderGroup<CustomReminderGroupingRegistration>

/** The local calendar day in the organisation's zone, as stored in `Shift.date`. */
function localDay(now: Date, timeZone: string): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone, year: "numeric", month: "2-digit", day: "2-digit",
  }).formatToParts(now)
  const get = (type: string) => parts.find((part) => part.type === type)?.value ?? "00"
  return `${get("year")}-${get("month")}-${get("day")}`
}

/**
 * The groups the preview and the cron both evaluate (#1139): the same active registrations, the
 * same time-zone grouping and the same evaluator. Only the loading window differs: the cron keeps
 * its `maxHours + 24` work horizon, the preview loads every registration from local yesterday
 * onwards without it, and a reschedule is bounded to the queued occurrences. Extracted so the
 * paths cannot drift.
 */
export type CustomReminderGroupLoadOptions = {
  /**
   * Preview only (#1139): no `maxHours + 24` work horizon. That horizon is right for the cron
   * (nothing further can be due this run) but wrong for a preview, which must still show a 2 h
   * reminder for a registration next month. Every active registration of the event whose shift is
   * dated local yesterday or later is loaded, with only the grouping columns: an event is bounded
   * by its own size, and the hourly cron already loads comparably for every event it evaluates.
   * No `take`: a cap on registrations would hide a later day whose earlier delay is due.
   */
  preview?: boolean
  /** Bound a reschedule to the volunteers and local days that actually have a queued occurrence. */
  occurrenceKeys?: readonly { volunteerId: string; localDay: string }[]
}

export async function loadCustomReminderGroups(
  db: Db,
  event: Pick<CustomReminderEventWithRules, "id" | "organization">,
  rules: readonly ReminderRuleInput[],
  now: Date,
  occurrences: readonly { status: string; localDay?: string; volunteerId?: string }[],
  opts: CustomReminderGroupLoadOptions = {},
): Promise<CustomReminderLoadedGroup[]> {
  const enabled = rules.filter((rule) => isActiveReminderRule(rule) && rule.enabled && isReminderRuleUnit(rule.unit))
  if (enabled.length === 0) return []
  const hasOpenOccurrence = occurrences.some((occurrence) => occurrence.status === "queued" || occurrence.status === "pending")
  const maxHours = Math.max(...enabled.map((rule) => reminderRuleHours(rule) ?? 0))
  const floor = new Date(now.getTime() - 2 * 86_400_000)
  const horizon = new Date(now.getTime() + (maxHours + 24) * 3_600_000)
  const occurrenceKeys = opts.occurrenceKeys ?? []
  const days = [...new Set(occurrenceKeys.map((key) => key.localDay))].map((day) => new Date(`${day}T00:00:00.000Z`))
  const volunteers = [...new Set(occurrenceKeys.map((key) => key.volunteerId))]
  const baseWhere = (shift: Record<string, unknown>, extra: Record<string, unknown> = {}) => ({
    eventId: event.id,
    status: "active",
    ...extra,
    shift,
  })
  let registrations: CustomReminderGroupingRegistration[]
  if (days.length > 0) {
    // Reschedule: only the queued occurrences' volunteers and local days.
    registrations = await db.registration.findMany({
      where: baseWhere({ status: { not: "cancelled" }, date: { in: days } }, volunteers.length > 0 ? { volunteerId: { in: volunteers } } : {}),
      select: customReminderGroupingSelect,
    })
  } else if (opts.preview) {
    // The preview must evaluate the same local-day group as the cron's claim, which re-reads every
    // active registration of the day: a started shift still belongs to that group, or the evaluator
    // takes a later shift as the day's first one and announces a send the claim then cancels. So the
    // SQL filter is a conservative superset by date only, from local yesterday (night shifts, legacy
    // start values above 23:59 and both DST edges stay inside), with no comparison of the time of
    // day and no per-place « started » filter below: `reminderRuleStatus` decides with real instants.
    const timeZone = orgTimeZone(event.organization)
    const yesterday = new Date(`${localDay(now, timeZone)}T00:00:00.000Z`)
    yesterday.setUTCDate(yesterday.getUTCDate() - 1)
    registrations = await db.registration.findMany({
      where: baseWhere({ status: { not: "cancelled" }, date: { gte: yesterday } }),
      select: customReminderGroupingSelect,
    })
  } else {
    const shiftWhere: Record<string, unknown> = { status: { not: "cancelled" } }
    if (!hasOpenOccurrence) shiftWhere.date = { gte: floor, lte: horizon }
    registrations = await db.registration.findMany({
      where: baseWhere(shiftWhere),
      select: customReminderGroupingSelect,
    })
  }
  const timeZone = orgTimeZone(event.organization)
  // The preview keeps started registrations, so every local-day group has its real first shift and
  // the evaluator can suppress the whole day; the cron keeps its work-window filter, and its claim
  // transaction re-groups the complete day before queueing anyway.
  const candidates = opts.preview
    ? registrations
    : registrations.filter((registration) => reminderShiftStart(registration.shift, timeZone).getTime() > now.getTime())
  return groupRemindersByDay(candidates, () => timeZone)
}

/** Statuses written by the outbox on a queued occurrence, folded back before each run. */
export async function reconcileCustomReminderOccurrences(): Promise<number> {
  const queued = await prisma.reminderOccurrence.findMany({
    where: { status: "queued" },
    select: { id: true, outboxId: true, rule: { select: { archivedAt: true } } },
  })
  let changed = 0
  for (const occurrence of queued) {
    if (!occurrence.outboxId) {
      const { count } = await prisma.reminderOccurrence.updateMany({
        where: { id: occurrence.id, status: "queued" },
        data: { status: "cancelled", lastError: "Notification introuvable." },
      })
      changed += count
      continue
    }
    const row = await prisma.notificationOutbox.findUnique({
      where: { id: occurrence.outboxId },
      select: { status: true, sentAt: true, lastError: true },
    })
    if (!row) {
      const { count } = await prisma.reminderOccurrence.updateMany({
        where: { id: occurrence.id, status: "queued" },
        data: { status: "cancelled", lastError: "Notification introuvable." },
      })
      changed += count
    } else if (row.status === "sent") {
      // The outcome wins over the rule's state: an archived rule keeps the sent history of an
      // email that was accepted while it was being removed.
      const { count } = await prisma.reminderOccurrence.updateMany({
        where: { id: occurrence.id, status: "queued" },
        data: { status: "sent", sentAt: row.sentAt ?? new Date() },
      })
      changed += count
    } else if (row.status === "failed") {
      // A final delivery failure is terminal for that reminder (#1139): the occurrence moves to
      // "failed", which the hourly run never reopens. Reopening automatically was the bug: every
      // run saw a cancelled occurrence, recomputed it and queued a fresh row with zero attempts,
      // forever. Only a relevant state change (shift, rule, address) or an explicit retry may
      // reopen it; neither is built here, so the simplest safe rule is: never automatically.
      const { count } = await prisma.reminderOccurrence.updateMany({
        where: { id: occurrence.id, status: "queued" },
        data: { status: "failed", lastError: row.lastError ?? why("sendFailed") },
      })
      changed += count
    } else if (row.status === "cancelled") {
      // A cancellation is recomputed from the current registrations: an emptied group, a stopped
      // rule/event or a shift that has started all stay harmless on the next run.
      const { count } = await prisma.reminderOccurrence.updateMany({
        where: { id: occurrence.id, status: "queued" },
        data: { status: "cancelled", lastError: row.lastError ?? why("sendCancelled") },
      })
      changed += count
    } else if (occurrence.rule.archivedAt && row.status !== "sending") {
      // An archived rule is hidden and never sends again: a queued occurrence left by a race is
      // cancelled here as well as by the delivery resolver. A row still `sending` is left for its
      // completion (sent) or, if the claim stalls and is reclaimed, for the resolver, which sees
      // the archived rule and cancels the occurrence.
      const { count } = await prisma.reminderOccurrence.updateMany({
        where: { id: occurrence.id, status: "queued" },
        data: { status: "cancelled", lastError: why("ruleRemoved") },
      })
      changed += count
    }
  }
  return changed
}

/**
 * Runs the custom-rule path only. The route calls it before the legacy windows, then delivers the
 * outbox once at the end as before.
 */
export async function queueCustomRuleReminders(now: Date): Promise<CustomReminderRun> {
  await reconcileCustomReminderOccurrences()
  const run: CustomReminderRun = { ...EMPTY_RUN }

  // Bound the hourly work (#1139): an event is worth loading only when one of its shifts can
  // still reach the largest allowed delay (14 days at most), or when an occurrence is already
  // queued/pending and must keep moving with its shift. Per-event delays narrow this further below.
  const workFloor = new Date(now.getTime() - 2 * 86_400_000)
  const workHorizon = new Date(now.getTime() + (REMINDER_RULE_BOUNDS.days.max * HOURS_PER_DAY + 24) * 3_600_000)
  const events = await prisma.event.findMany({
    where: {
      publicStatus: "published",
      remindersEnabled: true,
      reminderRules: { some: { enabled: true, archivedAt: null } },
      OR: [
        { reminderOccurrences: { some: { status: { in: ["queued", "pending"] } } } },
        { shifts: { some: { status: { not: "cancelled" }, date: { gte: workFloor, lte: workHorizon } } } },
      ],
    },
    select: customReminderEventWithRulesSelect,
  })

  for (const event of events) {
    try {
      if (!eventUsesCustomReminderRules(event.reminderRules)) continue
      run.events++
      const rules = event.reminderRules.filter((rule) => isActiveReminderRule(rule) && rule.enabled)
      if (rules.length === 0) continue
      // Defensive: a row written outside the future admin API must not send a nonsensical delay.
      const validation = validateReminderRules(rules)
      if (!validation.ok) {
        reportError("reminders.custom.invalid_rule")(new Error(`Event ${event.id}: ${reminderRuleProblemText(frenchReminders, validation.problem)}`))
        continue
      }
      run.rules += validation.rules.length

      const occurrences: { id: string; eventId: string; volunteerId: string; localDay: string; ruleId: string; dueAt: Date; status: string; outboxId: string | null }[] =
        await loadCustomReminderOccurrences(prisma, event.id)
      const groups = await loadCustomReminderGroups(prisma, event, validation.rules, now, occurrences)
      // A queued occurrence is suppressed by the trigger evaluator; recompute its due instant from
      // the current registrations so a shift moved back earlier brings its outbox row forward. The
      // reload happens under the event's advisory lock: a settings save cannot interleave and leave
      // the old delay behind. No queued occurrence: nothing to move, and no extra full load.
      if (occurrences.some((occurrence) => occurrence.status === "queued")) await prisma.$transaction(async (tx) => {
        await lockReminderRules(tx, event.id)
        const freshEvent = await tx.event.findUnique({ where: { id: event.id }, select: customReminderEventWithRulesSelect })
        if (!freshEvent || freshEvent.publicStatus !== "published" || !freshEvent.remindersEnabled) return
        const freshValidation = validateReminderRules(freshEvent.reminderRules.filter((rule) => isActiveReminderRule(rule) && rule.enabled))
        if (!freshValidation.ok || freshValidation.rules.length === 0) return
        // Bound the work inside the lock: only the queued occurrences and their volunteers/local
        // days are loaded, not every occurrence and registration of the event.
        const freshOccurrences: { id: string; eventId: string; volunteerId: string; localDay: string; ruleId: string; dueAt: Date; status: string; outboxId: string | null }[] =
          await loadQueuedReminderOccurrences(tx, event.id)
        const freshGroups = await loadCustomReminderGroups(tx, freshEvent, freshValidation.rules, now, freshOccurrences, {
          occurrenceKeys: freshOccurrences,
        })
        for (const change of rescheduleQueuedOccurrences(freshGroups, freshValidation.rules, freshOccurrences)) {
          const occurrence = freshOccurrences.find(
            (candidate) =>
              candidate.eventId === change.eventId &&
              candidate.volunteerId === change.volunteerId &&
              candidate.localDay === change.localDay &&
              candidate.ruleId === change.ruleId,
          )
          if (!occurrence || occurrence.status !== "queued") continue
          if (occurrence.dueAt.getTime() !== change.dueAt.getTime()) {
            await tx.reminderOccurrence.update({ where: { id: occurrence.id }, data: { dueAt: change.dueAt } })
            run.rescheduled++
          }
          if (!occurrence.outboxId) continue
          const row = await tx.notificationOutbox.findUnique({
            where: { id: occurrence.outboxId },
            select: { status: true, nextAttemptAt: true, deliveryNotBefore: true },
          })
          if (!row || row.status !== "pending") continue
          // Schedule against both deadlines: the reminder's new due instant and the delivery's own
          // retry/hold deadline. No `attempts` or `firstHeldAt` exclusion: a row that already attempted
          // or was held can still be brought forward to its constraint after a shift moves back earlier.
          const proposed = nextReminderAttemptAt(change.dueAt, row.deliveryNotBefore)
          if (proposed.getTime() >= row.nextAttemptAt.getTime()) continue
          // Atomic and conditional: concurrent runs can only move the delivery earlier, never back
          // later, and a hold written meanwhile (deliveryNotBefore now later) is never bypassed.
          await tx.notificationOutbox.updateMany({
            where: {
              id: occurrence.outboxId,
              status: "pending",
              nextAttemptAt: { gt: proposed },
              OR: [{ deliveryNotBefore: null }, { deliveryNotBefore: { lte: proposed } }],
            },
            data: { nextAttemptAt: proposed },
          })
        }
      }, REMINDER_RULES_TRANSACTION)
      const triggers = triggeredCustomReminders(groups, validation.rules, now, occurrences, seriesRuleFilter(event.seriesReminderDefault, validation.rules))
      run.eligible += triggers.length

      for (const trigger of triggers) {
        try {
          const outcome = await prisma.$transaction(async (tx) => {
            await lockReminderRules(tx, event.id)
            // The trigger list was computed before the lock: a concurrent save may have removed or
            // disabled this rule since. Never insert an occurrence for a rule that is gone (the FK
            // would fail) or disabled.
            const initialRule = await tx.eventReminderRule.findUnique({
              where: { id: trigger.rule.id },
              select: { id: true, eventId: true, enabled: true, archivedAt: true },
            })
            if (!initialRule || initialRule.archivedAt || !initialRule.enabled || initialRule.eventId !== event.id) return "handled" as const
            const key = {
              eventId: trigger.group.eventId,
              volunteerId: trigger.group.volunteerId,
              localDay: trigger.group.localDay,
              ruleId: trigger.rule.id,
            }
            await tx.reminderOccurrence.createMany({
              data: [{ ...key, dueAt: trigger.dueAt, status: "pending" }],
              skipDuplicates: true,
            })
            const occurrence = await tx.reminderOccurrence.findUniqueOrThrow({
              where: { eventId_volunteerId_localDay_ruleId: key },
            })
            if (occurrence.status === "sent" || occurrence.status === "queued" || occurrence.status === "failed") return "handled" as const
            // A cancelled occurrence may be recomputed from the current registrations. Its old
            // outbox row kept the dedupe key; release it so the new claim can queue a fresh row
            // (the old row stays as history, never sent).
            if (occurrence.outboxId) {
              await tx.notificationOutbox.updateMany({
                where: { id: occurrence.outboxId, status: { in: ["cancelled", "failed"] } },
                data: { dedupeKey: null },
              })
            }
            const claimed = await tx.reminderOccurrence.updateMany({
              where: { id: occurrence.id, status: { in: ["pending", "cancelled"] } },
              data: { status: "queued", dueAt: trigger.dueAt, outboxId: null, sentAt: null, lastError: null },
            })
            if (claimed.count === 0) return "handled" as const

            const cancel = async (reason: string) => {
              await tx.reminderOccurrence.update({
                where: { id: occurrence.id },
                data: { status: "cancelled", outboxId: null, lastError: reason },
              })
              return "cancelled" as const
            }

            const freshEvent = await tx.event.findUnique({ where: { id: event.id }, select: customReminderEventSelect })
            if (!freshEvent || freshEvent.publicStatus !== "published" || !freshEvent.remindersEnabled) {
              return cancel(why("eventOff"))
            }
            const freshRule = await tx.eventReminderRule.findUnique({ where: { id: trigger.rule.id } })
            if (!freshRule || freshRule.archivedAt || !freshRule.enabled || freshRule.eventId !== freshEvent.id) {
              return cancel(why("ruleOff"))
            }
            const freshRegistrations = await tx.registration.findMany({
              where: {
                eventId: freshEvent.id,
                volunteerId: trigger.group.volunteerId,
                status: "active",
                shift: { status: { not: "cancelled" } },
              },
              include: customReminderRegistrationInclude,
            })
            const freshZone = orgTimeZone(freshEvent.organization)
            const group = groupRemindersByDay(
              freshRegistrations as (typeof freshRegistrations[number] & GroupableRegistration)[],
              () => freshZone,
            ).find((g) => g.localDay === trigger.group.localDay) as CustomReminderGroup | undefined
            if (!group) return cancel(why("nobodyLeft"))
            if (group.earliestStart.getTime() <= now.getTime()) return cancel(why("started"))
            // Read again under the lock (#1933): a choice saved since the trigger list wins.
            const policy = dayReminderPolicy(group.registrations, freshEvent.seriesReminderDefault)
            if (policy !== "all") {
              const activeRules = policy === "eve"
                ? await tx.eventReminderRule.findMany({ where: { eventId: freshEvent.id, archivedAt: null, enabled: true }, select: activeRuleSelect })
                : []
              if (!seriesRuleFilter(freshEvent.seriesReminderDefault, activeRules)(group, freshRule)) return cancel(why("seriesQuiet"))
            }
            const hours = reminderRuleHours(freshRule)
            if (hours === null) return cancel(why("delayInvalid"))
            const dueAt = reminderRuleDueAt(group.earliestStart, hours)
            if (dueAt.getTime() > now.getTime()) {
              await tx.reminderOccurrence.update({
                where: { id: occurrence.id },
                data: { status: "pending", dueAt, outboxId: null, lastError: null },
              })
              return "deferred" as const
            }
            if (!reminderRuleAppliedAt(freshRule, dueAt)) return cancel(why("setTooLate"))
            if (!group.registrations.some((r) => reminderPlaceActiveAt(r).getTime() <= dueAt.getTime())) {
              return cancel(why("confirmedTooLate"))
            }
            const payload = buildCustomReminderPayload({
              occurrenceId: occurrence.id,
              rule: freshRule,
              event: freshEvent,
              group,
              now,
              timeZone: freshZone,
            })
            if (!payload.recipient.email?.trim()) return cancel(why("noEmail"))
            const ids = await enqueueNotifications([{ ...payload, dedupeKey: `reminder-rule:${occurrence.id}` }], tx)
            if (ids.length === 0) return cancel(why("noEmail"))
            await tx.reminderOccurrence.update({
              where: { id: occurrence.id },
              data: { status: "queued", outboxId: ids[0], dueAt, lastError: null },
            })
            return "queued" as const
          }, REMINDER_RULES_TRANSACTION)
          run[outcome]++
        } catch (e) {
          run.failed++
          reportError("reminders.custom")(e)
        }
      }
    } catch (e) {
      // One event's failure (a timeout waiting for a save, an unexpected query error) must not
      // stop the following events of the run: report it and continue.
      run.failed++
      reportError("reminders.custom.event")(e)
    }
  }
  return run
}
