// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { frenchTimes } from "../spoken-time-answer"
import { describe, expect, it } from "vitest"
import { cleanTeamNote, groupTeamNotes, newestNotes, noteMessage, noteMessageHref, TEAM_NOTE_MAX, teamNoteProblem, teamNoteRoles, teamNoteWhen, type TeamNoteShift } from "@/lib/team-notes"
import { textsOf } from "@/i18n/testing"

/** Notes between teams (#1928): who reads and writes on which poste, and what a note may be. */

const TZ = "Europe/Zurich"
const shift = (id: string, roleName: string, date: string, startTime = "14:00", endTime = "17:00"): TeamNoteShift => ({ id, roleName, date: `${date}T00:00:00.000Z`, startTime, endTime })
// Wednesday 13 January 2027, 15:00 in Zurich.
const NOW = new Date("2027-01-13T14:00:00Z")

describe("teamNoteRoles", () => {
  it("reads before the shift, writes once it has started", () => {
    expect(teamNoteRoles([shift("a", "Accueil", "2027-01-20")], NOW, TZ)).toEqual([{ roleName: "Accueil", writeShiftId: null }])
    expect(teamNoteRoles([shift("a", "Accueil", "2027-01-13")], NOW, TZ)).toEqual([{ roleName: "Accueil", writeShiftId: "a" }])
    expect(teamNoteRoles([shift("a", "Accueil", "2027-01-13", "15:00", "17:00")], NOW, TZ)[0].writeShiftId).toBe("a")
    expect(teamNoteRoles([shift("a", "Accueil", "2027-01-13", "15:01", "17:00")], NOW, TZ)[0].writeShiftId).toBeNull()
  })

  it("closes 7 days after the end, night shifts counted from their real end", () => {
    const at = (iso: string) => teamNoteRoles([shift("n", "Veille", "2027-01-05", "20:00", "08:00")], new Date(iso), TZ)
    expect(at("2027-01-13T06:59:00Z")).toHaveLength(1)
    expect(at("2027-01-13T07:00:00Z")).toHaveLength(0)
  })

  it("gives one entry per poste, writes from the latest started shift, writable postes first", () => {
    expect(teamNoteRoles([
      shift("later", "Bar", "2027-01-14"),
      shift("old", "Accueil", "2027-01-08"),
      shift("last", "Accueil", "2027-01-12"),
      shift("next", "Accueil", "2027-01-19"),
      shift("gone", "Montage", "2026-12-01"),
    ], NOW, TZ)).toEqual([{ roleName: "Accueil", writeShiftId: "last" }, { roleName: "Bar", writeShiftId: null }])
  })
})

describe("the text of a note", () => {
  it("is trimmed, with its line breaks kept and blank runs shortened", () => {
    expect(cleanTeamNote("  Plus de lait.\r\n\r\n\r\n\r\nCommande jeudi. ")).toBe("Plus de lait.\n\nCommande jeudi.")
  })
  it("refuses an empty or too long text, on the cleaned text", () => {
    expect(teamNoteProblem(" \n ")).toBe("empty")
    expect(teamNoteProblem(`${"a".repeat(TEAM_NOTE_MAX)}  `)).toBeNull()
    expect(teamNoteProblem("a".repeat(TEAM_NOTE_MAX + 1))).toBe("too_long")
  })
})

it("groups the organisers' notes by poste and dates them in the organisation's zone", () => {
  const n = (id: string, roleName: string) => ({ id, roleName, text: "x", author: "Léa", createdAt: "2027-01-05T13:05:00Z", byOrganisation: false })
  expect(groupTeamNotes([n("1", "Bar"), n("2", "Accueil"), n("3", "Bar")]).map((g) => [g.roleName, g.notes.map((x) => x.id)])).toEqual([["Bar", ["1", "3"]], ["Accueil", ["2"]]])
  expect(teamNoteWhen(frenchTimes, "2027-01-05T13:05:00Z", TZ)).toBe("mardi 5 janvier à 14h05")
})

it("says how the note is signed, or that the first name is not shown", () => {
  const t = textsOf("teamNotes")
  const left = { days: "90", length: "12", max: "500" }
  expect(t("hint.signed", { name: "Léa", ...left })).toBe("Ton mot sera signé « Léa », puis effacé après 90 jours. 12/500 caractères.")
  expect(t("hint.unsigned", { word: "benevole", ...left })).toMatch(/^Ton prénom ne sera pas montré aux autres bénévoles ; les organisateurs verront ton nom\./)
})

it("mixes the teams' and the organisation's notes, newest first, up to the limit", () => {
  const n = (id: string, day: string) => ({ id, createdAt: `2027-01-${day}T10:00:00.000Z` })
  expect(newestNotes([n("a", "05"), n("b", "03")], [n("c", "04"), n("d", "05")], 3).map((x) => x.id)).toEqual(["d", "a", "c"])
})

describe("« Envoyer par email » on a note of the organisation", () => {
  const note = { roleName: "Bar", text: "Chambre froide réparée." }
  it("starts from the text and its poste, with the note's id alone in the address", () => {
    expect(noteMessage(textsOf("writeMessage"), note, ["Bar", "Accueil"], 120)).toEqual({ gone: false, roleName: "Bar", subject: "Info pour le poste « Bar »", message: note.text, posteGone: false })
    expect(noteMessageHref("evt", "n 1")).toBe("/admin/events/evt/message?mot=n%201#message-write")
  })
  it("says when the poste or the note is gone, and never makes a subject too long", () => {
    expect(noteMessage(textsOf("writeMessage"), note, ["Accueil"], 120)).toMatchObject({ posteGone: true })
    expect(noteMessage(textsOf("writeMessage"), null, ["Bar"], 120)).toEqual({ gone: true })
    expect(noteMessage(textsOf("writeMessage"), { ...note, roleName: "x".repeat(120) }, [], 120)).toMatchObject({ subject: "Info pour l'équipe" })
  })
})
