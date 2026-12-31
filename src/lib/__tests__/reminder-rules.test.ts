import { describe, it, expect } from "vitest"
import {
  customReminderPreviewSentence,
  eventUsesCustomReminderRules,
  nextEventReminderPreview,
  nextReminderAttemptAt,
  reminderRuleDueAt,
  reminderRuleHours,
  reminderRuleStatus,
  reminderPreviewView,
  reminderRuleDelayBefore,
  reminderRuleProblemText,
  rescheduleQueuedOccurrences,
  triggeredCustomReminders,
  validateReminderRules,
  validateReminderRulesInput,
  type ReminderOccurrenceKey,
  type ReminderRuleInput,
  type ReminderRuleRegistration,
} from "../reminder-rules"
import { reminderRulesChange } from "../reminder-rules-log"
import { reminderDelays } from "../event-wizard"
import { groupRemindersByDay, shiftLocalDay, type ReminderGroup } from "../reminder-groups"
import { localDateTimeToUtc } from "../time-zone"
import { textsOf } from "@/i18n/testing"

const tRem = textsOf("reminders")

const TZ = "Europe/Zurich"

function registration(over: {
  volunteerId?: string
  eventId?: string
  date?: string
  startTime?: string
  createdAt?: string
  id?: string
  /** Set to model a sign-up that went through the email confirmation (#1253). */
  confirmation?: { confirmedAt: string | null }
} = {}): ReminderRuleRegistration & { id: string } {
  return {
    id: over.id ?? "reg-1",
    volunteerId: over.volunteerId ?? "vol-1",
    eventId: over.eventId ?? "evt-1",
    createdAt: new Date(over.createdAt ?? "2030-01-01T00:00:00Z"),
    signupConfirmation: over.confirmation ? { confirmedAt: over.confirmation.confirmedAt ? new Date(over.confirmation.confirmedAt) : null } : null,
    shift: {
      date: new Date(over.date ?? "2030-06-01T00:00:00Z"),
      startTime: over.startTime ?? "10:00",
    },
  }
}

function groupsOf(regs: (ReminderRuleRegistration & { id: string })[], tz = TZ): ReminderGroup<ReminderRuleRegistration & { id: string }>[] {
  return groupRemindersByDay(regs, () => tz)
}

const rule = (over: Partial<ReminderRuleInput> = {}): ReminderRuleInput => ({
  id: "rule-1",
  unit: "hours",
  value: 2,
  enabled: true,
  ...over,
})

// 10:00 in Europe/Zurich on 2030-06-01 is 08:00Z (CEST); a 2 h rule is therefore due at 06:00Z.

describe("bounds and duplicate delays (#1139)", () => {
  it("accepts at most three rules", () => {
    const three = [rule({ id: "a" }), rule({ id: "b", value: 4 }), rule({ id: "c", value: 6 })]
    const four = [...three, rule({ id: "d", value: 8 })]
    expect(validateReminderRules(three).ok).toBe(true)
    expect(validateReminderRules(four)).toMatchObject({ ok: false, problem: { code: "tooMany", values: { max: "3" } }, rule: 4 })
  })

  it("bounds hours to 2–336 and days to 1–14, integer values only", () => {
    for (const value of [1, 337]) {
      expect(validateReminderRules([rule({ value })])).toMatchObject({ ok: false, problem: { code: "hours" } })
    }
    for (const value of [0, 15]) {
      expect(validateReminderRules([rule({ unit: "days", value })])).toMatchObject({ ok: false, problem: { code: "days" } })
    }
    expect(validateReminderRules([rule({ value: 2 })]).ok).toBe(true)
    expect(validateReminderRules([rule({ value: 336 })]).ok).toBe(true)
    expect(validateReminderRules([rule({ unit: "days", value: 1 })]).ok).toBe(true)
    expect(validateReminderRules([rule({ unit: "days", value: 14 })]).ok).toBe(true)
    expect(validateReminderRules([rule({ value: 2.5 })])).toMatchObject({ ok: false, problem: { code: "whole" } })
    expect(validateReminderRules([rule({ unit: "weeks", value: 1 })])).toMatchObject({ ok: false, problem: { code: "unit", values: { unit: "weeks" } } })
  })

  it("refuses two rules with the same delay once converted to hours", () => {
    const result = validateReminderRules([
      rule({ id: "a", unit: "days", value: 2 }),
      rule({ id: "b", unit: "hours", value: 48 }),
    ])
    expect(result).toMatchObject({ ok: false, problem: { code: "same", values: { first: "1", number: "2", hours: "48" } }, rule: 2, positions: [1, 2] })
    // Distinct delays are fine, and displayOrder defaults to the input position.
    const ok = validateReminderRules([rule({ id: "a", unit: "days", value: 2 }), rule({ id: "b", unit: "hours", value: 2 })])
    expect(ok).toMatchObject({ ok: true, rules: [{ displayOrder: 0 }, { displayOrder: 1 }] })
  })

  it("converts a day to 24 elapsed hours", () => {
    expect(reminderRuleHours({ unit: "days", value: 1 })).toBe(24)
    expect(reminderRuleHours({ unit: "hours", value: 2 })).toBe(2)
    expect(reminderRuleHours({ unit: "weeks", value: 1 })).toBeNull()
  })
})

