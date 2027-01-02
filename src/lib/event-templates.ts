// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import type { InEachLanguage } from "@/i18n/locales"
import type { useTranslations } from "next-intl"
import { readerTexts } from "@/i18n/current"
import english from "@/i18n/ready-made/en/event-templates.json"
import french from "@/i18n/ready-made/fr/event-templates.json"
import { addDays } from "./shift-series"
import { rhythmText } from "./rhythm-answer"
import { generateRecurrence, recurrenceProblem, type HolidayCalendar, type Weekday } from "./shift-recurrence"
import { toMin, toMinEnd } from "./gantt-utils"

/**
 * Event templates (#395): a pre-filled draft (days, roles, shifts) the organizer then edits.
 * Nothing more than that: no template system, the list lives here and its
 * words in src/i18n/ready-made, one file per language.
 */

export type TemplateShift = {
  roleName: string
  label?: string
  /** Day of the event, 0 = the start date. */
  day: number
  startTime: string
  endTime: string
  capacity: number
  /** Minimum of people (#949), 1 to capacity; absent = the same as capacity. */
  minVolunteers?: number
  waitlistEnabled?: boolean
}

/** A recurring permanence of a template (#866): repeated over the whole event. */
export type TemplateRecurrence = {
  roleName: string
  label?: string
  weekdays: Weekday[]
  everyWeeks?: 1 | 2
  startTime: string
  endTime: string
  /** Shift length; the whole range (one shift a day) when absent. */
  slotMinutes?: number
  capacity: number
}

export type EventTemplate = {
  id: string
  name: string
  description: string
  defaultTitle: string
  /** Number of days, start date included. */
  days: number
  shifts: TemplateShift[]
  /** Recurring permanences (#866): a season-like template has these and no fixed shifts. */
  recurrences?: TemplateRecurrence[]
}

/**
 * A recurring template runs one year (52 weeks) by default: a weekly or fortnightly activity
 * usually runs all year, and a season long enough gives the public page its month buttons.
 * The organizer shortens or extends the event afterwards.
 */
export const RECURRING_TEMPLATE_DAYS = 364

const span = (roleName: string, day: number, slots: [string, string][], capacity: number, label?: string): TemplateShift[] =>
  slots.map(([startTime, endTime]) => ({ roleName, label, day, startTime, endTime, capacity }))

