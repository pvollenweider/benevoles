import { describe, it, expect } from "vitest"
import { answerSummary } from "../question-answer-summary"
import { emergencyNote } from "../shift-info"
import { weekCountsHidden, weekCountsToggleHref, weekDaysTogether, weekDaysToggleHref, weekJoinedOffered, weekPaperA3, weekPaperToggleHref } from "../print-sheets"
import { ATTENDANCE_SPARE_LINES, emailWithBreaks, ganttOf, isSheetView, mergeTouchingShifts, phoneDays, renderSheet, roleTimelineAddsInfo, SHEET_VIEWS, staffingLine, volunteersOf, type SheetData, type SheetShift } from "../print-sheets"

const alice = { firstName: "Alice", lastName: "Martin", email: "alice@x.ch", phone: "079 1", comment: null, checkedIn: true }
const bob = { firstName: "Bob <B>", lastName: "Durand", email: null, phone: null, comment: "vient tard", checkedIn: false }
/** The individual sheet's time range: a visual dash, read « à » by screen readers. */
const range = (start: string, end: string) => `${start}<span aria-hidden="true">–</span><span class="sr-only"> à </span>${end}`
const shift = (over: Partial<SheetShift> & { id: string }): SheetShift => ({
  roleName: "Bar", label: "Bar", date: "2026-07-04", startTime: "10:00", endTime: "12:00", capacity: 3, registrations: [], ...over,
})
const data: SheetData = {
  kind: "benevolat",
  eventTitle: "Fête d'été",
  organizationName: "Org",
  printedAt: "04.07.2026 08:00",
  shifts: [
    shift({ id: "s1", registrations: [alice, bob], locationDetails: "Entrée B", contactName: "Léa", instructions: "Gilet fourni" }),
    shift({ id: "s2", roleName: "Accueil", startTime: "09:00", endTime: "11:00", capacity: 1, registrations: [alice] }),
    shift({ id: "s3", date: "2026-07-05", label: "Bar soir", startTime: "18:00", endTime: "20:00", capacity: 2 }),
  ],
  leaders: [{ roleName: "Bar", name: "Léa", email: "lea@x.ch" }],
}