describe("replacement of the defaults (#1139)", () => {
  it("no rule row keeps the legacy path; any active row, even disabled, switches to the event's rules", () => {
    expect(eventUsesCustomReminderRules([])).toBe(false)
    expect(eventUsesCustomReminderRules([rule({ enabled: false })])).toBe(true)
    // An archived row is history, not a rule: all rows archived is default mode again.
    expect(eventUsesCustomReminderRules([rule({ enabled: false, archivedAt: new Date("2030-06-01T00:00:00Z") })])).toBe(false)
    expect(eventUsesCustomReminderRules([
      rule({ id: "old", archivedAt: new Date("2030-06-01T00:00:00Z") }),
      rule({ id: "active" }),
    ])).toBe(true)
  })

  it("uses the event's rule, never the three legacy windows", () => {
    // 3 h before a shift, a 2 h rule is not due yet, whereas the legacy day-of window would be.
    const now = new Date("2030-06-01T05:00:00Z")
    const groups = groupsOf([registration({ startTime: "10:00" })])
    expect(triggeredCustomReminders(groups, [rule({ value: 2 })], now)).toEqual([])
  })

  it("all rules disabled: nothing due, the preview says so", () => {
    const now = new Date("2030-06-01T06:30:00Z")
    const groups = groupsOf([registration({ startTime: "10:00" })])
    const rules = [rule({ enabled: false }), rule({ id: "rule-2", value: 4, enabled: false })]
    expect(triggeredCustomReminders(groups, rules, now)).toEqual([])
    expect(nextEventReminderPreview({ rules, groups, now, eventRemindersEnabled: true })).toMatchObject({
      state: "blocked", reason: "no-enabled-rule",
    })
  })
})

describe("anchor and grouping (#1139)", () => {
  it("counts back from the earliest active shift of the volunteer, event and stored local day", () => {
    const now = new Date("2030-06-01T06:00:00Z")
    // Two shifts of the same day: the 09:00 one anchors the 2 h rule (due 05:00Z), even though 12:00 is later.
    const groups = groupsOf([
      registration({ id: "reg-late", startTime: "12:00" }),
      registration({ id: "reg-early", startTime: "09:00" }),
    ])
    expect(groups).toHaveLength(1)
    expect(groups[0].localDay).toBe("2030-06-01")
    const [trigger] = triggeredCustomReminders(groups, [rule({ value: 2 })], now)
    expect(trigger).toMatchObject({ dueAt: new Date("2030-06-01T05:00:00Z"), hours: 2 })
    expect(trigger.group.registrations.map((r) => r.id)).toEqual(["reg-early", "reg-late"])
  })

  it("keeps a shift past midnight on its stored start day", () => {
    const reg = registration({ date: "2030-06-01T00:00:00Z", startTime: "26:00" })
    expect(shiftLocalDay(reg.shift)).toBe("2030-06-01")
    const start = localDateTimeToUtc(reg.shift.date, reg.shift.startTime, TZ)
    expect(start.toISOString()).toBe("2030-06-02T00:00:00.000Z") // 02:00 CEST the next calendar day
    const groups = groupsOf([reg])
    expect(groups[0].localDay).toBe("2030-06-01")
    const now = new Date("2030-06-01T22:00:00Z")
    const [trigger] = triggeredCustomReminders(groups, [rule({ value: 2 })], now)
    expect(trigger.dueAt.toISOString()).toBe("2030-06-01T22:00:00.000Z")
  })
})

