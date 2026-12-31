import type { AttendanceTransition } from "./attendance-state"
import type { useTranslations } from "next-intl"

/** One row of the bulk answer, as far as the sentence needs it. */
export type BulkAttendanceRow = { changed: boolean; moved?: boolean; gone?: boolean }

type Texts = ReturnType<typeof useTranslations<"registrationList">>

/**
 * The sentence shown after a bulk attendance action (#1598). It counts the rows the server really
 * changed, says how many selected rows were left alone, and names « un autre appareil » only when
 * every one of them was already in a recorded state. A row that moved to another shift or no longer
 * exists is not « already marked »: the organiser is asked to reload instead, since the list keeps
 * showing it until then.
 *
 * `requested` is the number of rows sent; a row missing from `rows` counts as already recorded.
 */
export function bulkAttendanceMessage(t: Texts, transition: AttendanceTransition, requested: number, rows: BulkAttendanceRow[]): string {
  const changed = rows.filter((r) => r.changed).length
  const unchanged = Math.max(0, requested - changed)
  const why = rows.some((r) => !r.changed && (r.moved || r.gone)) ? "modified" : "marked"
  if (changed === 0) return t(`bulkSaid.none.${why}`, { count: unchanged })
  const done = t(`bulkSaid.done.${transition}`, { count: changed })
  return unchanged === 0 ? done : `${done} ${t(`bulkSaid.others.${why}`, { count: unchanged })}`
}
