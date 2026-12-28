// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { beforeEach, describe, it, expect, vi } from "vitest"

const db = vi.hoisted(() => ({
  reminderOccurrence: { findUnique: vi.fn() },
  event: { findUnique: vi.fn() },
  eventReminderRule: { findUnique: vi.fn() },
  registration: { findMany: vi.fn() },
}))
vi.mock("@/lib/prisma", () => ({ prisma: db }))
const sendPushToVolunteer = vi.hoisted(() => vi.fn().mockResolvedValue(undefined))
vi.mock("../push", () => ({ sendPushToVolunteer }))

import {
  CUSTOM_REMINDER_KIND,
  buildCustomReminderPayload,
  isCustomRuleReminder,
  resolveCustomRuleReminder,
  sendCustomReminderPush,
  type CustomReminderEvent,
  type CustomReminderGroup,
} from "../reminder-occurrence-delivery"
import type { NotificationPayload } from "../notifications/types"

/** Last-moment re-read of a custom reminder before the outbox sends it (#1139). */

// Shift on 2030-06-15 at 10:00 in Zurich (UTC+2) = 08:00Z. A 24 h rule is due 2030-06-14 08:00Z.
const SHIFT_START = new Date("2030-06-15T08:00:00Z")
const DUE_AT = new Date("2030-06-14T08:00:00Z")
const NOW = new Date("2030-06-14T09:00:00Z")

const event = (over: Record<string, unknown> = {}) => ({
  id: "evt-1",
  organizationId: "org-1",
  title: "Fête du village",
  publicStatus: "published",
  remindersEnabled: true,
  latitude: null,
  longitude: null,
  dayContactName: null,
  dayContactPhone: null,
  cancelDeadlineDays: null,
  cancelDeadlineHours: null,
  organization: { name: "Association du village", slug: "village", timeZone: "Europe/Zurich" },
  sectorLeaders: [],
  ...over,
})

const rule = (over: Record<string, unknown> = {}) => ({
  id: "rule-1",
  eventId: "evt-1",
  unit: "hours",
  value: 24,
  enabled: true,
  archivedAt: null,
  activeSince: new Date("2030-01-01T00:00:00Z"),
  createdAt: new Date("2030-01-01T00:00:00Z"),
  ...over,
})

const registration = (over: Record<string, unknown> = {}) => ({
  id: "reg-1",
  volunteerId: "vol-1",
  eventId: "evt-1",
  status: "active",
  createdAt: new Date("2030-05-01T10:00:00Z"),
  editTokenEnc: null,
  editTokenLegacy: "tok-personal",
  signupConfirmation: null,
  volunteer: { email: "marie.dupont@example.org", firstName: "Marie" },
  shift: {
    id: "shift-1",
    label: "Bar du soir",
    roleName: "Bar",
    date: new Date("2030-06-15T00:00:00Z"),
    startTime: "10:00",
    endTime: "14:00",
    locationDetails: "Salle communale",
    contactName: null,
    contactPhone: null,
    instructions: null,
    latitude: null,
    longitude: null,
  },
  ...over,
})

const occurrence = (over: Record<string, unknown> = {}) => ({
  id: "occ-1",
  eventId: "evt-1",
  volunteerId: "vol-1",
  localDay: "2030-06-15",
  ruleId: "rule-1",
  status: "queued",
  lastError: null,
  ...over,
})

const queuedPayload = (data: Record<string, unknown> = { occurrenceId: "occ-1" }): NotificationPayload => ({
  kind: CUSTOM_REMINDER_KIND,
  recipient: { email: "marie.dupont@example.org", name: "Marie" },
  volunteerId: "vol-1",
  organizationId: "org-1",
  data,
}) as NotificationPayload

/** Wires every lookup of a sendable reminder; a test overrides what it wants to break. */
function arrange(over: { occurrence?: unknown; event?: unknown; rule?: unknown; registrations?: unknown[] } = {}) {
  db.reminderOccurrence.findUnique.mockResolvedValue("occurrence" in over ? over.occurrence : occurrence())
  db.event.findUnique.mockResolvedValue("event" in over ? over.event : event())
  db.eventReminderRule.findUnique.mockResolvedValue("rule" in over ? over.rule : rule())
  db.registration.findMany.mockResolvedValue(over.registrations ?? [registration()])
}

beforeEach(() => {
  vi.clearAllMocks()
})

describe("isCustomRuleReminder", () => {
  it("recognises the custom reminder kind only", () => {
    expect(isCustomRuleReminder(queuedPayload())).toBe(true)
    expect(isCustomRuleReminder({ ...queuedPayload(), kind: "reminder_j1" } as unknown as NotificationPayload)).toBe(false)
  })
})