describe("DST in Europe/Zurich, both directions (#1139)", () => {
  it("spring forward: 24 elapsed hours across the missing hour", () => {
    // 2031-03-30 10:00 local is 08:00Z (CEST, +2); 24 h before is 08:00Z the day before (09:00 CET).
    const reg = registration({ date: "2031-03-30T00:00:00Z", startTime: "10:00" })
    const groups = groupsOf([reg])
    expect(groups[0].earliestStart.toISOString()).toBe("2031-03-30T08:00:00.000Z")
    const [trigger] = triggeredCustomReminders(groups, [rule({ unit: "days", value: 1 })], new Date("2031-03-29T08:00:00Z"))
    expect(trigger.dueAt.toISOString()).toBe("2031-03-29T08:00:00.000Z")
  })

  it("fall back: 24 elapsed hours across the repeated hour", () => {
    // 2031-10-26 10:00 local is 09:00Z (CET, +1); 24 h before is 09:00Z the day before (11:00 CEST).
    const reg = registration({ date: "2031-10-26T00:00:00Z", startTime: "10:00" })
    const groups = groupsOf([reg])
    expect(groups[0].earliestStart.toISOString()).toBe("2031-10-26T09:00:00.000Z")
    const [trigger] = triggeredCustomReminders(groups, [rule({ unit: "days", value: 1 })], new Date("2031-10-25T09:00:00Z"))
    expect(trigger.dueAt.toISOString()).toBe("2031-10-25T09:00:00.000Z")
  })
})

describe("late confirmations (#1139)", () => {
  it("a place confirmed after the due time skips that rule", () => {
    const now = new Date("2030-06-01T06:30:00Z")
    // 2 h rule due 06:00Z; the only place was recorded at 06:15Z.
    const groups = groupsOf([registration({ startTime: "10:00", createdAt: "2030-06-01T06:15:00Z" })])
    expect(reminderRuleStatus(groups[0], rule({ value: 2 }), now).status).toBe("late")
    expect(triggeredCustomReminders(groups, [rule({ value: 2 })], now)).toEqual([])
  })

  it("later rules of the event still apply to a place confirmed since", () => {
    const now = new Date("2030-06-01T06:30:00Z")
    const groups = groupsOf([registration({ startTime: "10:00", createdAt: "2030-06-01T05:30:00Z" })])
    // Confirmed at 05:30Z: the 1-day rule (due the day before) is skipped, the 2 h rule (06:00Z) applies.
    const rules = [rule({ id: "day", unit: "days", value: 1 }), rule({ id: "short", value: 2 })]
    expect(triggeredCustomReminders(groups, rules, now).map((t) => t.rule.id)).toEqual(["short"])
  })

  it("uses SignupConfirmation.confirmedAt, not the request date, when email confirmation happened", () => {
    const now = new Date("2030-06-01T07:30:00Z")
    // Requested on 1 May but confirmed at 07:00Z, after the 06:00Z due instant: late, not due.
    const late = groupsOf([registration({
      startTime: "10:00",
      createdAt: "2030-05-01T00:00:00Z",
      confirmation: { confirmedAt: "2030-06-01T07:00:00Z" },
    })])
    expect(reminderRuleStatus(late[0], rule({ value: 2 }), now).status).toBe("late")

    const onTime = groupsOf([registration({
      startTime: "10:00",
      createdAt: "2030-05-01T00:00:00Z",
      confirmation: { confirmedAt: "2030-06-01T05:00:00Z" },
    })])
    expect(reminderRuleStatus(onTime[0], rule({ value: 2 }), now).status).toBe("due")
  })

  it("falls back to createdAt for a place created active at once or a confirmation without a timestamp", () => {
    const now = new Date("2030-06-01T06:30:00Z")
    const noConfirmation = groupsOf([registration({ startTime: "10:00", createdAt: "2030-05-01T00:00:00Z" })])
    expect(reminderRuleStatus(noConfirmation[0], rule({ value: 2 }), now).status).toBe("due")

    const confirmationWithoutTimestamp = groupsOf([registration({
      startTime: "10:00", createdAt: "2030-05-01T00:00:00Z", confirmation: { confirmedAt: null },
    })])
    expect(reminderRuleStatus(confirmationWithoutTimestamp[0], rule({ value: 2 }), now).status).toBe("due")
  })

  it("one place confirmed in time keeps the group's rule due", () => {
    const now = new Date("2030-06-01T06:30:00Z")
    const groups = groupsOf([
      registration({ id: "early", startTime: "10:00", createdAt: "2030-05-01T00:00:00Z" }),
      registration({ id: "late", startTime: "11:00", createdAt: "2030-06-01T06:15:00Z" }),
    ])
    expect(triggeredCustomReminders(groups, [rule({ value: 2 })], now)).toHaveLength(1)
  })

  it("an occurrence due while the cron was down may still go out until the shift starts", () => {
    const groups = groupsOf([registration({ startTime: "10:00" })])
    // Due at 06:00Z, read at 07:59Z: still due.
    expect(triggeredCustomReminders(groups, [rule({ value: 2 })], new Date("2030-06-01T07:59:00Z"))).toHaveLength(1)
    // At the start instant, it is too late.
    expect(reminderRuleStatus(groups[0], rule({ value: 2 }), new Date("2030-06-01T08:00:00Z")).status).toBe("started")
  })
})

