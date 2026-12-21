// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { describe, expect, it } from "vitest"
import { buildTeamCalendar, teamCalendarEntries, TEAM_CALENDAR_MAX_LINES, type TeamCalendarEvent, type TeamCalendarShift } from "../team-calendar"
import {
  calendarFeedKey,
  orgCalendarFeedToken,
  parseOrgCalendarFeedToken,
  parseTeamCalendarFeedToken,
  teamCalendarFeedLinkValid,
  teamCalendarFeedToken,
  teamCalendarFeedUrls,
} from "../calendar-feed"
import { scrubUrl } from "../sentry-scrub"

const fete: TeamCalendarEvent = { id: "ev1", title: "Fête du village", publicStatus: "published", location: "Place de l'Église" }
const repair: TeamCalendarEvent = { id: "ev2", title: "Repair café", publicStatus: "draft", location: null }
const old: TeamCalendarEvent = { id: "ev3", title: "Ancienne fête", publicStatus: "archived", location: null }

let n = 0
const shift = (event: TeamCalendarEvent, date: string, startTime: string, endTime: string, filled: number, capacity: number, over: Partial<TeamCalendarShift> = {}): TeamCalendarShift => ({
  id: `s${++n}`, eventId: event.id, roleName: "Buvette", label: "Buvette", date, startTime, endTime, status: "open", capacity, filled, ...over,
})
const opts = { timeZone: "Europe/Zurich", fromDay: "2026-06-01", host: "benevol.app" }

describe("organisers' calendar entries (#1938)", () => {
  it("makes one entry per event and local day, from the first start to the last end, with the fill", () => {
    const entries = teamCalendarEntries([fete], [
      shift(fete, "2026-06-12", "18:00", "20:00", 3, 5),
      shift(fete, "2026-06-12", "20:00", "02:00", 2, 4, { roleName: "Bar", label: "Nuit" }),
      shift(fete, "2026-06-13", "10:00", "12:00", 1, 2),
    ], opts)
    expect(entries.map((e) => [e.day, e.summary])).toEqual([
      ["2026-06-12", "Fête du village · 5/9 places"],
      ["2026-06-13", "Fête du village · 1/2 places"],
    ])
    expect(entries[0].start.toISOString()).toBe("2026-06-12T16:00:00.000Z")
    expect(entries[0].end.toISOString()).toBe("2026-06-13T00:00:00.000Z")
    expect(entries[0].description).toBe("2 créneaux, 5/9 places prises :\n18:00–20:00 Buvette · 3/5\n20:00–02:00 Bar · Nuit · 2/4")
    expect(entries[0].uid).toBe("team-ev1-2026-06-12@benevol.app")
  })

  it("names drafts, leaves out archived events, cancelled shifts and days before the window", () => {
    const entries = teamCalendarEntries([fete, repair, old], [
      shift(repair, "2026-06-20", "09:00", "12:00", 0, 1),
      shift(old, "2026-06-20", "09:00", "12:00", 1, 1),
      shift(fete, "2026-06-21", "09:00", "12:00", 1, 1, { status: "cancelled" }),
      shift(fete, "2026-05-31", "09:00", "12:00", 1, 1),
    ], opts)
    expect(entries.map((e) => e.summary)).toEqual(["Repair café (brouillon) · 0/1 place"])
  })

  it("lists at most a fixed number of shifts and says how many more there are", () => {
    const many = Array.from({ length: TEAM_CALENDAR_MAX_LINES + 3 }, () => shift(fete, "2026-06-12", "10:00", "11:00", 0, 1))
    const [entry] = teamCalendarEntries([fete], many, opts)
    expect(entry.description.split("\n").at(-1)).toBe("… et 3 autres créneaux")
  })

  it("writes a transparent, named feed with no volunteer data and the admin link", () => {
    const entries = teamCalendarEntries([fete], [shift(fete, "2026-06-12", "18:00", "20:00", 3, 5)], opts)
    const ics = buildTeamCalendar(entries, { calendarName: "Fêtes de Montvert", refreshHours: 6, now: new Date("2026-06-01T08:00:00Z"), eventUrl: (id) => `https://montvert.benevol.app/admin/events/${id}` })
    expect(ics).toContain("X-WR-CALNAME:Fêtes de Montvert")
    expect(ics).toContain("TRANSP:TRANSPARENT")
    expect(ics).toContain("SUMMARY:Fête du village · 3/5 places")
    expect(ics).toContain("LOCATION:Place de l'Église")
    expect(ics).toContain("URL:https://montvert.benevol.app/admin/events/ev1")
    expect(ics).toMatch(/SEQUENCE:\d+/)
    expect(ics.endsWith("END:VCALENDAR\r\n")).toBe(true)
  })
})

describe("organisers' calendar address (#1938)", () => {
  const key = calendarFeedKey("a".repeat(40))
  const otherKey = calendarFeedKey("b".repeat(40))
  const ADMIN = "cmadmin123456789abc"
  const token = teamCalendarFeedToken(ADMIN, "org1", "nonce-1", key)

  it("round-trips for the account, its organisation and its current value", () => {
    const parsed = parseTeamCalendarFeedToken(`${token}.ics`, key)
    expect(parsed?.adminUserId).toBe(ADMIN)
    expect(teamCalendarFeedLinkValid(parsed!, "org1", "nonce-1", key)).toBe(true)
  })

  it("is revoked by a new value, a cleared value, another organisation or another key", () => {
    const parsed = parseTeamCalendarFeedToken(token, key)!
    expect(teamCalendarFeedLinkValid(parsed, "org1", "nonce-2", key)).toBe(false)
    expect(teamCalendarFeedLinkValid(parsed, "org1", null, key)).toBe(false)
    expect(teamCalendarFeedLinkValid(parsed, "org2", "nonce-1", key)).toBe(false)
    expect(teamCalendarFeedLinkValid(parsed, null, "nonce-1", key)).toBe(false)
    expect(parseTeamCalendarFeedToken(token, otherKey)).toBeNull()
  })

  it("never accepts a volunteer's organisation token, nor the other way round", () => {
    const volunteer = orgCalendarFeedToken(ADMIN, "h".repeat(64), key)
    expect(parseTeamCalendarFeedToken(volunteer, key)).toBeNull()
    expect(parseOrgCalendarFeedToken(token, key)).toBeNull()
  })

  it("gives an https and a webcal address, and the token never reaches an error report", () => {
    const urls = teamCalendarFeedUrls("https://montvert.benevol.app/", token)
    expect(urls.https).toBe(`https://montvert.benevol.app/api/public/mes-inscriptions/equipe/${token}/calendar.ics`)
    expect(urls.webcal.startsWith("webcal://montvert.benevol.app/")).toBe(true)
    expect(scrubUrl(urls.https)).not.toContain(token)
  })
})
