// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { fold } from "./text-fold"

import { shiftsClash } from "./shift-overlap"
import { shiftsOverlap } from "./utils"
import { clockTime } from "./gantt-utils"
import { matchesGroupFilter, type RegistrationGroupFilter } from "./group-links"

/**
 * Pure logic of the admin registrations list (RegistrationsManager, #291): filtering, conflicts
 * when adding someone by hand, and the messages announced after a bulk action. Kept out of the
 * component so it can be tested on its own.
 */

export type ShiftRef = {
  id: string; roleName: string; label: string; date: string
  startTime: string; endTime: string; capacity: number; registrationCount: number
  /** Its role may overlap another shift (#986): no overlap warning. */
  overlapAllowed?: boolean
  /** « Repas sur le pouce possible » (#1171, lot 2), read by the workload check. */
  mealOnTheGo?: boolean
  /** Place of the mission and its name (#1171, lot 2), read by the travel check. */
  placeId?: string | null
  placeName?: string | null
}

type ListRegistration = {
  status?: string
  groupLinkId?: string | null
  shift: ShiftRef
  volunteer: { id: string; firstName: string; lastName: string; email: string | null; birthDate?: string | Date | null }
}

/** Short date, e.g. "sam. 1 juin". */
export function fmtShortDate(iso: string): string {
  return new Date(iso + "T00:00:00").toLocaleDateString("fr-FR", { weekday: "short", day: "numeric", month: "short" })
}

/** Proof of charter acceptance (#569) as shown under a registration in the admin list, e.g.
 * "Convention acceptée le 5 octobre 2026 à 14h32 (version en vigueur)". Built on the server, in the
 * organization's time zone, so the hour does not depend on the viewer. An older text is told apart
 * by the start of its hash, which the charter version table resolves back to the text. */