describe("shift moved earlier or later (#1139)", () => {
  it("moves the due instant with the earliest shift", () => {
    const r = rule({ value: 2 })
    const earlier = groupsOf([registration({ startTime: "09:00" })])[0]
    const later = groupsOf([registration({ startTime: "12:00" })])[0]
    expect(reminderRuleDueAt(earlier.earliestStart, 2)).toEqual(new Date("2030-06-01T05:00:00Z"))
    expect(reminderRuleDueAt(later.earliestStart, 2)).toEqual(new Date("2030-06-01T08:00:00Z"))
    // Moved later past now: not due yet instead of sending at the old time.
    const now = new Date("2030-06-01T06:30:00Z")
    expect(reminderRuleStatus(earlier, r, now).status).toBe("due")
    expect(reminderRuleStatus(later, r, now).status).toBe("not-yet")
  })
})

describe("cancellation emptying a group (#1139)", () => {
  it("no active registration leaves nothing due", () => {
    expect(triggeredCustomReminders([], [rule()], new Date("2030-06-01T06:30:00Z"))).toEqual([])
    expect(nextEventReminderPreview({
      rules: [rule()], groups: [], now: new Date("2030-06-01T06:30:00Z"), eventRemindersEnabled: true,
    })).toMatchObject({ state: "blocked", reason: "no-upcoming-reminder" })
  })
})

describe("sent suppression (#1139)", () => {
  const now = new Date("2030-06-01T06:00:00Z")
  const groups = groupsOf([registration({ startTime: "10:00" })])
  const key = (status: string): ReminderOccurrenceKey => ({
    eventId: "evt-1", volunteerId: "vol-1", localDay: "2030-06-01", ruleId: "rule-1", status,
  })

  it("a sent occurrence is never reopened", () => {
    expect(triggeredCustomReminders(groups, [rule()], now, [key("sent")])).toEqual([])
    expect(nextEventReminderPreview({ rules: [rule()], groups, now, occurrences: [key("sent")], eventRemindersEnabled: true }))
      .toMatchObject({ state: "blocked", reason: "no-upcoming-reminder" })
  })

  it("a queued occurrence is not claimed twice", () => {
    expect(triggeredCustomReminders(groups, [rule()], now, [key("queued")])).toEqual([])
    expect(nextEventReminderPreview({ rules: [rule()], groups, now, occurrences: [key("queued")], eventRemindersEnabled: true }))
      .toMatchObject({ state: "queued", ruleId: "rule-1", recipientCount: 1, shiftCount: 1 })
  })

  it("a cancelled occurrence is recomputed from the current registrations, in both evaluators", () => {
    expect(triggeredCustomReminders(groups, [rule()], now, [key("cancelled")])).toHaveLength(1)
    // The preview must not hide it either: disable a queued rule, re-enable it, and the cron
    // queues a reminder the preview omitted before this shared terminal-status policy.
    expect(nextEventReminderPreview({ rules: [rule()], groups, now, occurrences: [key("cancelled")], eventRemindersEnabled: true }))
      .toMatchObject({ state: "queued", ruleId: "rule-1", recipientCount: 1, shiftCount: 1 })
  })

  it("a failed occurrence is terminal and never reopened by the hourly run", () => {
    expect(triggeredCustomReminders(groups, [rule()], now, [key("failed")])).toEqual([])
    expect(nextEventReminderPreview({ rules: [rule()], groups, now, occurrences: [key("failed")], eventRemindersEnabled: true }))
      .toMatchObject({ state: "blocked", reason: "no-upcoming-reminder" })
  })
})