describe("print sheets", () => {
  it("says the sector a sheet is limited to (#1170), under the title; nothing otherwise", () => {
    const html = renderSheet("day", { ...data, sectorCaption: "Secteur : Autres postes" })
    expect(html).toContain("<title>Planning par jour – Fête d&#39;été – Secteur : Autres postes</title>".replace("&#39;", "'"))
    expect(html).toContain(`<p class="kind"><strong>Secteur : Autres postes</strong></p>`)
    expect(renderSheet("day", data)).not.toContain("Secteur :")
    // An empty filtered sheet reads as filtered, not broken.
    expect(renderSheet("day", { ...data, shifts: [], sectorCaption: "Secteur : Parking" })).toContain("Aucun créneau dans ce choix (Secteur : Parking).")
  })

  it("knows its seven views, volunteers' first", () => {
    expect(SHEET_VIEWS.map((v) => v.id)).toEqual(["day", "role", "week", "individual", "attendance", "phones", "answers"])
    expect(isSheetView("day")).toBe(true)
    expect(isSheetView("badge")).toBe(false)
  })

  it("groups volunteers across shifts, alphabetically, keeping a phone found on any registration", () => {
    const rows = volunteersOf(data.shifts)
    expect(rows.map((r) => `${r.volunteer.lastName}:${r.shifts.length}`)).toEqual(["Durand:1", "Martin:2"])
    expect(rows[1].shifts.map((s) => s.id)).toEqual(["s2", "s1"])
  })

  it("sums staffing for a section head", () => {
    expect(staffingLine(data.shifts.slice(0, 2))).toBe("2 créneaux · <span aria-hidden=\"true\">3/4 inscrits</span><span class=\"sr-only\">3 inscrits sur 4 places</span> · <strong>1 place à pourvoir</strong>")
    expect(staffingLine([shift({ id: "x", capacity: 1, registrations: [alice] })])).toBe("1 créneau · <span aria-hidden=\"true\">1/1 inscrits</span><span class=\"sr-only\">1 inscrit sur 1 place</span> · complet")
  })

  it("builds the export's Gantt for one day, first names in the bars, without its own day title", () => {
    const html = ganttOf(data.shifts.slice(0, 2), "benevolat")
    expect(html).toContain('class="gantt-table"')
    expect(html).toContain("shift-cell")
    expect(html).toContain("Alice")
    expect(html).not.toContain("day-sub-title")
    expect(ganttOf([], "benevolat")).toBe("")
  })

  it("day: per day a Gantt then a detail table, names and free spots, escaped", () => {
    const html = renderSheet("day", data)
    expect(html).toContain("<title>Planning par jour – Fête d'été")
    expect(html).toContain("<h2>Samedi 4 juillet 2026</h2>")
    expect(html).toContain("<h2>Dimanche 5 juillet 2026</h2>")
    expect((html.match(/class="gantt-table"/g) ?? []).length).toBe(2)
    expect(html).toContain("Bob &lt;B&gt; Durand")
    expect(html).toContain("1 place libre")
    expect(html).toContain("2 places libres")
    expect(html).toContain("3/4 inscrits")
    expect(html).toContain("size: A4 landscape")
  })

  it("role: one page per role, its leader and its detail tables; no timeline for a single lane", () => {
    const html = renderSheet("role", data)
    expect(html).toContain("<h2>Bar</h2>")
    expect(html).toContain("Responsable : <strong>Léa</strong> (lea@x.ch)")
    expect(html).toContain("<h2>Accueil</h2>")
    expect(html).toContain("Pas de responsable de secteur désigné.")
    expect((html.match(/class="block page/g) ?? []).length).toBe(2)
    // A single shift per role and per day: the timeline would only repeat the detail table (#1444).
    expect(html).not.toContain('class="gantt-table"')
    expect((html.match(/<table class="detail">/g) ?? []).length).toBe(3) // Bar: two days, Accueil: one
  })

  it("phones: organizers-only notice, one column per event day and a volunteer row header", () => {
    const html = renderSheet("phones", data)
    expect(html).toContain("Document pour les organisateurs")
    expect(html).toContain('<table class="phones-table">')
    expect(html).toContain('<caption class="sr-only">Bénévoles, coordonnées et créneaux par jour</caption>')
    expect(html).toContain('<th scope="col">Bénévole</th>')
    expect(html).toContain('<th scope="col"><span aria-hidden="true">sam. 4 juil.</span><span class="sr-only">samedi 4 juillet</span></th>')
    expect(html).toContain('<th scope="col"><span aria-hidden="true">dim. 5 juil.</span><span class="sr-only">dimanche 5 juillet</span></th>')
    expect(html).toContain('<th scope="row" class="vol-cell">')
    expect(html).toContain('<span class="vol-name">Martin Alice</span>')
    expect(html).toContain('<span class="vol-phone mono">079 1</span>')
    expect(html).toContain("2 bénévoles.")
    expect(html).toContain("size: A4 landscape")
    expect(html).not.toContain('class="gantt-table"')
    // « Bénévole » plus only the days that have shifts, never an empty day column.
    expect((html.match(/<th scope="col">/g) ?? []).length).toBe(3)
    // Bob has no shift on 5 July: that day cell says so, for sighted and screen-reader users.
    const bobRow = html.split('<span class="vol-name">Durand Bob &lt;B&gt;</span>')[1].split("</tr>")[0]
    expect(bobRow).toContain('<td class="day-cell"><span aria-hidden="true">—</span><span class="sr-only">aucun créneau</span></td>')
  })

  it("attendance: a checkbox per person, already-present people ticked, spare blank lines", () => {
    const html = renderSheet("attendance", data)
    expect(html).toContain("☑")
    const s1 = html.split("<caption>Bar · 10:00–12:00 · 2/3</caption>")[1].split("</table>")[0]
    expect((s1.match(/<tr class="blank">/g) ?? []).length).toBe(1 + ATTENDANCE_SPARE_LINES)
    expect(s1).toContain("vient tard")
  })

  it("individual: one page per volunteer, contacts once, then a table per day", () => {
    const html = renderSheet("individual", data)
    expect(html).toContain("<h2>Alice Martin</h2>")
    expect(html).toContain("2 créneaux")
    expect(html).toContain("<h3>Contacts</h3>")
    expect(html).toContain("Lieu : Entrée B")
    expect(html).toContain("Contact pour ce créneau : Léa")
    expect(html).toContain("À savoir : Gilet fourni")
    expect(html).toContain("<h2>Bob &lt;B&gt; Durand</h2>")
    // The timeline and the per-shift cards are gone (#1444): one table per day carries the rows.
    expect(html).not.toContain('class="gantt-table"')
    expect(html).not.toContain('class="card"')
    expect((html.match(/class="detail individual-table"/g) ?? []).length).toBe(2) // one day each
    expect(html).toContain("<caption>Samedi 4 juillet 2026</caption>")
    expect(html).toContain('>Horaire</th><th scope="col">Poste</th><th scope="col">Avec</th>')
  })

  // Day-of contact (#560): on the individual sheet once per volunteer, with the emergency note once.
  it("individual: the day-of contact once, with the emergency note once", () => {
    const day = { dayContactName: "Coordination", dayContactPhone: "079 111 11 11" }
    const html = renderSheet("individual", {
      ...data,
      shifts: [
        shift({ id: "a", registrations: [alice], contactName: "Léa" }),
        shift({ id: "b", startTime: "14:00", endTime: "16:00", registrations: [alice], ...day }),
        shift({ id: "c", startTime: "17:00", endTime: "18:00", registrations: [alice], ...day }),
        shift({ id: "d", registrations: [bob], contactName: "Léa" }),
      ],
    })
    // Pages in alphabetical order of last names: Durand (Bob), then Martin (Alice).
    const [, bobPage, alicePage] = html.split("<h2>")
    expect(alicePage).toContain("Alice Martin")
    expect(alicePage).toContain("Contact pour ce créneau : Léa")
    expect(alicePage.split("Contact le jour J : Coordination, 079 111 11 11").length - 1).toBe(1)
    expect(alicePage.split(emergencyNote()).length - 1).toBe(1)
    // The shift's own contact, which differs from the day-of contact of the other shifts, stays
    // next to its own row instead of being dropped.
    const ownContactRow = alicePage.split("<tr>").find((row) => row.includes("Contact pour ce créneau : Léa"))!
    expect(ownContactRow).toContain(range("10:00", "12:00"))
    expect(bobPage).not.toContain("urgence")
  })

  it("individual: names each role's sector leaders once, without their email (#560)", () => {
    const html = renderSheet("individual", { ...data, shifts: [
      shift({ id: "a", registrations: [alice], sectorLeaderNames: ["Léa"] }),
      shift({ id: "b", startTime: "14:00", endTime: "16:00", registrations: [alice], sectorLeaderNames: ["Léa"] }),
    ] })
    expect(html.split("Responsable du poste : Léa").length - 1).toBe(1)
    expect(html).not.toContain("lea@x.ch")
  })

  it("says so when the event has no shift", () => {
    expect(renderSheet("day", { ...data, shifts: [] })).toContain("Aucun créneau.")
  })

  it("answers (#686): one captioned table per question, counts only, waitlist column when needed", () => {
    const answers = answerSummary(
      [
        { id: "q1", label: "Taille <t-shirt>", type: "single", options: ["S", "M"], answers: [{ volunteerId: "a", values: ["M"] }, { volunteerId: "w", values: ["S"] }] },
        { id: "q2", label: "Transport", type: "multiple", options: ["Vélo", "Train"], answers: [{ volunteerId: "a", values: ["Vélo", "Train"] }] },
      ],
      [{ volunteerId: "a", status: "active" }, { volunteerId: "b", status: "active" }, { volunteerId: "w", status: "waiting" }],
    )
    const html = renderSheet("answers", { ...data, shifts: [], answers })
    expect(html).not.toContain("Aucun créneau.")
    expect(html).toContain("<strong>2 bénévoles confirmés</strong>, et 1 en attente")
    expect(html).toContain("<caption>Taille &lt;t-shirt&gt;</caption>")
    expect(html).toContain('<th scope="col" class="num">En attente</th>')
    expect(html).toMatch(/<th scope="row">M<\/th>\s*<td class="num mono">1<\/td><td class="num mono">0<\/td>/)
    expect(html).toContain("Plusieurs choix possibles : le total peut dépasser le nombre de bénévoles.")
    expect(html).not.toContain("Alice")
    const noWaitlist = renderSheet("answers", { ...data, answers: { ...answers, waitingCount: 0 } })
    expect(noWaitlist).not.toContain("En attente")
  })

  it("answers (#1015): a number question shows its total, in bold, with its note", () => {
    const answers = answerSummary(
      [{ id: "q3", label: "Combien de personnes ?", type: "number", options: [], answers: [{ volunteerId: "a", values: ["3"] }, { volunteerId: "b", values: ["2"] }] }],
      [{ volunteerId: "a", status: "active" }, { volunteerId: "b", status: "active" }],
    )
    const html = renderSheet("answers", { ...data, shifts: [], answers })
    expect(html).toContain('<caption>Combien de personnes ?<span class="caption-note">Somme des nombres indiqués par les bénévoles confirmés.</span></caption>')
    expect(html).toMatch(/<th scope="row" class="total">Total<\/th>\s*<td class="num mono">5<\/td>/)
    expect(html).toMatch(/<th scope="row">Nombre de réponses<\/th>\s*<td class="num mono">2<\/td>/)
  })

  it("answers: says so when there is no question or no confirmed volunteer", () => {
    expect(renderSheet("answers", { ...data, answers: { confirmedCount: 0, waitingCount: 0, questions: [] } })).toContain("Aucune question posée aux bénévoles")
    const q = { id: "q", label: "Q", type: "text", rows: [] }
    expect(renderSheet("answers", { ...data, answers: { confirmedCount: 0, waitingCount: 2, questions: [q] } })).toContain("Aucun bénévole confirmé pour l'instant. 2 en attente")
  })
})

/** One volunteer's page from the whole individual sheet, without the pages of the others. */
function pageOf(html: string, name: string): string {
  return html.split(`<h2>${name}</h2>`)[1].split("<h2>")[0]
}

describe("places outside volunteering (#1929)", () => {
  const marked: SheetData = { ...data, shifts: data.shifts.map((s) => ({ ...s, registrations: s.registrations.map((r) => ({ ...r, outsideVolunteering: true })) })) }
  it("are named on the attendance sheet only, never on a sheet given out or posted", () => {
    expect(renderSheet("attendance", marked)).toContain("(hors bénévolat)")
    expect(renderSheet("attendance", data)).not.toContain("hors bénévolat")
    for (const view of ["day", "role", "week", "individual", "phones"] as const) expect(renderSheet(view, marked), view).toBe(renderSheet(view, data))
  })
})

describe("role sheet timeline (#1444)", () => {
  const roleSheet = (shifts: Partial<SheetShift>[], over: Partial<SheetData> = {}) =>
    renderSheet("role", {
      ...data,
      ...over,
      shifts: shifts.map((s, i) => shift({ id: `r${i}`, roleName: "Bar", label: "Bar", ...s })),
    })

  it("decides from an overlap or a second label, never from a single lane", () => {
    expect(roleTimelineAddsInfo([])).toBe(false)
    expect(roleTimelineAddsInfo([{ startTime: "09:00", endTime: "11:00", roleName: "Bar", label: "Bar" }])).toBe(false)
    expect(roleTimelineAddsInfo([
      { startTime: "09:00", endTime: "11:00", roleName: "Bar", label: "Bar" },
      { startTime: "11:00", endTime: "14:00", roleName: "Bar", label: "Bar" },
    ])).toBe(false)
    expect(roleTimelineAddsInfo([
      { startTime: "09:00", endTime: "12:00", roleName: "Bar", label: "Bar" },
      { startTime: "10:00", endTime: "11:00", roleName: "Bar", label: "Bar" },
    ])).toBe(true)
    expect(roleTimelineAddsInfo([
      { startTime: "09:00", endTime: "11:00", roleName: "Bar", label: "Bar · service" },
      { startTime: "11:00", endTime: "13:00", roleName: "Bar", label: "Bar · caisse" },
    ])).toBe(true)
  })

  it("single lane: no timeline, only the detail table", () => {
    const html = roleSheet([
      { startTime: "09:00", endTime: "11:00", registrations: [alice] },
      { startTime: "11:00", endTime: "14:00", registrations: [bob] },
    ])
    expect(html).not.toContain('class="gantt-table"')
    expect(html).toContain('<table class="detail">')
    expect(html).toContain("09:00–11:00")
    expect(html).toContain("11:00–14:00")
  })

  it("overlapping shifts: the timeline stays", () => {
    const html = roleSheet([
      { startTime: "09:00", endTime: "12:00", registrations: [alice] },
      { startTime: "10:00", endTime: "11:00", registrations: [bob] },
    ])
    expect(html).toContain('class="gantt-table"')
  })

  it("two labels: the timeline stays", () => {
    const html = roleSheet([
      { label: "Bar · service", startTime: "09:00", endTime: "11:00", registrations: [alice] },
      { label: "Bar · caisse", startTime: "11:00", endTime: "13:00", registrations: [bob] },
    ])
    expect(html).toContain('class="gantt-table"')
  })

  it("dense day: the day sheet's overview and 6-hour bands, never one 48-column timeline", () => {
    const hhmm = (mins: number) => `${String(Math.floor(mins / 60)).padStart(2, "0")}:${String(mins % 60).padStart(2, "0")}`
    // 48 half-hour shifts over 12 hours, in two labelled lanes: the old single timeline had 48
    // fifteen-minute columns, far too narrow for names.
    const dense = Array.from({ length: 24 }, (_, i) => [
      { startTime: hhmm(6 * 60 + i * 30), endTime: hhmm(6 * 60 + (i + 1) * 30), label: "Bar · service", capacity: 3 },
      { startTime: hhmm(6 * 60 + i * 30), endTime: hhmm(6 * 60 + (i + 1) * 30), label: "Bar · caisse", capacity: 3 },
    ]).flat()
    const html = roleSheet(dense)
    expect(html).toContain('class="overview-table"')
    expect((html.match(/<div class="band-table">/g) ?? []).length).toBe(2)
    expect(html).toContain('class="legend"')
    // The whole timeline would have been one table with 48 slots; the bands split it.
    expect(html).not.toContain('col span="48"')
    expect(html).toContain('<table class="detail">')
  })

  it("drops « Créneau » when every label repeats the role, keeps it when a label differs", () => {
    const repeated = roleSheet([
      { label: "Bar", startTime: "09:00", endTime: "11:00" },
      { label: "", startTime: "11:00", endTime: "13:00" },
    ])
    expect(repeated).not.toContain('class="w-role">Créneau</th>')
    const own = roleSheet([{ label: "Bar · soir", startTime: "09:00", endTime: "11:00" }])
    expect(own).toContain('class="w-role">Créneau</th>')
    expect(own).toContain("<td>Bar · soir</td>")
  })
})

describe("individual sheet without timeline or cards (#1444)", () => {
  const carol = { id: "carol", firstName: "Carol", lastName: "Zimmer", email: "carol@x.ch", phone: null }

  it("shows no timeline and no card", () => {
    const html = renderSheet("individual", data)
    expect(html).not.toContain('class="gantt-table"')
    expect(html).not.toContain('class="card"')
    expect(html).toContain('<table class="detail individual-table">')
    // A row is never split across two printed pages.
    expect(html).toMatch(/\.individual-table tr \{[^}]*page-break-inside: avoid;[^}]*break-inside: avoid/)
  })

  it("shows the day-of contact and the emergency note once across five shifts", () => {
    const day = { dayContactName: "Coordination", dayContactPhone: "079 111 11 11" }
    const shifts = [8, 10, 12, 14, 16].map((hour, i) => shift({
      id: `five-${i}`, startTime: `${String(hour).padStart(2, "0")}:00`, endTime: `${String(hour + 2).padStart(2, "0")}:00`,
      registrations: [alice], ...day,
    }))
    const html = renderSheet("individual", { ...data, shifts })
    const page = pageOf(html, "Alice Martin")
    expect(page.split("Contact le jour J : Coordination, 079 111 11 11").length - 1).toBe(1)
    expect(page.split(emergencyNote()).length - 1).toBe(1)
  })

  it("names each role's leader once", () => {
    const html = renderSheet("individual", { ...data, shifts: [
      shift({ id: "a", roleName: "Bar", label: "Bar", registrations: [alice], sectorLeaderNames: ["Léa"] }),
      shift({ id: "b", roleName: "Accueil", label: "Accueil", startTime: "14:00", endTime: "16:00", registrations: [alice], sectorLeaderNames: ["Marc"] }),
    ] })
    const page = pageOf(html, "Alice Martin")
    expect(page.split("Responsable du poste : Léa").length - 1).toBe(1)
    expect(page.split("Responsable du poste : Marc").length - 1).toBe(1)
  })

  it("merges touching shifts into one row and lists the co-volunteers of both, excluding the volunteer", () => {
    const html = renderSheet("individual", { ...data, shifts: [
      shift({ id: "a", startTime: "14:00", endTime: "16:00", registrations: [alice, bob] }),
      shift({ id: "b", startTime: "16:00", endTime: "18:00", registrations: [alice, carol] }),
    ] })
    const page = pageOf(html, "Alice Martin")
    expect(page.split(range("14:00", "18:00")).length - 1).toBe(1)
    expect((page.match(/<td class="with-cell">/g) ?? []).length).toBe(1)
    const withCell = page.split('<td class="with-cell">')[1].split("</td>")[0]
    expect(withCell).toContain("Bob &lt;B&gt; Durand")
    expect(withCell).toContain("Carol Zimmer")
    expect(withCell).not.toContain("Alice")
  })

  it("marks a shift ending after midnight like the phone list", () => {
    const html = renderSheet("individual", { ...data, shifts: [
      shift({ id: "night", startTime: "22:00", endTime: "02:00", registrations: [alice] }),
    ] })
    const page = pageOf(html, "Alice Martin")
    expect(page).toContain(range("22:00", "02:00"))
    expect(page).toContain('<span class="next-day" aria-hidden="true">(fin le lendemain)</span>')
    expect(page).toContain('<span class="sr-only"> le lendemain</span>')
  })

  it("keeps a shift-specific line next to its own shift when it differs within a role", () => {
    const html = renderSheet("individual", { ...data, shifts: [
      shift({ id: "a", startTime: "10:00", endTime: "12:00", registrations: [alice], locationDetails: "Entrée B" }),
      shift({ id: "b", startTime: "14:00", endTime: "16:00", registrations: [alice], locationDetails: "Entrée C" }),
    ] })
    const rows = pageOf(html, "Alice Martin").split("<tr>")
    expect(rows.find((row) => row.includes(range("10:00", "12:00")))).toContain("Lieu : Entrée B")
    expect(rows.find((row) => row.includes(range("14:00", "16:00")))).toContain("Lieu : Entrée C")
  })

  it("normalises whitespace in the displayed names, including the « Avec » column", () => {
    const michel = { id: "m", firstName: "Michel  ", lastName: " ANDRÉ ", email: "michel@x.ch", phone: null }
    const html = renderSheet("individual", { ...data, shifts: [
      shift({ id: "a", registrations: [alice, michel] }),
    ] })
    expect(html).toContain("<h2>Michel ANDRÉ</h2>")
    expect(pageOf(html, "Alice Martin")).toContain("Michel ANDRÉ")
    expect(html).not.toContain("Michel  ")
  })

  it("normalises whitespace in the timeline's short names", () => {
    const firstLea = { id: "l1", firstName: "Léa  ", lastName: " Martin", email: "l1@x.ch", phone: null }
    const secondLea = { id: "l2", firstName: "Léa", lastName: "Roy", email: "l2@x.ch", phone: null }
    const html = renderSheet("role", { ...data, shifts: [
      shift({ id: "a", roleName: "Bar", label: "Bar · service", startTime: "10:00", endTime: "12:00", registrations: [firstLea] }),
      shift({ id: "b", roleName: "Bar", label: "Bar · caisse", startTime: "11:00", endTime: "13:00", registrations: [secondLea] }),
    ] })
    expect(html).toContain("Léa M.")
    expect(html).toContain("Léa R.")
    expect(html).not.toContain("Léa  ")
  })
})

describe("phone list (#1431)", () => {
  it("keeps only the days that have shifts, chronological, with the short day header", () => {
    expect(phoneDays([
      shift({ id: "a", date: "2026-07-06" }),
      shift({ id: "b", date: "2026-07-04" }),
      shift({ id: "c", date: "2026-07-06" }),
    ])).toEqual([
      { date: "2026-07-04", label: "sam. 4 juil.", full: "samedi 4 juillet" },
      { date: "2026-07-06", label: "lun. 6 juil.", full: "lundi 6 juillet" },
    ])
  })

  it("merges touching shifts of the same role and day into one line", () => {
    expect(mergeTouchingShifts([
      shift({ id: "a", startTime: "10:00", endTime: "12:00" }),
      shift({ id: "b", startTime: "12:00", endTime: "14:00" }),
    ])).toEqual([
      { date: "2026-07-04", startTime: "10:00", endTime: "14:00", roleName: "Bar", label: "Bar" },
    ])
  })

  it("does not merge across roles, a gap, a different label, or days", () => {
    const merged = mergeTouchingShifts([
      shift({ id: "role", roleName: "Bar", label: "Bar", startTime: "10:00", endTime: "12:00" }),
      shift({ id: "other", roleName: "Accueil", label: "Accueil", startTime: "12:00", endTime: "14:00" }),
      shift({ id: "gap", roleName: "Accueil", label: "Accueil", startTime: "15:00", endTime: "17:00" }),
      shift({ id: "label", roleName: "Accueil", label: "Accueil · soir", startTime: "17:00", endTime: "19:00" }),
      shift({ id: "day", roleName: "Accueil", label: "Accueil · soir", date: "2026-07-05", startTime: "19:00", endTime: "21:00" }),
    ])
    expect(merged.map((m) => `${m.date} ${m.roleName} ${m.startTime}-${m.endTime}`)).toEqual([
      "2026-07-04 Bar 10:00-12:00",
      "2026-07-04 Accueil 12:00-14:00",
      "2026-07-04 Accueil 15:00-17:00",
      "2026-07-04 Accueil 17:00-19:00",
      "2026-07-05 Accueil 19:00-21:00",
    ])
  })

  it("keeps chronological order from unsorted input", () => {
    const merged = mergeTouchingShifts([
      shift({ id: "c", roleName: "Cuisine", label: "Cuisine", startTime: "14:00", endTime: "16:00" }),
      shift({ id: "a", roleName: "Accueil", label: "Accueil", startTime: "10:00", endTime: "12:00" }),
      shift({ id: "b", roleName: "Bar", label: "Bar", startTime: "12:00", endTime: "14:00" }),
    ])
    expect(merged.map((m) => m.startTime)).toEqual(["10:00", "12:00", "14:00"])
  })

  it("keeps a shift crossing midnight on its own day", () => {
    expect(mergeTouchingShifts([
      shift({ id: "night", date: "2026-07-04", startTime: "22:00", endTime: "02:00" }),
      shift({ id: "early", date: "2026-07-05", startTime: "02:00", endTime: "04:00" }),
    ])).toEqual([
      { date: "2026-07-04", startTime: "22:00", endTime: "02:00", roleName: "Bar", label: "Bar" },
      { date: "2026-07-05", startTime: "02:00", endTime: "04:00", roleName: "Bar", label: "Bar" },
    ])
  })

  it("renders a merged shift once, as a time column and a role column in a real list", () => {
    const role = "Restauration légère - gardien entrée Gymnase"
    const html = renderSheet("phones", { ...data, shifts: [
      shift({ id: "a", roleName: role, label: role, startTime: "10:00", endTime: "12:00", registrations: [alice] }),
      shift({ id: "b", roleName: role, label: role, startTime: "12:00", endTime: "14:00", registrations: [alice] }),
    ] })
    expect(html).toContain('<ul class="shifts" role="list"><li><span class="shift-time mono">10:00<span aria-hidden="true">–</span><span class="sr-only"> à </span>14:00<span class="sr-only"> : </span></span><span class="shift-role">Restauration légère - gardien entrée Gymnase</span></li></ul>')
    expect((html.match(/Restauration légère - gardien entrée Gymnase/g) ?? []).length).toBe(1)
    // CSS subgrid: the role wraps inside its own column, never back under the time.
    expect(html).toMatch(/\.phones-table \.shifts \{[^}]*display: grid;[^}]*grid-template-columns: max-content minmax\(0, 1fr\)/)
    expect(html).toMatch(/\.phones-table \.shifts li \{[^}]*grid-template-columns: subgrid/)
    expect(html).toMatch(/\.phones-table \.shift-time \{[^}]*white-space: nowrap/)
    expect(html).toMatch(/\.phones-table \.shift-role \{[^}]*overflow-wrap: anywhere/)
  })

  it("marks a shift running past midnight next to its role, so the time column keeps its width", () => {
    const html = renderSheet("phones", { ...data, shifts: [
      shift({ id: "night", startTime: "22:00", endTime: "02:00", registrations: [alice] }),
    ] })
    expect(html).toContain('22:00<span aria-hidden="true">–</span><span class="sr-only"> à </span>02:00<span class="sr-only"> le lendemain</span><span class="sr-only"> : </span></span>')
    expect(html).toContain('<span class="next-day" aria-hidden="true">(fin le lendemain)</span>')
  })

  it("puts the phone on its own line and breaks an email before @ or a dot, never mid-word", () => {
    expect(emailWithBreaks("alice.martin@example.test")).toBe("alice<wbr>.martin<wbr>@example<wbr>.test")
    expect(emailWithBreaks("a&b@x.ch")).toBe("a&amp;b<wbr>@x<wbr>.ch")
    expect(emailWithBreaks(null)).toBe("")

    const html = renderSheet("phones", { ...data, shifts: [
      shift({ id: "a", registrations: [{ ...alice, email: "restauration.gymnase.entree@association-exemple.test" }] }),
    ] })
    expect(html).toContain('<span class="vol-email">restauration<wbr>.gymnase<wbr>.entree<wbr>@association-exemple<wbr>.test</span>')
    expect(html).not.toContain("word-break: break-all")
    expect(html).toMatch(/\.phones-table \.vol-email \{[^}]*word-break: normal;[^}]*overflow-wrap: anywhere/)
    expect(html).toMatch(/\.phones-table \.vol-phone \{[^}]*white-space: nowrap/)
    // The phone and email are normal weight; only the name stays bold.
    expect(html).toContain(".phones-table tbody th { font-weight: 400; }")
    expect(html).toContain(".phones-table .vol-name { display: block; font-weight: 700; }")
  })

  it("keeps rows together, zebra rows and a header repeated across pages", () => {
    const html = renderSheet("phones", data)
    expect(html).toMatch(/\.phones-table tr \{[^}]*page-break-inside: avoid;[^}]*break-inside: avoid/)
    expect(html).toMatch(/\.phones-table tbody tr:nth-child\(even\) th, \.phones-table tbody tr:nth-child\(even\) td \{ background: var\(--band\)/)
    expect(html).toContain(".phones-table thead { display: table-header-group; }")
  })
})

