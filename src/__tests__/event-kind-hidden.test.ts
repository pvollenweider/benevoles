// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { readdirSync, readFileSync } from "node:fs"
import { join } from "node:path"
import { describe, expect, it } from "vitest"
import { isVolunteering, volunteeringOnly } from "@/lib/event-kind"
import { eventAsksConvention } from "@/lib/volunteer-charter"
import { workloadGateOf } from "@/lib/workload-guard"
import { blocksWorkload, newWorkloadNotices, recapWorkloadNotices, workloadByPerson, workloadModeOf, workloadNotices } from "@/lib/workload-view"
import { volunteerHourEntries, type HourRegistration } from "@/lib/volunteer-hours"
import { eventSummary } from "@/lib/event-summary"

/** What an activity does not have (#2049): the setting is kept, and nothing reads it as on. */

const activity = { kind: "activite" }
const volunteering = { kind: "benevolat" }

describe("volunteeringOnly", () => {
  it("lets the setting speak for volunteering, never for an activity", () => {
    expect([volunteeringOnly(volunteering, true), volunteeringOnly(volunteering, false), volunteeringOnly(activity, true)]).toEqual([true, false, false])
    expect([isVolunteering(volunteering), isVolunteering(activity)]).toEqual([true, false])
    // A setting the query forgot is off, never on.
    expect(volunteeringOnly(volunteering, undefined as unknown as boolean)).toBe(false)
  })
})

describe("the volunteer convention", () => {
  it("is asked as the organisation decided, and never for an activity", () => {
    expect(eventAsksConvention(volunteering, { volunteerConventionEnabled: true })).toBe(true)
    expect(eventAsksConvention(volunteering, null)).toBe(true)
    expect(eventAsksConvention(volunteering, { volunteerConventionEnabled: false })).toBe(false)
    expect(eventAsksConvention(activity, { volunteerConventionEnabled: true })).toBe(false)
  })
})

describe("workload", () => {
  const event = { ...activity, workloadProtectionEnabled: true, workloadPolicy: null, startDate: "2031-07-01", endDate: "2031-07-02" }
  // Fourteen hours in a row: said for volunteering, whatever the settings.
  const long = [{ id: "a", date: "2031-07-01", startTime: "08:00", endTime: "15:00" }, { id: "b", date: "2031-07-01", startTime: "15:00", endTime: "22:00" }]
  const mode = workloadModeOf(event, "Europe/Zurich")

  it("neither blocks nor says anything on an activity", () => {
    expect(workloadGateOf(event)).toEqual({ kind: "off" })
    expect(mode).toEqual({ kind: "off" })
    expect(blocksWorkload(mode)).toBe(false)
    expect(workloadNotices(long, mode)).toEqual([])
    expect(newWorkloadNotices([], long, mode)).toEqual([])
    expect(recapWorkloadNotices(long, [], mode)).toEqual([])
    expect(workloadByPerson(long.map((shift) => ({ volunteerId: "v", status: "active", shift })), mode).size).toBe(0)
  })

  it("comes back with volunteering", () => {
    expect(workloadGateOf({ ...event, ...volunteering })).toEqual({ kind: "incomplete" })
    expect(workloadNotices(long, workloadModeOf({ ...event, ...volunteering, workloadProtectionEnabled: false }, "Europe/Zurich"))).not.toEqual([])
  })
})

describe("hours", () => {
  const reg = (kind: string): HourRegistration & { volunteerId: string } => ({
    id: kind, volunteerId: "v", status: "active", checkedInAt: new Date("2031-07-01T08:00:00Z"), attendanceStatus: null, outsideVolunteering: false,
    shift: { id: "s", roleName: "Yoga", label: "Yoga", date: "2031-07-01", startTime: "09:00", endTime: "11:00", status: "open" },
    event: { id: kind, title: kind, kind },
  })

  it("of an activity are not volunteer hours", () => {
    expect(volunteerHourEntries([reg("activite"), reg("benevolat")], "Europe/Zurich").map((e) => e.eventId)).toEqual(["benevolat"])
  })

  it("still count in the activity's own summary: its people came", () => {
    expect(eventSummary([reg("activite")], new Set(), [], [], "Europe/Zurich")).toMatchObject({ distinctVolunteers: 1, plannedMinutes: 120 })
  })
})

/**
 * Files that name one of these settings without asking the kind: they store it, edit it, copy it,
 * name it in the log, or receive it already decided. Any other file goes through the helpers.
 */
// `Event.teamNotesEnabled` in a comment names the column, it reads nothing.
const FLAGS = /(?<!\bEvent)(?:\.|\?\.)(replacementCallsEnabled|teamNotesEnabled|volunteerConventionEnabled|workloadProtectionEnabled)\b/
const HELPERS = /volunteeringOnly\(|isVolunteering\(|eventAsksConvention\(/
const WITHOUT_KIND: Record<string, string> = {
  "src/app/[eventSlug]/EventPageClient.tsx": "receives what public-event.ts decided",
  "src/app/admin/settings/admins/page.tsx": "the organisation's own setting",
  "src/app/api/admin/events/[id]/replacement-call/route.ts": "receives what open-shifts-data.ts decided",
  "src/app/admin/events/[id]/staffing/search/page.tsx": "receives what open-shifts-data.ts decided",
  "src/app/api/admin/settings/organization/route.ts": "saves the setting",
  "src/components/admin/EventForm.tsx": "edits the setting, not shown for an activity",
  "src/lib/event-duplicate.ts": "copies the setting",
  "src/lib/public-signup.ts": "receives what public-event.ts decided",
  "src/lib/workload-policy-data.ts": "saves and shows the setting",
}

describe("readers of these settings", () => {
  const files = readdirSync("src", { recursive: true, encoding: "utf8" })
    .map((f) => join("src", f))
    .filter((f) => /\.tsx?$/.test(f) && !/__tests__|__integration__|generated/.test(f))
  const readers = files.filter((f) => FLAGS.test(readFileSync(f, "utf8")))

  it("ask the kind of the event first", () => {
    expect(readers.filter((f) => !HELPERS.test(readFileSync(f, "utf8")) && !WITHOUT_KIND[f])).toEqual([])
  })

  it("has no exception left for a file that no longer needs it", () => {
    expect(Object.keys(WITHOUT_KIND).filter((f) => !readers.includes(f))).toEqual([])
  })
})
