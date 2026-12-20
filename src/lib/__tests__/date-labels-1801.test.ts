import { describe, it, expect } from "vitest"
import { readFileSync } from "node:fs"
import { execSync } from "node:child_process"
import { shiftDeclineReason, shiftDeclineUnavailableMessage } from "../shift-declines"
import { defaultPeriod } from "../volunteer-hours"
import { recurrenceIssue, RECURRENCE_MAX_DAYS, type RecurrenceInput } from "../shift-recurrence"
import { buildIcs, type IcsShift } from "../ics"

// #1801: dates and periods shown or computed one day off, or cut without a word.

describe("an answer's day is read in the organisation's zone", () => {
  // 00:30 on 21 June in Zurich is still 20 June in UTC.
  const at = new Date("2026-06-20T22:30:00Z")
  it("in the search list", () => {
    expect(shiftDeclineReason(at, "Europe/Zurich")).toBe("A répondu non le 21 juin 2026")
  })
  it("in the answer to a second click", () => {
    expect(shiftDeclineUnavailableMessage({ kind: "declined", declinedAt: at }, "Europe/Zurich")).toBe("Tu as déjà indiqué le 21 juin 2026 ne pas pouvoir prendre ce créneau.")
  })
})

describe("the default hours period from 29 February", () => {
  it("starts on 28 February a year before, never 1 March", () => {
    expect(defaultPeriod(new Date("2028-02-29T12:00:00Z"), "Europe/Zurich")).toEqual({ from: "2027-02-28", to: "2028-02-29" })
  })
})

describe("a recurrence longer than its cap is refused, not cut", () => {
  const base: RecurrenceInput = { from: "2026-09-01", until: "2026-09-30", weekdays: [3], everyWeeks: 2, startTime: "14:00", endTime: "17:00", slotMinutes: 180, holidays: "none", closures: [] }
  it("refuses an until beyond the cap", () => {
    expect(recurrenceIssue({ ...base, until: "2029-01-01" })).toMatchObject({ field: "until" })
    expect(recurrenceIssue({ ...base, until: "2029-01-01" })!.message).toContain(`${RECURRENCE_MAX_DAYS} jours`)
  })
  it("accepts a period just under it", () => {
    expect(recurrenceIssue({ ...base, until: "2028-11-08" })).toBeNull()
  })
})

describe("the downloaded calendar file", () => {
  it("clips the practical details, never the note after them, and carries no personal link", () => {
    const shift: IcsShift = {
      registrationId: "reg-1", eventTitle: "Fête", roleName: "Bar", label: "Bar", date: "2026-07-04", startTime: "18:00", endTime: "23:00",
      url: "https://org.benevol.app/my/tok", details: ["x".repeat(2000)],
    }
    const ics = buildIcs([shift], { timeZone: "Europe/Zurich", now: new Date("2026-06-01T00:00:00Z") }).replace(/\r\n /g, "")
    const description = ics.split("\r\n").find((l) => l.startsWith("DESCRIPTION:"))!
    // The fixed note closes the description whole (commas escaped as ICS asks).
    expect(description.endsWith("Si un horaire change\\, vous recevrez un email : téléchargez à nouveau le fichier.")).toBe(true)
    expect(description).not.toContain("/my/tok")
    expect(description).toContain("…")
  })
})

describe("civil dates in emails are read in UTC", () => {
  it("no « weekday day month » label of a stored day without timeZone", () => {
    const files = execSync("git ls-files 'src/app/**/*.ts' 'src/lib/**/*.ts'", { encoding: "utf8" }).split("\n").filter((f) => f && !f.includes("__tests__"))
    const offenders = files.filter((f) => readFileSync(f, "utf8").includes('.toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long" })') && !f.endsWith("shifts-admin.ts"))
    expect(offenders).toEqual([])
  })
})
