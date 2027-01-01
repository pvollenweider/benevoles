// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only
import { textsOf } from "../../../src/i18n/testing"
import { readFileSync } from "node:fs"
import path from "node:path"
import { describe, expect, test } from "vitest"
import { createTranslator } from "use-intl/core"
import { dayInSentence, deadlineParts } from "../../../src/i18n/format"
import { messagesFor } from "../../../src/i18n/messages"
import { BETA_CAPABILITIES } from "../../../src/lib/beta-capabilities"
import { addRange, chooseDay, copyPreviousDay, editorFrom, editorSubmission, setRangeTime, type EditorState } from "../../../src/lib/availability-editor"
import { answerState, applySubmission, availabilityDates, nextDate } from "../../../src/lib/event-availability"
import { answersOpen, eventDatesLabel } from "../../../src/lib/event-availability-text"
import { renderAvailabilityRequest, type AvailabilityRequestData } from "../../../src/lib/notifications/templates/availability"
import volunteerEmails from "../../../messages/fr/emails/volunteer-emails.json"
import { formatMoment } from "../../../src/lib/registration-window"
import { addDays } from "../../../src/lib/shift-series"
import { dayLabel } from "../../../src/lib/spoken-time"
import { frenchTimes } from "../../../src/lib/spoken-time-answer"
import { fullNameOf } from "../fixture-names"
import { VA_EXPECTED, VA_TYPED, VOLUNTEER_AVAILABILITY_OWNER_EMAIL } from "../record-volunteer-event-availability"
import {
  VA_BETA_OPEN, VA_DEADLINE, VA_EVENT, VA_ORG, VA_OWNER, VA_PERSON_EMAIL, VA_TIME_ZONE, VA_VOLUNTEER, vaDeadline, vaFirstDay,
} from "../../../scripts/seed-video-volunteer-availability"

const collection = textsOf("availabilityCollection")

/**
 * The VOLUNTEER_EVENT_AVAILABILITY take judged before it is filmed: the seeded event
 * (scripts/seed-video-volunteer-availability.ts), the email the product sends, and the page's own
 * words for what the take types (VA_TYPED) and what the narration says (VA_EXPECTED): the deadline
 * sentences, the dates, the copy of Friday's hours, the night hint, the saved answer and its state.
 */

const root = path.resolve(__dirname, "../../..")
const read = (file: string) => readFileSync(path.join(root, file), "utf8")
const recorder = read("videos/lib/record-volunteer-event-availability.ts")
/** The page's texts, and its form's (messages/fr/personal/availability.json, availability-form.json). */
const page = createTranslator({ locale: "fr", messages: messagesFor("fr"), namespace: "availability" })
const form = createTranslator({ locale: "fr", messages: messagesFor("fr"), namespace: "availabilityForm" })
const bare = (chunks: string) => chunks
const mailbox = read("videos/lib/prepare-settings-mailbox.ts")
const manifest = JSON.parse(read("videos/manifests/volunteer-event-availability.json")) as { segments: { id: string; transcript: string }[]; viewer: { remember: string[] } }
const viewer = manifest.viewer
const transcript = (id: string) => manifest.segments.find((s) => s.id === id)!.transcript

const TODAY = "2026-10-31"
/** Take days whose event weekend or deadline meets a clock change, and an ordinary one. */
const TAKE_DAYS = [TODAY, "2026-10-09", "2027-03-12", "2026-10-16", "2027-03-19", "2026-12-20"]
const lower = (s: string) => s.charAt(0).toLowerCase() + s.slice(1)
/** Spaces as Playwright compares text: non-breaking ones (French typography) read as plain spaces. */
const norm = (s: string) => s.replace(/\s+/g, " ")

/** The form after the take's actions, built with the page's own functions in the take's order. */
function takeForm(today: string): { dates: string[]; state: EditorState } {
  const first = vaFirstDay(today)
  const dates = availabilityDates(new Date(first), new Date(addDays(first, 2)))
  let state = editorFrom(dates, [])
  const [fri, sat, sun] = dates
  state = chooseDay(state, fri, "available")
  state = setRangeTime(state, fri, state.days[0].ranges[0].key, "start", VA_TYPED.friday[0].start)
  state = setRangeTime(state, fri, state.days[0].ranges[0].key, "end", VA_TYPED.friday[0].end)
  state = addRange(state, fri)
  state = setRangeTime(state, fri, state.days[0].ranges[1].key, "start", VA_TYPED.friday[1].start)
  state = setRangeTime(state, fri, state.days[0].ranges[1].key, "end", VA_TYPED.friday[1].end)
  state = copyPreviousDay(state, sat)
  state = chooseDay(state, sun, "unavailable")
  return { dates, state }
}