const templatesIn = ({ templates, roles }: typeof french): EventTemplate[] => [
  {
    id: "festival",
    ...templates.festival,
    days: 3,
    shifts: [
      ...span(roles.setup, 0, [["09:00", "13:00"], ["13:00", "17:00"]], 6),
      ...[0, 1, 2].flatMap((day) => [
        ...span(roles.tickets, day, [["17:00", "21:00"], ["21:00", "01:00"]], 3),
        ...span(roles.refreshments, day, [["18:00", "22:00"], ["22:00", "02:00"]], 4),
        ...span(roles.info, day, [["17:00", "21:00"]], 2),
      ]),
      ...span(roles.takedown, 2, [["23:00", "02:00"]], 6),
    ],
  },
  {
    id: "buvette",
    ...templates.buvette,
    days: 1,
    shifts: [
      ...span(roles.preparation, 0, [["08:00", "10:00"]], 3),
      ...span(roles.bar, 0, [["10:00", "13:00"], ["13:00", "16:00"], ["16:00", "19:00"], ["19:00", "22:00"]], 3),
      ...span(roles.till, 0, [["10:00", "13:00"], ["13:00", "16:00"], ["16:00", "19:00"], ["19:00", "22:00"]], 1),
      ...span(roles.tidying, 0, [["22:00", "23:30"]], 3),
    ],
  },
  {
    id: "sport",
    ...templates.sport,
    days: 1,
    shifts: [
      ...span(roles.bibs, 0, [["07:00", "10:00"]], 4),
      ...span(roles.marshals, 0, [["08:30", "12:30"]], 8),
      ...span(roles.supplies, 0, [["09:00", "13:00"]], 6),
      ...span(roles.finish, 0, [["10:00", "14:00"]], 3),
      ...span(roles.tidying, 0, [["13:00", "15:00"]], 4),
    ],
  },
  {
    id: "fete",
    ...templates.fete,
    days: 2,
    shifts: [
      ...span(roles.setup, 0, [["09:00", "12:00"]], 6),
      ...span(roles.refreshments, 0, [["17:00", "20:00"], ["20:00", "23:00"], ["23:00", "02:00"]], 4),
      ...span(roles.grill, 0, [["18:00", "22:00"]], 3),
      ...span(roles.refreshments, 1, [["11:00", "14:00"], ["14:00", "17:00"], ["17:00", "20:00"]], 4),
      ...span(roles.children, 1, [["14:00", "17:00"]], 3),
      ...span(roles.takedown, 1, [["20:00", "22:00"]], 6),
    ],
  },
  {
    id: "chantier",
    ...templates.chantier,
    days: 3,
    shifts: [
      ...span(roles.setup, 0, [["08:00", "12:00"], ["13:00", "17:00"]], 8),
      ...span(roles.running, 1, [["09:00", "13:00"], ["13:00", "17:00"], ["17:00", "21:00"]], 4),
      ...span(roles.takedown, 2, [["08:00", "12:00"], ["13:00", "16:00"]], 8),
    ],
  },
  // Regular activities (#866): a quarter of weekly permanences the organizer adjusts.
  {
    id: "epicerie",
    ...templates.epicerie,
    days: RECURRING_TEMPLATE_DAYS,
    shifts: [],
    recurrences: [
      { roleName: roles.tillAndWelcome, weekdays: [2, 4], startTime: "17:00", endTime: "19:30", capacity: 2 },
      { roleName: roles.tillAndWelcome, weekdays: [6], startTime: "09:00", endTime: "12:00", capacity: 2 },
      { roleName: roles.shelves, weekdays: [6], startTime: "08:00", endTime: "09:00", capacity: 2 },
      { roleName: roles.deliveries, weekdays: [3], startTime: "18:00", endTime: "19:30", capacity: 2 },
    ],
  },
  {
    id: "distribution",
    ...templates.distribution,
    days: RECURRING_TEMPLATE_DAYS,
    shifts: [],
    recurrences: [
      { roleName: roles.sorting, weekdays: [5], startTime: "14:00", endTime: "17:00", capacity: 4 },
      { roleName: roles.transport, label: roles.driver, weekdays: [6], startTime: "08:00", endTime: "09:00", capacity: 1 },
      { roleName: roles.distribution, weekdays: [6], startTime: "09:00", endTime: "12:00", capacity: 6 },
    ],
  },
  {
    id: "permanence",
    ...templates.permanence,
    days: RECURRING_TEMPLATE_DAYS,
    shifts: [],
    recurrences: [{ roleName: roles.welcome, weekdays: [1, 3, 5], startTime: "14:00", endTime: "17:00", capacity: 2 }],
  },
  {
    id: "repair",
    ...templates.repair,
    days: RECURRING_TEMPLATE_DAYS,
    shifts: [],
    recurrences: [
      { roleName: roles.welcome, weekdays: [6], everyWeeks: 2, startTime: "13:30", endTime: "17:30", capacity: 1 },
      { roleName: roles.repair, weekdays: [6], everyWeeks: 2, startTime: "14:00", endTime: "17:00", capacity: 4 },
    ],
  },
]

const TEMPLATES: InEachLanguage<EventTemplate[]> = { fr: templatesIn(french), en: templatesIn(english) }

/** The templates, in the reader's language: an event takes the words its organiser read. */
export const eventTemplates = (): EventTemplate[] => readerTexts(TEMPLATES)

/** The two starting points of the new-event page (#1918). Never stored: they only choose what is proposed. */
export type EventStart = "one_off" | "regular"

/** The templates proposed for a starting point: recurring permanences are the regular ones. */
export function templatesFor(start: EventStart): EventTemplate[] {
  return eventTemplates().filter((t) => Boolean(t.recurrences?.length) === (start === "regular"))
}

export function findTemplate(id: string): EventTemplate | undefined {
  return eventTemplates().find((t) => t.id === id)
}

type TemplateShiftRow = { roleName: string; label: string; date: string; startTime: string; endTime: string; capacity: number; minVolunteers?: number; displayOrder: number; waitlistEnabled: boolean }

export type TemplateEvent = {
  title: string
  startDate: string
  endDate: string
  shifts: TemplateShiftRow[]
  /** Recurring permanences (#866): each rule with the shifts it gives. */
  recurrences: { rule: TemplateRuleRow; shifts: TemplateShiftRow[] }[]
}