describe("queued occurrence schedule (#1139)", () => {
  it("recomputes a queued occurrence from the current shift so a move back earlier is not lost", () => {
    const groups = groupsOf([registration({ startTime: "10:00" })])
    const changes = rescheduleQueuedOccurrences(groups, [rule({ value: 2 })], [{
      eventId: "evt-1", volunteerId: "vol-1", localDay: "2030-06-01", ruleId: "rule-1",
      status: "queued", dueAt: new Date("2030-06-01T16:00:00Z"),
    }])
    expect(changes).toEqual([{
      eventId: "evt-1", volunteerId: "vol-1", localDay: "2030-06-01", ruleId: "rule-1",
      dueAt: new Date("2030-06-01T06:00:00Z"),
    }])
  })

  it("leaves sent, unqueued and unknown-rule occurrences alone", () => {
    const groups = groupsOf([registration({ startTime: "10:00" })])
    const base = { eventId: "evt-1", volunteerId: "vol-1", localDay: "2030-06-01", ruleId: "rule-1", dueAt: new Date("2030-06-01T16:00:00Z") }
    expect(rescheduleQueuedOccurrences(groups, [rule({ value: 2 })], [{ ...base, status: "sent" }])).toEqual([])
    expect(rescheduleQueuedOccurrences(groups, [rule({ value: 2, enabled: false })], [{ ...base, status: "queued" }])).toEqual([])
    expect(rescheduleQueuedOccurrences(groups, [rule({ value: 2 })], [{ ...base, status: "queued", ruleId: "other" }])).toEqual([])
  })
})

describe("preview evaluator (#1139)", () => {
  const now = new Date("2030-06-01T06:00:00Z")
  const groups = groupsOf([
    registration({ id: "a", volunteerId: "vol-1", startTime: "10:00" }),
    registration({ id: "b", volunteerId: "vol-2", startTime: "10:00" }),
    registration({ id: "c", volunteerId: "vol-1", startTime: "12:00" }),
  ])

  it("queued when due now, with the rule, instant and recipient counts", () => {
    expect(nextEventReminderPreview({ rules: [rule({ value: 2 })], groups, now, eventRemindersEnabled: true })).toEqual({
      state: "queued", reason: null, detail: null, ruleId: "rule-1",
      dueAt: new Date("2030-06-01T06:00:00Z"), localDay: "2030-06-01",
      recipientCount: 2, shiftCount: 3,
    })
  })

  it("scheduled when the next instance is still in the future", () => {
    const preview = nextEventReminderPreview({
      rules: [rule({ unit: "days", value: 1 })], groups, now: new Date("2030-05-31T06:00:00Z"), eventRemindersEnabled: true,
    })
    expect(preview).toMatchObject({ state: "scheduled", dueAt: new Date("2030-05-31T08:00:00Z"), recipientCount: 2, shiftCount: 3 })
  })

  it("blocked by the event switch or by the organisation verdict", () => {
    expect(nextEventReminderPreview({ rules: [rule()], groups, now, eventRemindersEnabled: false }))
      .toMatchObject({ state: "blocked", reason: "event-off" })
    expect(nextEventReminderPreview({ rules: [rule()], groups, now, eventRemindersEnabled: true, organizationBlockedReason: "Organisation désactivée" }))
      .toMatchObject({ state: "blocked", reason: "organization-blocked", detail: "Organisation désactivée" })
  })

  it("blocked when the event has no rule at all (legacy path)", () => {
    expect(nextEventReminderPreview({ rules: [], groups, now, eventRemindersEnabled: true }))
      .toMatchObject({ state: "blocked", reason: "no-rules" })
  })

  it("blocked for a draft event, as the cron and the delivery resolver refuse it", () => {
    expect(nextEventReminderPreview({ rules: [rule()], groups, now, eventRemindersEnabled: true, eventPublished: false }))
      .toMatchObject({ state: "blocked", reason: "event-unpublished" })
  })

  it("uses the volunteer's own shift: at 09:00 a 16:00 volunteer is due at 14:00 local even if the day started at 08:00", () => {
    // The overview used to count back from the day's first shift (08:00), which had started; the
    // shared evaluator reads each volunteer's group, so the 16:00-only volunteer still has a send.
    const late = groupsOf([registration({ id: "late", volunteerId: "vol-late", startTime: "16:00" })])
    const early = groupsOf([registration({ id: "early", volunteerId: "vol-early", startTime: "08:00" })])
    const preview = nextEventReminderPreview({
      rules: [rule({ value: 2 })], groups: [...early, ...late], now: new Date("2030-06-01T09:00:00Z"), eventRemindersEnabled: true,
    })
    // 16:00 in Europe/Zurich is 14:00Z; the 2 h rule is due 12:00Z (14:00 local).
    expect(preview).toMatchObject({ state: "scheduled", dueAt: new Date("2030-06-01T12:00:00Z"), recipientCount: 1 })
  })
})