describe("buildCustomReminderPayload", () => {
  const group = (regs: ReturnType<typeof registration>[]): CustomReminderGroup =>
    ({
      volunteerId: "vol-1",
      eventId: "evt-1",
      localDay: "2030-06-15",
      registrations: regs,
      earliestStart: SHIFT_START,
    }) as unknown as CustomReminderGroup

  const build = (over: Partial<Parameters<typeof buildCustomReminderPayload>[0]> = {}) =>
    buildCustomReminderPayload({
      occurrenceId: "occ-1",
      rule: { id: "rule-1", unit: "hours", value: 24 },
      event: event() as unknown as CustomReminderEvent,
      group: group([registration()]),
      now: NOW,
      timeZone: "Europe/Zurich",
      ...over,
    })

  it("builds the recipient, the identifiers and the personal link from the first registration", () => {
    const payload = build()
    expect(payload.kind).toBe(CUSTOM_REMINDER_KIND)
    expect(payload.recipient).toEqual({ email: "marie.dupont@example.org", name: "Marie" })
    expect(payload.volunteerId).toBe("vol-1")
    expect(payload.organizationId).toBe("org-1")
    expect(payload.data).toMatchObject({
      occurrenceId: "occ-1",
      ruleId: "rule-1",
      localDay: "2030-06-15",
      volunteerName: "Marie",
      eventTitle: "Fête du village",
      eventId: "evt-1",
      organizationName: "Association du village",
      orgSlug: "village",
      editToken: "tok-personal",
    })
  })

  it("lists every shift of the group with its place", () => {
    const second = registration({
      id: "reg-2",
      shift: { ...registration().shift, id: "shift-2", label: "Caisse", roleName: "Caisse", startTime: "15:00", endTime: "18:00" },
    })
    const data = build({ group: group([registration(), second]) }).data as { shifts: { label: string; startTime: string; locationDetails: string | null }[] }
    expect(data.shifts.map((s) => s.label)).toEqual(["Bar du soir", "Caisse"])
    expect(data.shifts[0].startTime).toBe("10:00")
    expect(data.shifts[0].locationDetails).toBe("Salle communale")
  })

  it("rounds the hours until the start and carries the rule delay in hours", () => {
    const data = build().data as { hoursUntil: number; ruleHours: number }
    expect(data.hoursUntil).toBe(23)
    expect(data.ruleHours).toBe(24)
    const days = build({ rule: { id: "rule-2", unit: "days", value: 2 } }).data as { ruleHours: number }
    expect(days.ruleHours).toBe(48)
  })

  it("never reports negative hours when the start already passed", () => {
    const data = build({ now: new Date("2030-06-16T00:00:00Z") }).data as { hoursUntil: number }
    expect(data.hoursUntil).toBe(0)
  })

  it("adds the day contact and the sector leaders of the role", () => {
    const data = build({
      event: event({
        dayContactName: "Luc Favre",
        dayContactPhone: "079 555 12 34",
        sectorLeaders: [{ roleName: "Bar", name: "Sophie Rochat" }, { roleName: "Caisse", name: "Hugo Moret" }],
      }) as unknown as CustomReminderEvent,
    }).data as { shifts: { dayContactName?: string; sectorLeaderNames?: string[] }[] }
    expect(data.shifts[0].dayContactName).toBe("Luc Favre")
    expect(data.shifts[0].sectorLeaderNames).toEqual(["Sophie Rochat"])
  })

  it("has no cancel notice and is not closed without an earlier deadline", () => {
    const data = build().data as { cancelNotice: string | null; cancelClosed: boolean }
    expect(data.cancelNotice).toBeNull()
    expect(data.cancelClosed).toBe(false)
  })

  it("says the deadline is still ahead while it is", () => {
    const data = build({ event: event({ cancelDeadlineDays: 1 }) as unknown as CustomReminderEvent, now: new Date("2030-06-13T09:00:00Z") }).data as {
      cancelNotice: string
      cancelClosed: boolean
    }
    expect(data.cancelNotice).toContain("Passé ce délai, préviens Association du village.")
    expect(data.cancelClosed).toBe(false)
  })

  it("marks the cancellation closed once the earlier deadline has passed", () => {
    const data = build({ event: event({ cancelDeadlineDays: 1 }) as unknown as CustomReminderEvent }).data as { cancelNotice: string; cancelClosed: boolean }
    expect(data.cancelNotice).toContain("Le délai pour annuler toi-même est passé")
    expect(data.cancelClosed).toBe(true)
  })
})

