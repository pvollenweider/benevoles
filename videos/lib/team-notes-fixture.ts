// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

/** Shared facts of the TEAM_NOTES video: no import from a seed. */
export const notesFixture = {
  id: "video-cafe",
  slug: "cafe-montvert",
  name: "Café associatif de Montvert",
  eventId: "video-cafe-event",
  eventSlug: "permanences",
  eventTitle: "Permanences du café",
  role: "Bar et accueil",
  owner: { id: "video-cafe-owner", firstName: "Camille", email: "video.cafe.owner@example.org" },
  people: {
    sarah: { firstName: "Sarah", email: "video.cafe.sarah@example.org" },
    lucas: { firstName: "Lucas", email: "video.cafe.lucas@example.org" },
    noah: { firstName: "Noah", email: "video.cafe.noah@example.org" },
    aline: { firstName: "Aline", email: "video.cafe.aline@example.org" },
  },
  /** Synthetic tokens of the isolated local database. */
  sarahToken: "demo-cafe-sarah-registration-0001",
  lucasToken: "demo-cafe-lucas-registration-0001",
  /** Left by Noah the week before, no longer useful when the organiser reads it. */
  oldNote: "La machine à café est en réparation. En attendant, on utilise la bouilloire.",
  /** Typed by Sarah during the take. */
  newNote: "Plus de lait au frigo ! La prochaine livraison arrive jeudi.",
} as const

export const NOTES_PERSON_EMAIL = /^video\.cafe\.[a-z]+@example\.org$/

const DAY_MS = 24 * 60 * 60 * 1000

/** Sarah's shift, under way at `now` in Zurich: it began two to three hours ago and ends within the hour or so. */
export function notesShift(now: Date): { day: string; startTime: string; endTime: string } {
  const parts = Object.fromEntries(new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Zurich", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", hourCycle: "h23" }).formatToParts(now).map((p) => [p.type, p.value]))
  const hour = Number(parts.hour)
  if (hour < 4 || hour > 21) throw new Error("Film TEAM_NOTES between 4:00 and 22:00, Zurich time: Sarah's shift must fit in the day")
  const at = (h: number) => `${String(h).padStart(2, "0")}:00`
  return { day: `${parts.year}-${parts.month}-${parts.day}`, startTime: at(hour - 2), endTime: at(hour + 1) }
}

/** `day` moved by `count` days, as YYYY-MM-DD. */
export const notesDay = (day: string, count: number) => new Date(new Date(`${day}T00:00:00Z`).getTime() + count * DAY_MS).toISOString().slice(0, 10)