describe("next reminder attempt against both deadlines (#1139)", () => {
  const due = new Date("2030-06-01T08:00:00Z")

  it("uses the due instant when there is no delivery constraint", () => {
    expect(nextReminderAttemptAt(due, null)).toEqual(due)
  })

  it("waits for a retry or hold that is later than the due instant", () => {
    const retry = new Date("2030-06-01T08:05:00Z")
    expect(nextReminderAttemptAt(due, retry)).toEqual(retry)
  })

  it("uses a later due instant, or the constraint when that is later still", () => {
    const later = new Date("2030-06-01T16:00:00Z")
    expect(nextReminderAttemptAt(later, null)).toEqual(later)
    expect(nextReminderAttemptAt(later, new Date("2030-06-01T17:00:00Z"))).toEqual(new Date("2030-06-01T17:00:00Z"))
    expect(nextReminderAttemptAt(later, new Date("2030-06-01T07:00:00Z"))).toEqual(later)
  })
})


describe("settings payload and copy (#1139, PR 2)", () => {
  it("normalises the two modes, requires a rule in custom mode, and keeps positions", () => {
    expect(validateReminderRulesInput({ mode: "default" })).toEqual({ ok: true, mode: "default", rules: [] })
    expect(validateReminderRulesInput({ mode: "custom", rules: [] })).toMatchObject({
      ok: false, problem: { code: "empty" },
    })
    const ok = validateReminderRulesInput({
      mode: "custom",
      rules: [
        { id: "a", unit: "days", value: 7, enabled: true },
        { unit: "hours", value: 2, enabled: false },
      ],
    })
    expect(ok).toMatchObject({ ok: true, mode: "custom", rules: [{ id: "a", displayOrder: 0 }, { id: "", displayOrder: 1 }] })
    const bad = validateReminderRulesInput({ mode: "custom", rules: [{ unit: "hours", value: 1, enabled: true }] })
    expect(bad).toMatchObject({
      ok: false,
      problem: { code: "hours", values: { number: "1", min: "2", max: "336" } },
      rule: 1,
    })
  })

  it("words a delay, a list and the log's compact before/after", () => {
    expect(reminderRuleDelayBefore(tRem, { unit: "days", value: 1 })).toBe("1 jour avant")
    expect(reminderRuleDelayBefore(tRem, { unit: "hours", value: 2 })).toBe("2 heures avant")
    expect(reminderDelays(textsOf("eventReview"), [
      { unit: "days", value: 7, enabled: true },
      { unit: "days", value: 2, enabled: false },
      { unit: "hours", value: 2, enabled: true },
    ])).toBe("7 jours avant et 2 heures avant")
    expect(reminderRulesChange(
      { mode: "default", rules: [] },
      { mode: "custom", rules: [{ unit: "days", value: 7, enabled: true }, { unit: "hours", value: 2, enabled: false }] },
    )).toEqual({
      reminderRulesMode: { from: "default", to: "custom" },
      reminderRules: { from: "(aucun)", to: "7 jours, 2 heures (désactivé)" },
    })
  })

  it("says why the rules can't be saved, naming the rule", () => {
    const refusal = (rules: Parameters<typeof validateReminderRules>[0]) => {
      const result = validateReminderRules(rules)
      return result.ok ? null : reminderRuleProblemText(tRem, result.problem)
    }
    const hours = (value: number, unit = "hours") => ({ unit, value, enabled: true }) as ReminderRuleInput
    expect(refusal([hours(2), hours(3), hours(4), hours(5)])).toBe("Un événement ne peut pas avoir plus de 3 rappels.")
    expect(refusal([hours(1)])).toBe("Rappel 1 : un rappel en heures doit être compris entre 2 et 336 heures.")
    expect(refusal([hours(2), hours(2.5)])).toBe("Rappel 2 : le délai doit être un nombre entier.")
    expect(refusal([hours(1, "weeks")])).toBe("Rappel 1 : unité de rappel inconnue : « weeks ».")
    expect(refusal([hours(48), hours(2, "days")])).toBe("Les rappels 1 et 2 ont le même délai : 48 heures.")
    expect(reminderRuleProblemText(tRem, { code: "empty", values: {} })).toBe("Ajoutez au moins un rappel, ou choisissez les délais habituels.")
  })

  it("renders the preview in French, in the organisation's zone, with agreed plurals", () => {
    const at = new Date("2030-06-12T06:00:00Z")
    const scheduled = reminderPreviewView({
      state: "scheduled", reason: null, detail: null, ruleId: "r1", dueAt: at, localDay: "2030-06-12",
      recipientCount: 14, shiftCount: 22,
    })
    expect(customReminderPreviewSentence(tRem, scheduled, "Europe/Zurich")).toBe(
      "Prochain rappel : mercredi 12 juin à 08:00, pour 14 personnes (22 créneaux).",
    )
    expect(customReminderPreviewSentence(tRem, {
      state: "queued", reason: null, detail: null, ruleId: "r1", dueAt: at.toISOString(), localDay: "2030-06-12",
      recipientCount: 1, shiftCount: 1,
    }, "Europe/Zurich")).toBe("Un rappel est en cours d'envoi pour 1 personne (1 créneau).")
    expect(customReminderPreviewSentence(tRem, { state: "blocked", reason: "event-off", detail: null, ruleId: null, dueAt: null, localDay: null, recipientCount: 0, shiftCount: 0 }, "Europe/Zurich"))
      .toBe("Les rappels automatiques sont coupés pour cet événement : aucun rappel ne partira.")
    expect(customReminderPreviewSentence(tRem, { state: "blocked", reason: "event-unpublished", detail: null, ruleId: null, dueAt: null, localDay: null, recipientCount: 0, shiftCount: 0 }, "Europe/Zurich"))
      .toBe("L'événement n'est pas publié : les rappels ne partiront qu'après sa publication.")
    expect(customReminderPreviewSentence(tRem, { state: "blocked", reason: "organization-blocked", detail: "org_inactive", ruleId: null, dueAt: null, localDay: null, recipientCount: 0, shiftCount: 0 }, "Europe/Zurich"))
      .toBe("L'organisation est désactivée : aucun email ne partira.")
    expect(customReminderPreviewSentence(tRem, { state: "blocked", reason: "no-enabled-rule", detail: null, ruleId: null, dueAt: null, localDay: null, recipientCount: 0, shiftCount: 0 }, "Europe/Zurich"))
      .toBe("Tous les rappels de cet événement sont désactivés : aucun email ne partira.")
    expect(customReminderPreviewSentence(tRem, { state: "blocked", reason: "no-upcoming-reminder", detail: null, ruleId: null, dueAt: null, localDay: null, recipientCount: 0, shiftCount: 0 }, "Europe/Zurich"))
      .toBe("Rien à envoyer pour l'instant : aucun créneau à venir ne peut encore recevoir ces rappels.")
  })
})