describe("resolveCustomRuleReminder", () => {
  it("cancels a payload without an occurrence id, without any lookup", async () => {
    const res = await resolveCustomRuleReminder(queuedPayload({}), NOW)
    expect(res).toEqual({ kind: "cancel", reason: "Rappel introuvable." })
    expect(db.reminderOccurrence.findUnique).not.toHaveBeenCalled()
  })

  it("cancels when the occurrence row is gone", async () => {
    arrange({ occurrence: null })
    expect(await resolveCustomRuleReminder(queuedPayload(), NOW)).toEqual({ kind: "cancel", reason: "Rappel introuvable." })
  })

  it("cancels an occurrence already sent", async () => {
    arrange({ occurrence: occurrence({ status: "sent" }) })
    expect(await resolveCustomRuleReminder(queuedPayload(), NOW)).toEqual({ kind: "cancel", reason: "Rappel déjà envoyé." })
  })

  it("repeats the recorded reason of a cancelled or failed occurrence, with a default", async () => {
    arrange({ occurrence: occurrence({ status: "cancelled", lastError: "Créneau supprimé." }) })
    expect(await resolveCustomRuleReminder(queuedPayload(), NOW)).toEqual({ kind: "cancel", reason: "Créneau supprimé." })
    arrange({ occurrence: occurrence({ status: "cancelled" }) })
    expect(await resolveCustomRuleReminder(queuedPayload(), NOW)).toEqual({ kind: "cancel", reason: "Rappel annulé." })
    arrange({ occurrence: occurrence({ status: "failed", lastError: "SMTP refusé." }) })
    expect(await resolveCustomRuleReminder(queuedPayload(), NOW)).toEqual({ kind: "cancel", reason: "SMTP refusé." })
    arrange({ occurrence: occurrence({ status: "failed" }) })
    expect(await resolveCustomRuleReminder(queuedPayload(), NOW)).toEqual({ kind: "cancel", reason: "Rappel en échec définitif." })
  })

  it("cancels when the event is missing, unpublished or has reminders off", async () => {
    const reason = "Rappels coupés pour cet événement."
    arrange({ event: null })
    expect(await resolveCustomRuleReminder(queuedPayload(), NOW)).toEqual({ kind: "cancel", reason })
    arrange({ event: event({ publicStatus: "draft" }) })
    expect(await resolveCustomRuleReminder(queuedPayload(), NOW)).toEqual({ kind: "cancel", reason })
    arrange({ event: event({ remindersEnabled: false }) })
    expect(await resolveCustomRuleReminder(queuedPayload(), NOW)).toEqual({ kind: "cancel", reason })
  })

  it("cancels when the rule is missing, archived, disabled or belongs to another event", async () => {
    const reason = "Rappel désactivé pour cet événement."
    for (const r of [null, rule({ archivedAt: new Date("2030-06-01T00:00:00Z") }), rule({ enabled: false }), rule({ eventId: "evt-2" })]) {
      arrange({ rule: r })
      expect(await resolveCustomRuleReminder(queuedPayload(), NOW)).toEqual({ kind: "cancel", reason })
    }
  })

  it("looks registrations up for live shifts of this volunteer and event only", async () => {
    arrange()
    await resolveCustomRuleReminder(queuedPayload(), NOW)
    expect(db.registration.findMany.mock.calls[0][0].where).toEqual({
      eventId: "evt-1",
      volunteerId: "vol-1",
      status: "active",
      shift: { status: { not: "cancelled" } },
    })
  })

  it("cancels when no registration remains on that day", async () => {
    const reason = "Plus aucune inscription confirmée ce jour-là."
    arrange({ registrations: [] })
    expect(await resolveCustomRuleReminder(queuedPayload(), NOW)).toEqual({ kind: "cancel", reason })
    // The only registration moved to another day: the occurrence's local day has no group left.
    arrange({ registrations: [registration({ shift: { ...registration().shift, date: new Date("2030-06-16T00:00:00Z") } })] })
    expect(await resolveCustomRuleReminder(queuedPayload(), NOW)).toEqual({ kind: "cancel", reason })
  })

  it("cancels once the first shift has started", async () => {
    arrange()
    expect(await resolveCustomRuleReminder(queuedPayload(), SHIFT_START)).toEqual({ kind: "cancel", reason: "Le créneau a commencé." })
  })

  it("cancels a rule whose delay is invalid", async () => {
    arrange({ rule: rule({ unit: "weeks" }) })
    expect(await resolveCustomRuleReminder(queuedPayload(), NOW)).toEqual({ kind: "cancel", reason: "Délai de rappel invalide." })
  })

  it("defers to the due instant when the shift moved later", async () => {
    arrange()
    const early = new Date("2030-06-14T07:00:00Z")
    expect(await resolveCustomRuleReminder(queuedPayload(), early)).toEqual({ kind: "defer", until: DUE_AT })
  })

  it("cancels a rule put in place after the reminder's due instant", async () => {
    arrange({ rule: rule({ activeSince: new Date("2030-06-14T08:30:00Z") }) })
    expect(await resolveCustomRuleReminder(queuedPayload(), NOW)).toEqual({ kind: "cancel", reason: "Rappel mis en place après son heure." })
  })

  it("falls back to the rule's creation date when it has no activeSince", async () => {
    arrange({ rule: rule({ activeSince: null, createdAt: new Date("2030-06-14T08:30:00Z") }) })
    expect(await resolveCustomRuleReminder(queuedPayload(), NOW)).toEqual({ kind: "cancel", reason: "Rappel mis en place après son heure." })
  })

  it("cancels when every place was confirmed after the due instant", async () => {
    arrange({ registrations: [registration({ signupConfirmation: { confirmedAt: new Date("2030-06-14T08:45:00Z") } })] })
    expect(await resolveCustomRuleReminder(queuedPayload(), NOW)).toEqual({
      kind: "cancel",
      reason: "Inscription confirmée après l'heure du rappel.",
    })
  })

  it("sends when at least one place of the day was active in time", async () => {
    const late = registration({ id: "reg-late", createdAt: new Date("2030-06-14T08:30:00Z"), editTokenLegacy: "tok-late" })
    arrange({ registrations: [late, registration()] })
    const res = await resolveCustomRuleReminder(queuedPayload(), NOW)
    expect(res.kind).toBe("send")
  })

  it("cancels a registration whose volunteer has no email", async () => {
    arrange({ registrations: [registration({ volunteer: { email: "  ", firstName: "Marie" } })] })
    expect(await resolveCustomRuleReminder(queuedPayload(), NOW)).toEqual({ kind: "cancel", reason: "Aucune adresse email." })
  })

  it("sends a freshly rebuilt payload", async () => {
    arrange()
    const res = await resolveCustomRuleReminder(queuedPayload(), NOW)
    if (res.kind !== "send") throw new Error(`expected send, got ${res.kind}`)
    expect(res.payload.recipient.email).toBe("marie.dupont@example.org")
    expect(res.payload.data).toMatchObject({ occurrenceId: "occ-1", ruleId: "rule-1", editToken: "tok-personal", hoursUntil: 23 })
    expect((res.payload.data as { orgToken?: string }).orgToken).toBeUndefined()
  })

  it("keeps the organisation-wide link issued when the reminder was queued", async () => {
    arrange()
    const res = await resolveCustomRuleReminder(queuedPayload({ occurrenceId: "occ-1", orgToken: "org-tok" }), NOW)
    if (res.kind !== "send") throw new Error(`expected send, got ${res.kind}`)
    expect((res.payload.data as { orgToken?: string }).orgToken).toBe("org-tok")
  })

  it("ignores a queued orgToken that is not a non-empty string", async () => {
    arrange()
    const res = await resolveCustomRuleReminder(queuedPayload({ occurrenceId: "occ-1", orgToken: "" }), NOW)
    if (res.kind !== "send") throw new Error(`expected send, got ${res.kind}`)
    expect((res.payload.data as { orgToken?: string }).orgToken).toBeUndefined()
  })
})