describe("VOLUNTEER_EVENT_AVAILABILITY fixture", () => {
  test("the event runs Friday to Sunday at least two weeks ahead; the deadline is the Friday before, at 20h", () => {
    for (const today of TAKE_DAYS) {
      const first = vaFirstDay(today)
      const dates = availabilityDates(new Date(first), new Date(addDays(first, 2)))
      expect(dates.map((d) => dayLabel(d).split(" ")[0]), today).toEqual(["Vendredi", "Samedi", "Dimanche"])
      expect(first >= addDays(today, 14), today).toBe(true)
      const deadline = vaDeadline(first)
      expect(formatMoment(frenchTimes, deadline, VA_TIME_ZONE), today).toBe(`${lower(dayLabel(addDays(first, -VA_DEADLINE.daysBefore)))} à 20h`)
      expect(formatMoment(frenchTimes, deadline, VA_TIME_ZONE).startsWith("vendredi "), today).toBe(true)
      // Open during the take (« jusque-là, tu peux répondre ou changer tes réponses »).
      expect(answersOpen(deadline, new Date(`${today}T12:00:00Z`)), today).toBe(true)
    }
  })

  test("the page's sentences the narration reads: title, intro, deadline, not answered yet", () => {
    const first = vaFirstDay(TODAY)
    const deadline = vaDeadline(first)
    expect(page.markup("title", { eventTitle: VA_EVENT.title, event: bare })).toBe(VA_EXPECTED.pageTitle)
    expect(VA_EXPECTED.eventTitle).toBe(VA_EVENT.title)
    expect(VA_EXPECTED.organizationName).toBe(VA_ORG.name)
    expect(norm(page("intro", { team: VA_ORG.name }))).toBe(VA_EXPECTED.intro)
    expect(VA_EXPECTED.intro).toContain("Pas besoin de compte. Tes réponses restent entre toi et Association des Lanternes de Combe-Aurel.")
    expect(norm(page("deadline.open", deadlineParts(deadline, VA_TIME_ZONE)))).toBe(`${VA_EXPECTED.deadlineLead}${formatMoment(frenchTimes, deadline, VA_TIME_ZONE)}.`)
    expect(page("state.none")).toBe(VA_EXPECTED.notAnswered)
    expect(page("state.complete")).toBe(VA_EXPECTED.answered)
    expect(page("save")).toBe(VA_EXPECTED.save)
  })

  test("the email: subject the recorder waits for, the deadline, the link label", () => {
    const first = vaFirstDay(TODAY)
    const deadline = vaDeadline(first)
    // What src/lib/event-availability-server.ts availabilityRequestPayload puts in the email.
    const data: AvailabilityRequestData = {
      firstName: VA_VOLUNTEER.firstName, organizationName: VA_ORG.name, eventTitle: VA_EVENT.title,
      datesLabel: eventDatesLabel(collection, new Date(first), new Date(addDays(first, 2))), deadlineLabel: formatMoment(frenchTimes, deadline, VA_TIME_ZONE),
      orgSlug: VA_ORG.slug, token: "x".repeat(43), reminder: false,
    }
    const mail = renderAvailabilityRequest({ kind: "availability_request", recipient: { email: VA_VOLUNTEER.email, name: fullNameOf(VA_VOLUNTEER.firstName) }, organizationId: VA_ORG.id, dedupeKey: "k", data })
    expect(recorder).toContain("m.Subject === `[${VA_EXPECTED.organizationName}] Tes disponibilités pour ${VA_EXPECTED.eventTitle}`")
    expect(mail.subject).toBe(`[${VA_EXPECTED.organizationName}] Tes disponibilités pour ${VA_EXPECTED.eventTitle}`)
    const text = norm(mail.text)
    expect(text).toContain(`Bonjour ${VA_TYPED.firstName},`)
    expect(text).toContain(`${VA_EXPECTED.emailDeadlineLead}${formatMoment(frenchTimes, deadline, VA_TIME_ZONE)}.`)
    expect(text).toContain("Ce lien personnel permet de voir et modifier tes disponibilités.")
    expect(volunteerEmails.availability.button).toBe(VA_EXPECTED.linkLabel)
    expect(mail.html).toContain(`>${VA_EXPECTED.linkLabel}</a>`)
    // The recorder reads the link path from the text version.
    expect(/https?:\/\/\S+?(\/disponibilites\/[A-Za-z0-9_-]+)/.exec(mail.text)?.[1]).toBe(`/disponibilites/${"x".repeat(43)}`)
  })

  test("the labels the take taps are the editor's", () => {
    expect(form("available")).toBe(VA_EXPECTED.available)
    expect(form("unavailable")).toBe(VA_EXPECTED.unavailable)
    expect(form.markup("add", { day: "", hidden: () => "" })).toBe(VA_EXPECTED.addRange)
    expect(form("cannotCome")).toBe(VA_EXPECTED.allUnavailableHeading)
    expect(form("allUnavailable")).toBe(VA_EXPECTED.allUnavailableButton)
    expect(VA_EXPECTED.allUnavailableButton).toBe("Pas disponible pendant tout l'événement")
  })

  test("Friday's night range ends the next morning, on Saturday; the copy names Friday and brings both ranges to Saturday", () => {
    for (const today of TAKE_DAYS) {
      const { dates, state } = takeForm(today)
      const nextDay = (date: string) => norm(form("endsNextDay", { day: dayInSentence(nextDate(date)) }))
      expect(nextDay(dates[0])).toMatch(/^Fin : se termine le lendemain, samedi /)
      expect(nextDay(dates[1])).toMatch(/^Fin : se termine le lendemain, dimanche /)
      expect(form("copyHours", { day: dayInSentence(dates[0]) })).toMatch(/^Reprendre les horaires du vendredi /)
      expect(state.days[1].choice).toBe("available")
      expect(state.days[1].ranges.map((r) => `${r.start}-${r.end}`)).toEqual(VA_TYPED.friday.map((r) => `${r.start}-${r.end}`))
    }
  })

  test("the saved answer: every date answered, no overlap, whatever the take's day, clock changes included", () => {
    for (const today of TAKE_DAYS) {
      const { dates, state } = takeForm(today)
      const built = editorSubmission(state)
      expect(built.ok, today).toBe(true)
      if (!built.ok) continue
      const applied = applySubmission(built.days, [], dates, VA_TIME_ZONE)
      expect(applied.ok, `${today}: ${applied.ok ? "" : applied.refusal.code}`).toBe(true)
      expect(answerState(dates, built.days.map((d) => ({ date: d.date, rangeCount: d.ranges.length }))), today).toBe("complete")
      expect(built.days.map((d) => d.ranges.map((r) => `${r.start}-${r.end}`).join(" "))).toEqual(["09:00-12:00 20:00-03:00", "09:00-12:00 20:00-03:00", ""])
    }
  })

  test("the saved confirmation says until when the same link can change the answers", () => {
    const deadline = vaDeadline(vaFirstDay(TODAY))
    expect(norm(page("saved.until", deadlineParts(deadline, VA_TIME_ZONE)))).toBe(`${VA_EXPECTED.savedLead}${formatMoment(frenchTimes, deadline, VA_TIME_ZONE)}.`)
  })

  test("the narration says what the take types and shows", () => {
    expect(transcript("va-hours")).toContain("le début, neuf heures, et la fin, midi")
    expect(VA_TYPED.friday[0]).toEqual({ start: "09:00", end: "12:00" })
    expect(transcript("va-night")).toContain("de vingt heures jusqu'à trois heures")
    expect(VA_TYPED.friday[1]).toEqual({ start: "20:00", end: "03:00" })
    expect(transcript("va-copy")).toContain("Reprendre les horaires du vendredi")
    expect(transcript("va-unavailable")).toContain(`bouton ${VA_EXPECTED.allUnavailableButton}`)
    expect(transcript("va-save")).toContain(VA_EXPECTED.save)
    expect(transcript("va-email")).toContain(`appuie sur ${VA_EXPECTED.linkLabel}`)
    // Volunteer video: the viewer is « tu » (codex-video-rules); one event's dates, the habitual availability named apart in the viewer notes.
    expect(transcript("va-welcome")).toContain("pour cet événement précis, date par date")
    expect(viewer.remember.join(" ")).toContain("Tes disponibilités habituelles, sur ta page « Mes inscriptions », sont une autre chose.")
    for (const s of manifest.segments) expect(s.transcript, s.id).not.toMatch(/\bvous\b/i)
  })

  test("the recorder opens what the seed created, and the mailbox cleanup owns exactly the fixture's addresses", () => {
    expect(recorder).toContain(`const EVENT_ID = "${VA_EVENT.id}"`)
    expect(recorder).toContain(`const VOLUNTEER_ID = "${VA_VOLUNTEER.id}"`)
    expect(recorder).toContain(`const VOLUNTEER_EMAIL = "${VA_VOLUNTEER.email}"`)
    expect(VOLUNTEER_AVAILABILITY_OWNER_EMAIL).toBe(VA_OWNER.email)
    expect(VA_TYPED.firstName).toBe(VA_VOLUNTEER.firstName)
    expect(fullNameOf(VA_VOLUNTEER.firstName)).toBe("Morgane Korhonen")
    for (const address of [VA_OWNER.email, VA_VOLUNTEER.email]) {
      expect(VA_PERSON_EMAIL.test(address)).toBe(true)
      expect(address.endsWith("@example.org")).toBe(true)
    }
    expect(mailbox).toContain(`"volunteer-event-availability": /${VA_PERSON_EMAIL.source}/,`)
    expect(recorder).not.toMatch(/from ["'][./]*scripts\//)
  })

  test("the beta list opens only the dated availability, a shipped capability", () => {
    expect(VA_BETA_OPEN).toEqual(["availability"])
    expect(BETA_CAPABILITIES.availability.shipped).toBe(true)
  })
})