describe("print sheets use little ink", () => {
  it("draws shift bars as outlined white cells and table headers as bold text, never as ink bands", () => {
    const html = renderSheet("day", data)
    const css = html.split("<style>")[1].split("</style>")[0]
    const rule = (selector: string) => css.split(selector)[1].split("}")[0]
    expect(rule(".gantt-table .shift-cell {")).toContain("background: #fff")
    expect(rule(".gantt-table .shift-cell {")).toContain("border: 2px solid var(--ink)")
    expect(rule(".detail th, .attendance th {")).toContain("background: #fff")
    expect(rule(".gantt-table .th-role, .gantt-table .th-label {")).toContain("background: #fff")
    expect(css).not.toMatch(/(th|shift-cell)[^{]*\{[^}]*background: var\(--ink\)/)
  })
})

describe("volunteersOf identity", () => {
  it("keeps two homonyms without email apart when their ids differ, and merges one person across shifts", () => {
    const a = { id: "v1", firstName: "Léa", lastName: "Roy", email: null, phone: null }
    const b = { id: "v2", firstName: "Léa", lastName: "Roy", email: null, phone: "079 2" }
    const shifts = [
      { ...data.shifts[0], id: "x", registrations: [a, b] },
      { ...data.shifts[0], id: "y", registrations: [{ ...a, phone: "079 1" }] },
    ]
    const people = volunteersOf(shifts)
    expect(people).toHaveLength(2)
    expect(people.find((p) => p.volunteer.id === "v1")!.shifts.map((s) => s.id)).toEqual(["x", "y"])
    expect(people.find((p) => p.volunteer.id === "v1")!.volunteer.phone).toBe("079 1")
    expect(people.find((p) => p.volunteer.id === "v2")!.shifts.map((s) => s.id)).toEqual(["x"])
  })

  it("lays the Gantt out over the page width, never wider (#923 regression)", () => {
    const html = renderSheet("day", data)
    expect(html).toMatch(/\.gantt-table \{[^}]*table-layout: fixed;[^}]*width: 100%/)
    expect(html).not.toMatch(/\.slot-th \{[^}]*min-width/)
    expect(html).toContain("<colgroup>")
  })
})