describe("sendCustomReminderPush", () => {
  const pushPayload = (data: Record<string, unknown>, volunteerId: string | null = "vol-1") =>
    ({ ...queuedPayload(), volunteerId, data }) as unknown as NotificationPayload
  const shift = (label: string, date = "samedi 15 juin") => ({ label, date })

  it("pushes the one-shift wording with the personal link and an occurrence tag", async () => {
    await sendCustomReminderPush(
      pushPayload({ occurrenceId: "occ-1", editToken: "tok-personal", eventTitle: "Fête du village", shifts: [shift("Bar du soir")] }),
    )
    expect(sendPushToVolunteer).toHaveBeenCalledWith("vol-1", {
      title: "Fête du village",
      body: "Rappel : ton créneau « Bar du soir » du samedi 15 juin arrive.",
      url: "/my/tok-personal",
      tag: "reminder-rule-occ-1",
    })
  })

  it("counts the shifts when there are several", async () => {
    await sendCustomReminderPush(
      pushPayload({ occurrenceId: "occ-1", editToken: "t", eventTitle: "Fête", shifts: [shift("Bar"), shift("Caisse")] }),
    )
    expect(sendPushToVolunteer.mock.calls[0][1].body).toBe("Rappel : tes 2 créneaux du samedi 15 juin arrivent.")
  })

  it("sends nothing without a volunteer, a personal link or any shift", async () => {
    await sendCustomReminderPush(pushPayload({ editToken: "t", shifts: [shift("Bar")] }, null))
    await sendCustomReminderPush(pushPayload({ editToken: "", shifts: [shift("Bar")] }))
    await sendCustomReminderPush(pushPayload({ editToken: "t", shifts: [] }))
    await sendCustomReminderPush(pushPayload({ editToken: "t" }))
    expect(sendPushToVolunteer).not.toHaveBeenCalled()
  })
})