type TemplateRuleRow = {
  roleName: string; label: string; weekdays: number[]; everyWeeks: number; startTime: string; endTime: string
  slotMinutes: number; capacity: number; fromDate: string; untilDate: string; holidays: HolidayCalendar
}

const wholeRange = (r: TemplateRecurrence) => toMinEnd(r.endTime, r.startTime) - toMin(r.startTime)

/** The draft to create from a template: dates from the start date, roles ordered as listed. */
export function templateToEvent(template: EventTemplate, input: { title: string; startDate: string }, holidays: HolidayCalendar = "none"): TemplateEvent {
  const roleOrder: string[] = []
  for (const s of [...template.shifts, ...(template.recurrences ?? [])]) if (!roleOrder.includes(s.roleName)) roleOrder.push(s.roleName)
  const endDate = addDays(input.startDate, template.days - 1)
  return {
    title: input.title.trim() || template.defaultTitle,
    startDate: input.startDate,
    endDate,
    recurrences: (template.recurrences ?? []).flatMap((r) => {
      const input2 = {
        from: input.startDate, until: endDate, weekdays: r.weekdays, everyWeeks: r.everyWeeks ?? 1, startTime: r.startTime, endTime: r.endTime,
        slotMinutes: r.slotMinutes ?? wholeRange(r), holidays, closures: [] as string[],
      }
      if (recurrenceProblem(input2)) return []
      const label = r.label ?? r.roleName
      return [{
        rule: { roleName: r.roleName, label, weekdays: r.weekdays, everyWeeks: input2.everyWeeks, startTime: r.startTime, endTime: r.endTime, slotMinutes: input2.slotMinutes, capacity: r.capacity, fromDate: input.startDate, untilDate: endDate, holidays },
        shifts: generateRecurrence(input2).shifts.map((slot) => ({
          roleName: r.roleName, label, date: slot.date, startTime: slot.startTime, endTime: slot.endTime, capacity: r.capacity,
          displayOrder: roleOrder.indexOf(r.roleName) * 100, waitlistEnabled: false,
        })),
      }]
    }),
    shifts: template.shifts.map((s) => ({
      roleName: s.roleName,
      label: s.label ?? s.roleName,
      date: addDays(input.startDate, s.day),
      startTime: s.startTime,
      endTime: s.endTime,
      capacity: s.capacity,
      // Carried over when the template sets one (#949); none of the built-in templates does yet.
      ...(s.minVolunteers != null ? { minVolunteers: s.minVolunteers } : {}),
      displayOrder: roleOrder.indexOf(s.roleName) * 100,
      waitlistEnabled: s.waitlistEnabled ?? false,
    })),
  }
}

/** « Caisse et accueil : chaque mardi et jeudi, de 17:00 à 19:30, 2 personnes » for a recurring template (#866). */
export function templateRhythm(t: ReturnType<typeof useTranslations<"newEvent">>, template: EventTemplate): string[] {
  return (template.recurrences ?? []).map((r) => t("draft.rhythm", { role: r.label ?? r.roleName, days: rhythmText({ weekdays: r.weekdays, everyWeeks: r.everyWeeks ?? 1, monthWeeks: [] }), start: r.startTime, end: r.endTime, count: r.capacity }))
}

/** Shifts a template creates; for a recurring one, from its start date (holidays not counted). */
export function templateShiftCount(template: EventTemplate, startDate?: string): number {
  if (!template.recurrences?.length) return template.shifts.length
  if (!startDate) return 0
  return templateToEvent(template, { title: "", startDate }).recurrences.reduce((n, r) => n + r.shifts.length, 0)
}

/** « Buvette : 4 créneaux, 3 personnes » lines for the preview, roles in order. */
export function templateSummary(template: EventTemplate): { roleName: string; shiftCount: number; capacity: number }[] {
  const out: { roleName: string; shiftCount: number; capacity: number }[] = []
  for (const s of template.shifts) {
    const row = out.find((r) => r.roleName === s.roleName)
    if (row) { row.shiftCount += 1; row.capacity += s.capacity }
    else out.push({ roleName: s.roleName, shiftCount: 1, capacity: s.capacity })
  }
  return out
}
