import type { AttendanceTransition } from "./attendance-state"
import { pluralSuffix } from "./plural"

/** One row of the bulk answer, as far as the sentence needs it. */
export type BulkAttendanceRow = { changed: boolean; moved?: boolean; gone?: boolean }


/** What was done to the rows that changed, by transition. */
function doneSentence(transition: AttendanceTransition, n: number): string {
  const s = pluralSuffix(n)
  switch (transition) {
    case "check_in": return `${n} personne${s} marquée${s} présente${s}.`
    case "undo_check_in": return `Présence annulée pour ${n} personne${s}.`
    case "mark_absent": return `${n} personne${s} marquée${s} absente${s}.`
    case "undo_absent": return `Absence annulée pour ${n} personne${s}.`
    case "mark_left_early": return `${n} personne${s} marquée${s} partie${s} avant la fin.`
    case "undo_left_early": return `Départ annulé pour ${n} personne${s}.`
  }
}

/**
 * The sentence shown after a bulk attendance action (#1598). It counts the rows the server really
 * changed, says how many selected rows were left alone, and names « un autre appareil » only when
 * every one of them was already in a recorded state. A row that moved to another shift or no longer
 * exists is not « already marked »: the organiser is asked to reload instead, since the list keeps
 * showing it until then.
 *
 * `requested` is the number of rows sent; a row missing from `rows` counts as already recorded.
 */
export function bulkAttendanceMessage(transition: AttendanceTransition, requested: number, rows: BulkAttendanceRow[]): string {
  const changed = rows.filter((r) => r.changed).length
  const unchanged = Math.max(0, requested - changed)
  const elsewhere = rows.some((r) => !r.changed && (r.moved || r.gone))
  const s = pluralSuffix(unchanged)

  if (changed === 0) {
    if (!elsewhere) {
      return unchanged > 1
        ? "Rien n'a changé : ces personnes ont déjà été marquées sur un autre appareil."
        : "Rien n'a changé : cette personne a déjà été marquée sur un autre appareil."
    }
    return unchanged > 1
      ? "Rien n'a changé : ces inscriptions ont été modifiées entre-temps. Rechargez la page pour voir leur état actuel."
      : "Rien n'a changé : cette inscription a été modifiée entre-temps. Rechargez la page pour voir son état actuel."
  }

  const done = doneSentence(transition, changed)
  if (unchanged === 0) return done
  const others = `${unchanged} autre${s} personne${s} non modifiée${s}`
  if (!elsewhere) return `${done} ${others} : déjà marquée${s} sur un autre appareil.`
  return `${done} ${others} : inscription${s} modifiée${s} entre-temps. Rechargez la page pour voir ${unchanged > 1 ? "leur" : "son"} état actuel.`
}