export function charterAcceptanceLabel(input: { acceptedAt: Date; hash: string | null; currentHash: string; timeZone: string }): string {
  const { acceptedAt, hash, currentHash, timeZone } = input
  const day = acceptedAt.toLocaleDateString("fr-FR", { timeZone, day: "numeric", month: "long", year: "numeric" })
  const parts = new Intl.DateTimeFormat("fr-FR", { timeZone, hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(acceptedAt)
  const hour = fmtHour(`${parts.find((p) => p.type === "hour")?.value}:${parts.find((p) => p.type === "minute")?.value}`)
  const version = !hash ? "" : hash === currentHash ? " (version en vigueur)" : ` (version précédente, empreinte ${hash.slice(0, 8)})`
  return `Convention acceptée le ${day} à ${hour}${version}`
}

/** "10:00" → "10h", "10:30" → "10h30"; legacy "25:30" → "1h30" (modulo 24). */
export function fmtHour(t: string): string {
  const [h, m] = clockTime(t).split(":")
  return m === "00" ? `${Number(h)}h` : `${Number(h)}h${m}`
}

/** Rows matching the search text (name or email), role filter and shift filter. */
export function filterRegistrations<R extends ListRegistration>(
  registrations: R[],
  filters: { search: string; role: string; shiftId: string; requestsOnly?: boolean; groupLink?: RegistrationGroupFilter },
): R[] {
  const q = fold(filters.search)
  return registrations.filter((r) => {
    // Accents and case aside (#390): « zoe » finds Zoé.
    const matchSearch = !q || fold(`${r.volunteer.firstName} ${r.volunteer.lastName} ${r.volunteer.email ?? ""}`).includes(q)
    const matchRole = !filters.role || r.shift.roleName === filters.role
    const matchShift = !filters.shiftId || r.shift.id === filters.shiftId
    // « Demandes à traiter » (#484): only requests waiting for a decision.
    const matchStatus = !filters.requestsOnly || r.status === "requested"
    // « Par lien de groupe » (#947): one link, or the sign-ups that came through none.
    const matchGroup = matchesGroupFilter(r.groupLinkId, filters.groupLink ?? "")
    return matchSearch && matchRole && matchShift && matchStatus && matchGroup
  })
}

/** Shifts already held by the volunteer with this email (add form), or undefined if none. */
export function shiftsOfEmail(registrations: ListRegistration[], email: string): ShiftRef[] | undefined {
  return shiftsOfAddFormPerson(registrations, { volunteerId: "", email })
}

/** Who the add form is about (#914): the member chosen from the list, else the typed email. */
export type AddFormPerson = { volunteerId: string; email: string }

/** Whether a registration's volunteer is the add form's person. A chosen member is matched by id,
 * so a member without email is recognized too. */
export function isAddFormPerson(volunteer: { id: string; email: string | null }, person: AddFormPerson): boolean {
  if (person.volunteerId) return volunteer.id === person.volunteerId
  const normalized = person.email.trim().toLowerCase()
  return normalized !== "" && volunteer.email?.toLowerCase() === normalized
}

/** Shifts already held by the add form's person, or undefined if none. */
export function shiftsOfAddFormPerson(registrations: ListRegistration[], person: AddFormPerson): ShiftRef[] | undefined {
  const found = registrations.filter((r) => isAddFormPerson(r.volunteer, person)).map((r) => r.shift)
  return found.length > 0 ? found : undefined
}

/** A member offered by the « Membre existant » search of the add form (#914). */
export type MemberChoice = { id: string; firstName: string; lastName: string; email: string | null; phone: string | null; active: boolean }

/** How many search results the add form lists; the rest asks for a narrower search. */
export const MEMBER_CHOICES_SHOWN = 8

/** « Aline Exemple, aline@example.org » — commas, read naturally by screen readers. */
export function memberChoiceLabel(m: MemberChoice): string {
  return `${m.firstName} ${m.lastName}${m.email ? `, ${m.email}` : ""}${m.active ? "" : " (fiche inactive)"}`
}

/** The sentence announced after a member search of the add form. */
export function memberResultsSentence(found: number): string {
  if (found === 0) return "Aucun membre trouvé. Remplissez les champs pour une nouvelle personne."
  if (found === 1) return "1 membre trouvé."
  if (found > MEMBER_CHOICES_SHOWN) return `${found} membres trouvés, les ${MEMBER_CHOICES_SHOWN} premiers affichés : précisez la recherche.`
  return `${found} membres trouvés.`
}

/** Why the selected shift can't be added for that volunteer, or null. */
export function addConflictMessage(selected: ShiftRef | null, volunteerShifts: ShiftRef[] | undefined, eventOverlapsAllowed = false): string | null {
  if (!selected || !volunteerShifts) return null
  if (volunteerShifts.some((e) => e.id === selected.id)) return "Ce bénévole est déjà inscrit à ce créneau."
  if (volunteerShifts.some((e) => shiftsClash(selected, e, eventOverlapsAllowed))) return "Ce bénévole est déjà inscrit à un autre créneau pour cette plage horaire."
  return null
}

/**
 * Shifts (not already held) that clash with one of `existing` (#986: not with a cumulable role).
 * The admin picker keeps this informational « conflit » mention, so callers may leave the event's
 * setting (#1467) out on purpose; the warning that blocks a choice is `addConflictMessage`'s.
 */
export function overlappingShiftIds(shifts: ShiftRef[], existing: ShiftRef[] | undefined, eventOverlapsAllowed = false): Set<string> {
  if (!existing) return new Set()
  const held = new Set(existing.map((s) => s.id))
  return new Set(shifts.filter((s) => !held.has(s.id) && existing.some((e) => shiftsClash(s, e, eventOverlapsAllowed))).map((s) => s.id))
}

/**
 * The registrations whose volunteer holds two shifts at the same hours (#986, #1467), mapped to the
 * other shift. Every such pair is marked, whatever let it through (a cumulable poste, an event
 * that allows overlaps, or a setting turned off since): the organiser has to check the planning
 * either way, and a mark that vanished with the setting would hide exactly what to check.
 */
export function allowedOverlapMarks(
  registrations: { id: string; status?: string; volunteer: { id: string }; shift: ShiftRef }[],
): Map<string, ShiftRef> {
  const out = new Map<string, ShiftRef>()
  const committed = registrations.filter((r) => r.status === "active" || r.status === "requested")
  const byVolunteer = new Map<string, typeof committed>()
  for (const r of committed) byVolunteer.set(r.volunteer.id, [...(byVolunteer.get(r.volunteer.id) ?? []), r])
  for (const rows of byVolunteer.values()) {
    for (let i = 0; i < rows.length; i++) {
      for (let j = i + 1; j < rows.length; j++) {
        if (!shiftsOverlap(rows[i].shift, rows[j].shift)) continue
        if (!out.has(rows[i].id)) out.set(rows[i].id, rows[j].shift)
        if (!out.has(rows[j].id)) out.set(rows[j].id, rows[i].shift)
      }
    }
  }
  return out
}

/** Roles a volunteer is registered on, to offer when making them sector leader. */
export function leaderRoleOptions(registrations: ListRegistration[], volunteerId: string): string[] {
  return [...new Set(registrations.filter((r) => r.volunteer.id === volunteerId).map((r) => r.shift.roleName))]
}

const plural = (n: number, word: string) => `${word}${n > 1 ? "s" : ""}`

export function cancelAnnouncement(done: number, failed: number): string {
  const base = `${done} ${plural(done, "bénévole")} ${plural(done, "retiré")}`
  return failed > 0 ? `${base}, ${failed} ${plural(failed, "échec")}.` : `${base}.`
}

/** Rows taken out of the list, with the seconds left to change one's mind (#379). */
export function heldAnnouncement(count: number, seconds: number): string {
  return `${count} ${plural(count, "bénévole")} ${count > 1 ? "seront retirés" : "sera retiré"} dans ${seconds} secondes. « Annuler le retrait » pour ${count > 1 ? "les" : "le"} garder.`
}

export function undoneAnnouncement(count: number): string {
  return `Retrait annulé : ${count > 1 ? `les ${count} bénévoles restent inscrits` : "le bénévole reste inscrit"}, aucun email envoyé.`
}

export function leaderAnnouncement(succeeded: number, failed: number, withoutEmail: number): string {
  return [
    succeeded > 0 ? `${succeeded} ${plural(succeeded, "responsable")} ${plural(succeeded, "ajouté")}.` : null,
    failed > 0 ? `${failed} ${plural(failed, "échec")}.` : null,
    withoutEmail > 0 ? `${withoutEmail} ${plural(withoutEmail, "ignoré")} (pas d'email).` : null,
  ].filter(Boolean).join(" ")
}

/**
 * A registration the organizer just added by hand, e.g. « Inscription de Chloé Roy ajoutée : Bar,
 * Soir, sam. 4 juil., de 18h30 à 20h. ». « ajoutée » agrees with « inscription », so the sentence
 * needs no « ·e », and commas replace the middle dot, which screen readers read aloud (#574).
 */
export function manualAddAnnouncement(person: string, shift: Pick<ShiftRef, "roleName" | "label" | "date" | "startTime" | "endTime">): string {
  const name = shift.label !== shift.roleName ? `${shift.roleName}, ${shift.label}` : shift.roleName
  return `Inscription de ${person} ajoutée : ${name}, ${fmtShortDate(shift.date)}, de ${fmtHour(shift.startTime)} à ${fmtHour(shift.endTime)}.`
}

/** Several shifts added at once (#918): one sentence naming each of them. */
export function manualAddManyAnnouncement(person: string, shifts: Pick<ShiftRef, "roleName" | "label" | "date" | "startTime" | "endTime">[], outsideVolunteering = false): string {
  // Said at the end, as its own sentence (#1929): the marker applies to every shift just added.
  const outside = outsideVolunteering ? " Hors bénévolat." : ""
  if (shifts.length === 1) return `${manualAddAnnouncement(person, shifts[0])}${outside}`
  const names = shifts.map((s) => `${s.label !== s.roleName ? `${s.roleName}, ${s.label}` : s.roleName}, ${fmtShortDate(s.date)}, de ${fmtHour(s.startTime)} à ${fmtHour(s.endTime)}`)
  return `Inscriptions de ${person} ajoutées sur ${shifts.length} créneaux : ${names.join(" ; ")}.${outside}`
}

/** A shift chosen in the add form that overlaps another one chosen in the same form (#918). */
export function chosenOverlapMessage(selected: ShiftRef | null, otherChosen: ShiftRef[], eventOverlapsAllowed = false): string | null {
  if (!selected) return null
  return otherChosen.some((o) => o.id !== selected.id && shiftsClash(selected, o, eventOverlapsAllowed))
    ? "Ce créneau chevauche un autre créneau choisi dans ce formulaire."
    : null
}

/** A volunteer just made sector leader of a role (« responsable » is the same for everyone). */
export function leaderDesignatedAnnouncement(name: string, role: string, kind?: "sector"): string {
  return `${name} est maintenant responsable ${kind === "sector" ? "du secteur " : "de "}« ${role} », invitation envoyée par email.`
}

/** A sector leader just removed from a role, without « ·e ». */
export function leaderRemovedAnnouncement(name: string, role: string, kind?: "sector"): string {
  return `${name} n'est plus responsable ${kind === "sector" ? "du secteur " : "de "}« ${role} ».`
}

/**
 * The counts under the heading of the registrations page, e.g. « 3 inscriptions actives, 2 en
 * liste d'attente, 1 demande à traiter » (#582): commas, not the « · » read « point », and real
 * plurals instead of « inscription(s) », « Aucune » for zero. The waiting list and the requests only
 * when there are any.
 */
export function registrationsSummary(c: { active: number; waiting: number; requested: number; unconfirmed?: number }): string {
  return [
    c.active === 0 ? "Aucune inscription active" : `${c.active} ${plural(c.active, "inscription")} ${plural(c.active, "active")}`,
    (c.unconfirmed ?? 0) > 0 ? `${c.unconfirmed} en attente de confirmation par email` : null,
    c.waiting > 0 ? `${c.waiting} en liste d'attente` : null,
    c.requested > 0 ? `${c.requested} ${plural(c.requested, "demande")} à traiter` : null,
  ].filter(Boolean).join(", ")
}

/** How many registrations the filters leave on the list, e.g. « 2 inscriptions affichées ». */
export function listCountAnnouncement(count: number): string {
  return `${count} ${plural(count, "inscription")} ${plural(count, "affichée")}`
}

export function resendAnnouncement(succeeded: number, failed: number): string {
  const base = `Lien renvoyé à ${succeeded} ${plural(succeeded, "bénévole")}`
  return failed > 0 ? `${base}, ${failed} ${plural(failed, "échec")}.` : `${base}.`
}