// The week at a glance (#1507): one table per week, days as columns, time ranges as rows.
describe("print sheets: Planning de la semaine", () => {
  const anna = { firstName: "Anna", lastName: "Müller", email: "anna@example.org", phone: "079 555 10 10" }
  const hoa = { firstName: "Hoa", lastName: "Nguyen", email: null, phone: null }
  const week: SheetData = {
    ...data,
    shifts: [
      shift({ id: "w1", roleName: "Accueil", label: "Matin 09:00 - 12:00", date: "2026-11-30", startTime: "09:00", endTime: "12:00", capacity: 3, registrations: [hoa, anna] }),
      shift({ id: "w2", roleName: "Accueil", label: "Accueil", date: "2026-12-02", startTime: "15:00", endTime: "18:00", capacity: 2, registrations: [anna, hoa] }),
      shift({ id: "w3", roleName: "Cuisine", label: "Cuisine", date: "2026-12-01", startTime: "12:00", endTime: "15:00", capacity: 2 }),
      shift({ id: "w4", roleName: "Accueil", label: "Accueil", date: "2026-12-07", startTime: "15:00", endTime: "18:00", capacity: 1 }),
    ],
  }
  const html = renderSheet("week", week)

  it("prints in landscape, one section per week, Monday to Sunday with the week's figures", () => {
    expect(html).toContain("size: A4 landscape")
    expect(html).toContain("Semaine du lundi 30 novembre au dimanche 6 décembre 2026")
    expect(html).toContain("Semaine du lundi 7 décembre au dimanche 13 décembre 2026")
    expect(html.match(/<table class="week-table">/g)).toHaveLength(2)
    expect(html.match(/class="block page-before"/g)).toHaveLength(1)
    expect(html).toContain(`<span aria-hidden="true">lun. 30 nov.</span><span class="sr-only">lundi 30 novembre</span>`)
    // Only the days with a shift: Monday, Tuesday and Wednesday of the first week.
    expect(html).not.toContain("jeu. 3 déc.")
    expect(html).not.toContain("dim. 6 déc.")
  })

  it("writes first names and initials, never a phone or an email", () => {
    expect(html).toContain("<li>Anna M.</li><li>Hoa N.</li>")
    expect(html).not.toContain("079 555 10 10")
    expect(html).not.toContain("anna@example.org")
    expect(html).not.toContain("Müller")
  })

  it("puts the count in the corner of a cell with free places, none on a full one, spoken in words", () => {
    expect(html).toContain(`<td data-fill="free" class="with-count">`)
    expect(html).toContain(`<span class="week-state"><span class="fill-count mono" aria-hidden="true">2/3</span><span class="sr-only">2 inscrits sur 3 places</span></span>`)
    // A full shift: no figure, its white cell says it, « complet » for a screen reader.
    expect(html).toContain(`<td data-fill="complete"><ul class="week-names" role="list"><li>Anna M.</li><li>Hoa N.</li></ul><span class="sr-only">complet</span></td>`)
    expect(html).not.toContain(">2/2<")
    expect(html).toContain(`<td data-fill="empty" class="with-count">`)
    expect(html).toContain(`<span class="fill-count mono" aria-hidden="true">0/2</span><span class="sr-only">0 inscrit sur 2 places</span>`)
    expect(html).toContain(".week-state { position: absolute; right: 4px; bottom: 3px;")
    expect(html).not.toMatch(/places? libres?<\/span>/)
    expect(html).not.toContain("<strong>Complet</strong>")
    expect(html).toContain(`<td class="week-none"><span aria-hidden="true">—</span><span class="sr-only">pas de créneau</span></td>`)
    // Its legend says what the dash means here, unlike the day sheet's.
    expect(html).toContain("<li>— pas cet horaire ce jour-là</li>")
    expect(html).not.toContain("<li>— personne d'inscrit</li>")
  })

  it("puts the poste at the head of each row header with several postes, without group rows, and a label holding the time is not repeated", () => {
    expect(html).not.toContain(`scope="rowgroup"`)
    expect(html).toContain(`<th scope="col">Poste et horaire</th>`)
    expect(html).toContain(`<th scope="row"><span class="week-role-name">Accueil</span><span class="week-label">Matin 09:00 - 12:00</span></th>`)
    expect(html).toContain(`<th scope="row"><span class="week-role-name">Accueil</span><span class="mono nowrap">15:00<span aria-hidden="true">–</span><span class="sr-only"> à </span>18:00</span></th>`)
    expect(html).toContain(`<th scope="row"><span class="week-role-name">Cuisine</span>`)
  })

  it("leaves the poste out with a single poste, under « Horaire »", () => {
    const one = renderSheet("week", { ...week, shifts: week.shifts.filter((s) => s.roleName === "Accueil") })
    expect(one).not.toContain(`class="week-role-name"`)
    expect(one).toContain(`<th scope="col">Horaire</th>`)
  })

  it("hides the counts, hatching and legend for a poster, and shows a dash in a cell nobody took", () => {
    const hidden = renderSheet("week", { ...week, hideCounts: true, countsToggleHref: "/api/admin/events/e1/export/sheets/week" })
    expect(hidden).not.toContain(`class="fill-count`)
    expect(hidden).not.toContain(`<td data-fill`)
    expect(hidden).not.toContain(`class="legend"`)
    expect(hidden).toContain("<li>Anna M.</li><li>Hoa N.</li>")
    // A dash, like a day without the shift (owner's choice); « personne » for a screen reader.
    expect(hidden).toContain(`<td class="week-none"><span aria-hidden="true">—</span><span class="sr-only">personne</span></td>`)
    expect(hidden).not.toContain(`<span class="muted">personne</span>`)
    // The week's figures shrink to the number of shifts.
    expect(hidden).toContain(`<p class="stats">3 créneaux</p>`)
    expect(hidden).toContain(`<a class="toggle-link" href="/api/admin/events/e1/export/sheets/week">Afficher le nombre d'inscrits</a>`)
  })

  it("frames the count below a minimum and adds the legend only to the affected week", () => {
    const withMinimum = { ...week, shifts: week.shifts.map((s) => ({ ...s, minVolunteers: s.id === "w3" ? 1 : s.id === "w4" ? null : 2 })) }
    const shown = renderSheet("week", withMinimum)
    expect(shown).toContain(`<span class="fill-count mono week-minimum-frame" aria-hidden="true">0/2</span><span class="sr-only">0 inscrit sur 2 places, sous le minimum de 1</span>`)
    expect(shown.match(/<li>.*>1\/3<\/span>sous le minimum<\/li>/g)).toHaveLength(1)
    expect(shown.match(/class="fill-count mono week-minimum-frame"/g)).toHaveLength(2)
    expect(shown).not.toContain("minimum atteint")
    expect(html).not.toContain(`class="fill-count mono week-minimum-frame"`)
    const hidden = renderSheet("week", { ...withMinimum, hideCounts: true })
    expect(hidden).not.toContain(`class="fill-count mono week-minimum-frame"`)
    expect(hidden).not.toContain("sous le minimum")
  })

  it("offers to hide the counts on the week sheet only, a link that is never printed", () => {
    const shown = renderSheet("week", { ...week, countsToggleHref: "/x?inscrits=masquer" })
    expect(shown).toContain(`<a class="toggle-link" href="/x?inscrits=masquer">Masquer le nombre d'inscrits</a>`)
    expect(shown).toContain(".print-btn, .toggle-link, .print-hint { display: none; }")
    expect(renderSheet("day", { ...data, countsToggleHref: "/x" })).not.toContain("toggle-link\" href")
    expect(renderSheet("week", week)).not.toContain(`<a class="toggle-link"`)
  })

  it("puts every day in one table, without a page break between weeks, when asked", () => {
    expect(html.match(/<table class="week-table">/g)).toHaveLength(2)
    expect(html).toContain("page-before")
    const together = renderSheet("week", { ...week, daysTogether: true, daysToggleHref: "/x?jours=ensemble" })
    expect(together.match(/<table class="week-table/g)).toHaveLength(1)
    expect(together).not.toMatch(/<section class="block page-before"/)
    expect(together).toContain("Du lundi 30 novembre au lundi 7 décembre 2026")
    expect(together).toContain(`<a class="toggle-link" href="/x?jours=ensemble">Une page par semaine</a>`)
  })

  it("marks the first column of each later calendar week in the joined table, and offers the link only over several weeks", () => {
    const together = renderSheet("week", { ...week, daysTogether: true, daysToggleHref: "/x" })
    // Days: Mon 30 Nov, Tue 1 Dec, Wed 2 Dec, Mon 7 Dec: only the last one starts a new week.
    expect(together.match(/<th scope="col" data-week-start>/g)).toHaveLength(1)
    expect(together).toContain(`<table class="week-table together">`)
    expect(html).not.toContain(`<th scope="col" data-week-start>`)
    const oneWeek = { ...week, shifts: week.shifts.filter((s) => s.date < "2026-12-07"), daysToggleHref: "/x" }
    expect(renderSheet("week", oneWeek)).not.toContain(`<a class="toggle-link" href="/x">Tous les jours dans un seul tableau</a>`)
    // Already joined: the way back stays.
    expect(renderSheet("week", { ...oneWeek, daysTogether: true })).toContain(`<a class="toggle-link" href="/x">Une page par semaine</a>`)
  })

  it("prints on A4 landscape unless A3 is asked, with a link to switch, on the week sheet only", () => {
    expect(html).toMatch(/@page \{ size: A4 landscape;/)
    const a3 = renderSheet("week", { ...week, paperA3: true, paperToggleHref: "/x" })
    expect(a3).toMatch(/@page \{ size: A3 landscape;/)
    expect(a3).toContain(`<a class="toggle-link" href="/x">Mettre en page pour A4</a>`)
    expect(renderSheet("week", { ...week, paperToggleHref: "/x?papier=a3" })).toContain(`<a class="toggle-link" href="/x?papier=a3">Mettre en page pour A3</a>`)
    // Other sheets stay on A4, even when the option leaks in.
    expect(renderSheet("day", { ...data, paperA3: true, paperToggleHref: "/x" })).toMatch(/@page \{ size: A4 landscape;/)
    expect(renderSheet("day", { ...data, paperToggleHref: "/x" })).not.toContain("Mettre en page pour A3")
  })

  it("toggles `papier=a3` in a relative link, keeping the other parameters", () => {
    const base = "https://app.example.org/api/admin/events/e1/export/sheets/week"
    expect(weekPaperA3(`${base}?papier=a3`)).toBe(true)
    expect(weekPaperA3(`${base}?papier=a4`)).toBe(false)
    expect(weekPaperToggleHref(`${base}?jours=ensemble`)).toBe("/api/admin/events/e1/export/sheets/week?jours=ensemble&papier=a3")
    expect(weekPaperToggleHref(`${base}?papier=a3&inscrits=masquer`)).toBe("/api/admin/events/e1/export/sheets/week?inscrits=masquer")
  })

  it("grows the text by 15 % on A3, hints at the print dialog, and only in print", () => {
    const a3 = renderSheet("week", { ...week, paperA3: true, paperToggleHref: "/x" })
    expect(a3).toContain(`<body class="paper-a3">`)
    expect(a3).toContain(`<p class="print-hint">Format A3 paysage : choisissez aussi A3 dans la fenêtre d'impression.</p>`)
    expect(a3).toMatch(/@media print \{[\s\S]*\.paper-a3 \.week-table th, \.paper-a3 \.week-table td, \.paper-a3 \.week-state \{ font-size: 12\.6px; \}/)
    expect(a3).toMatch(/\.print-btn, \.toggle-link, \.print-hint \{ display: none; \}/)
    expect(html).toContain("<body>")
    expect(html).not.toContain(`<p class="print-hint">`)
  })

  it("keeps a poste in one piece on a page, and gives the joined headers two fixed lines", () => {
    expect(html).toMatch(/\.week-table tbody \{ break-inside: avoid;/)
    const together = renderSheet("week", { ...week, daysTogether: true })
    expect(together).toContain(`<span aria-hidden="true"><span class="hd-name">lun.</span> 30 nov.</span>`)
    expect(html).not.toContain(`class="hd-name">lun.`)
  })

  it("offers the joined table over two calendar weeks, up to 14 days", () => {
    const day = (iso: string) => ({ date: iso })
    expect(weekJoinedOffered([day("2027-04-17"), day("2027-04-25")])).toBe(true)
    expect(weekJoinedOffered([day("2027-04-19"), day("2027-04-23")])).toBe(false) // one calendar week
    const fifteen = Array.from({ length: 15 }, (_, i) => day(new Date(Date.UTC(2027, 3, 1 + i)).toISOString().slice(0, 10)))
    expect(weekJoinedOffered(fifteen)).toBe(false)
    expect(weekJoinedOffered(fifteen.slice(0, 14))).toBe(true)
    expect(renderSheet("week", { ...week, daysToggleHref: "/x", shifts: week.shifts.concat(fifteen.map((d, i) => shift({ id: `p${i}`, date: d.date }))) })).not.toContain("Tous les jours dans un seul tableau")
  })

  it("offers to join the weeks on the week sheet only, and toggles `jours=ensemble` keeping the other parameters", () => {
    expect(renderSheet("week", { ...week, daysToggleHref: "/x?jours=ensemble" })).toContain(`<a class="toggle-link" href="/x?jours=ensemble">Tous les jours dans un seul tableau</a>`)
    expect(renderSheet("day", { ...data, daysToggleHref: "/x" })).not.toContain("Tous les jours dans un seul tableau")
    const base = "https://app.example.org/api/admin/events/e1/export/sheets/week"
    expect(weekDaysTogether(`${base}?jours=ensemble`)).toBe(true)
    expect(weekDaysTogether(base)).toBe(false)
    expect(weekDaysToggleHref(`${base}?secteur=s1`)).toBe("/api/admin/events/e1/export/sheets/week?secteur=s1&jours=ensemble")
    expect(weekDaysToggleHref(`${base}?secteur=s1&jours=ensemble&inscrits=masquer`)).toBe("/api/admin/events/e1/export/sheets/week?secteur=s1&inscrits=masquer")
  })

  it("toggles `inscrits=masquer` in a relative link, keeping the sector filter", () => {
    const base = "https://app.example.org/api/admin/events/e1/export/sheets/week"
    expect(weekCountsHidden(base)).toBe(false)
    expect(weekCountsToggleHref(base)).toBe("/api/admin/events/e1/export/sheets/week?inscrits=masquer")
    expect(weekCountsToggleHref(`${base}?secteur=s1`)).toBe("/api/admin/events/e1/export/sheets/week?secteur=s1&inscrits=masquer")
    expect(weekCountsHidden(`${base}?secteur=s1&inscrits=masquer`)).toBe(true)
    expect(weekCountsToggleHref(`${base}?secteur=s1&inscrits=masquer`)).toBe("/api/admin/events/e1/export/sheets/week?secteur=s1")
    expect(weekCountsHidden(`${base}?inscrits=autre`)).toBe(false)
  })

  it("makes a crowded cell smaller instead of letting it grow", () => {
    const five = Array.from({ length: 5 }, (_, i) => ({ firstName: `P${i}`, lastName: "X", email: null, phone: null }))
    const crowded = renderSheet("week", { ...week, shifts: [shift({ id: "c", date: "2026-11-30", capacity: 6, registrations: five })] })
    expect(crowded).toContain(`<td data-fill="free" class="with-count dense">`)
  })
})