describe("rules set up after their due instant", () => {
  // 10:00 Zurich on 2030-06-01 is 08:00Z; the place was taken on 1 May, long before any due instant.
  const placeGroups = () => groupsOf([registration({ startTime: "10:00", createdAt: "2030-05-01T00:00:00Z" })])

  it("a rule created after its due instant sends nothing", () => {
    const now = new Date("2030-06-01T07:30:00Z")
    // 2 h rule due 06:00Z, created at 07:00Z.
    const late = rule({ value: 2, activeSince: new Date("2030-06-01T07:00:00Z") })
    expect(reminderRuleStatus(placeGroups()[0], late, now).status).toBe("late")
    expect(triggeredCustomReminders(placeGroups(), [late], now)).toEqual([])
  })

  it("falls back to createdAt when the rule has no activation instant", () => {
    const now = new Date("2030-06-01T07:30:00Z")
    const late = rule({ value: 2, activeSince: null, createdAt: new Date("2030-06-01T07:00:00Z") })
    expect(reminderRuleStatus(placeGroups()[0], late, now).status).toBe("late")
    const onTime = rule({ value: 2, activeSince: null, createdAt: new Date("2030-05-20T00:00:00Z") })
    expect(reminderRuleStatus(placeGroups()[0], onTime, now).status).toBe("due")
  })

  it("a rule created before its due instant sends once", () => {
    const now = new Date("2030-06-01T06:30:00Z")
    const onTime = rule({ value: 2, activeSince: new Date("2030-05-20T00:00:00Z") })
    const triggers = triggeredCustomReminders(placeGroups(), [onTime], now)
    expect(triggers).toHaveLength(1)
    const sent: ReminderOccurrenceKey[] = [{ eventId: "evt-1", volunteerId: "vol-1", localDay: "2030-06-01", ruleId: "rule-1", status: "sent" }]
    expect(triggeredCustomReminders(placeGroups(), [onTime], new Date("2030-06-01T07:30:00Z"), sent)).toEqual([])
  })

  it("a rule set up exactly at its due instant still sends", () => {
    const now = new Date("2030-06-01T06:00:00Z")
    const atDue = rule({ value: 2, activeSince: new Date("2030-06-01T06:00:00Z") })
    expect(reminderRuleStatus(placeGroups()[0], atDue, now).status).toBe("due")
  })

  it("a rule re-enabled after its due instant sends nothing", () => {
    const now = new Date("2030-06-01T07:30:00Z")
    // Created long ago, disabled, then enabled again at 07:00Z: its activation instant moved.
    const reEnabled = rule({
      value: 2,
      createdAt: new Date("2030-05-01T00:00:00Z"),
      activeSince: new Date("2030-06-01T07:00:00Z"),
    })
    expect(reminderRuleStatus(placeGroups()[0], reEnabled, now).status).toBe("late")
    expect(triggeredCustomReminders(placeGroups(), [reEnabled], now)).toEqual([])
  })

  it("is not announced by the preview", () => {
    const now = new Date("2030-06-01T07:30:00Z")
    const preview = nextEventReminderPreview({
      rules: [rule({ value: 2, activeSince: new Date("2030-06-01T07:00:00Z") })],
      groups: placeGroups(),
      now,
      eventRemindersEnabled: true,
    })
    expect(preview).toMatchObject({ state: "blocked", reason: "no-upcoming-reminder" })
  })

  it("changing the delays three times never sends more than the reminders set up in time", () => {
    // Place taken 14 days before, shift at 08:00Z on 1 June. One 1-day rule exists from the start.
    const groups = placeGroups()
    const original = rule({ id: "day", unit: "days", value: 1, activeSince: new Date("2030-05-01T00:00:00Z") })
    const sent: ReminderOccurrenceKey[] = []
    let total = 0
    const run = (rules: ReminderRuleInput[], now: Date) => {
      const triggers = triggeredCustomReminders(groups, rules, now, sent)
      for (const t of triggers) {
        sent.push({ eventId: t.group.eventId, volunteerId: t.group.volunteerId, localDay: t.group.localDay, ruleId: t.rule.id, status: "sent" })
      }
      total += triggers.length
    }
    // The 1-day rule is due on 31 May 08:00Z and goes out once.
    run([original], new Date("2030-05-31T08:00:00Z"))
    expect(total).toBe(1)
    // Then, the evening before, three rounds of three new delays whose instants have all passed.
    for (const [round, base] of [336, 333, 330].entries()) {
      const at = new Date(Date.UTC(2030, 4, 31, 18, round * 5))
      const rules = [0, 1, 2].map((offset) => rule({
        id: `r${base - offset}`, unit: "hours", value: base - offset, activeSince: at,
      }))
      run(rules, new Date(at.getTime() + 60_000))
    }
    expect(total).toBe(1)
  })
})
