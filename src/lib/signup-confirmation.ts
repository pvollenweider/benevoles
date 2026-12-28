// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

/**
 * A public sign-up waiting for its email address to be proven (#1253). Pure: the delay, the state
 * shown by the link, and the words of the confirmation page and of the result page. Server code
 * (`src/lib/signup-confirmation-server.ts`) does the database work.
 */

import { TOO_MANY_ATTEMPTS, TOO_MANY_ATTEMPTS_TITLE, type TooManyAttemptsState } from "./too-many-attempts"

/** How long a provisional reservation stays, like a waitlist offer (#946). */
export const SIGNUP_CONFIRMATION_HOURS = 24

const HOUR = 60 * 60 * 1000

/**
 * When a reservation made at `now` expires: 24 h, but never beyond the first selected shift's
 * start. Unlike a waitlist offer there is no minimum lead: a shift starting in less than an hour
 * still reserves its places until it starts, so a volunteer reading the email at once can confirm.
 */
export function signupConfirmationExpiry(now: Date, firstShiftStart: Date): Date {
  return new Date(Math.min(now.getTime() + SIGNUP_CONFIRMATION_HOURS * HOUR, firstShiftStart.getTime()))
}

/** "jeudi 12 novembre à 18:00" in the organisation's time zone. */
export function confirmationDeadlineLabel(expiresAt: Date | string | null | undefined, timeZone: string): string | null {
  if (!expiresAt) return null
  const date = new Date(expiresAt)
  if (Number.isNaN(date.getTime())) return null
  const day = date.toLocaleDateString("fr-FR", { timeZone, weekday: "long", day: "numeric", month: "long" })
  const time = date.toLocaleTimeString("fr-FR", { timeZone, hour: "2-digit", minute: "2-digit" })
  return `${day} à ${time}`
}

/** What the sign-up answer says of a request waiting for its address to be proven. */
export type PendingConfirmationSummary = { expiresAt: Date; held: number; waiting: number }

/**
 * The summary of a request from where each selected shift would be placed and when it starts:
 * the deadline, the places held (a place or a request to approve) and the waitlist entries. It
 * depends only on the selection and on the shifts' own state, never on the registrations of the
 * address: the sign-up route computes it the same way whether the request is recorded or not.
 */
export function pendingConfirmationSummary(placements: readonly { status: string; startsAt: Date }[], now: Date): PendingConfirmationSummary {
  const firstStart = new Date(Math.min(...placements.map((p) => p.startsAt.getTime())))
  return {
    expiresAt: signupConfirmationExpiry(now, firstStart),
    held: placements.filter((p) => p.status === "active" || p.status === "requested").length,
    waiting: placements.filter((p) => p.status === "waiting").length,
  }
}

/**
 * The summary answered for a request that ends as a notice to the owner outside the transaction
 * (a duplicate key, attempts spent): computed like the others, from where the last attempt placed
 * each selected shift; if it stopped before placing them, from the selection with every shift
 * counted as held. The deadline depends only on `now` and the first start either way.
 */
export function noticeConfirmationSummary(placed: readonly { status: string; startsAt: Date }[] | null, selectionStarts: readonly Date[], now: Date): PendingConfirmationSummary {
  return pendingConfirmationSummary(placed ?? selectionStarts.map((startsAt) => ({ status: "active", startsAt })), now)
}

/**
 * The body answered to a sign-up without proof of the address on an event that confirms by email:
 * one shape, built here only, for a recorded request and for one that is not (the owner of the
 * address is then told by email).
 */
export function emailConfirmationAnswer(summary: PendingConfirmationSummary, timeZone: string) {
  return {
    success: true,
    editToken: null,
    linkSentByEmail: true,
    received: true,
    emailConfirmation: true,
    confirmationExpiresAt: summary.expiresAt.toISOString(),
    confirmationHeld: summary.held,
    confirmationWaiting: summary.waiting,
    confirmationTimeZone: timeZone,
  }
}

/**
 * What the email's link shows before its button (#1253). Reading it changes nothing: mail
 * scanners follow links and sometimes run scripts.
 *
 * - `pending`: the reservation stands until `expiresAt`, the button is shown;
 * - `confirmed`: already confirmed; the recorded result is shown again;
 * - `expired`: the deadline passed (the cron may not have freed the places yet);
 * - `replaced`: a newer request for the same address and event replaced this one;
 * - `cancelled`: the organisation cancelled every held place;
 * - `invalid`: unknown link, or nothing left to confirm (all places reassigned);
 * - `unavailable`: the organisation is deactivated or suspended (src/lib/org-lifecycle.ts).
 */
export type SignupConfirmationPageState = "pending" | "confirmed" | "expired" | "replaced" | "cancelled" | "invalid" | "unavailable"

export type SignupConfirmationRow = {
  confirmedAt: Date | null
  cancelledAt: Date | null
  cancelReason: string | null
  expiresAt: Date
}

export function signupConfirmationPageState(
  confirmation: SignupConfirmationRow | null,
  now: Date,
  orgOpen = true,
  provisionalStatuses: readonly string[] = [],
  waitlistShiftIds: readonly string[] = [],
): SignupConfirmationPageState {
  if (!confirmation) return "invalid"
  if (!orgOpen) return "unavailable"
  if (confirmation.confirmedAt) return "confirmed"
  if (confirmation.cancelledAt) return cancelledState(confirmation.cancelReason)
  if (confirmation.expiresAt.getTime() <= now.getTime()) return "expired"
  // A place confirmed by someone else meanwhile is no longer this request's: nothing left to
  // confirm, even before the deadline (an organiser may also have cancelled every held row).
  if (provisionalStatuses.every((s) => s !== "unconfirmed") && waitlistShiftIds.length === 0) return "invalid"
  return "pending"
}

/**
 * What a closed request says: replaced by a newer one, released by the expiration cron (which
 * closes it with the reason "expired": the volunteer must read « Lien expiré », not « annulée »),
 * or cancelled by the organisation.
 */
export function cancelledState(reason: string | null): "replaced" | "expired" | "cancelled" {
  return reason === "replaced" ? "replaced" : reason === "expired" ? "expired" : "cancelled"
}

/**
 * The page a 410 from the confirm route leads to (#1592), from its `code`: replaced, cancelled and
 * expired have their own view; « gone » (the places were taken meanwhile, nothing left to confirm)
 * is the view the page shows when it is opened again in that case, « Ce lien ne fonctionne plus ».
 * An unknown code keeps the former default, « expiré ».
 */
export function confirmRefusedState(code: unknown): "replaced" | "cancelled" | "invalid" | "expired" {
  if (code === "replaced") return "replaced"
  if (code === "cancelled") return "cancelled"
  if (code === "gone") return "invalid"
  return "expired"
}

/** The decision of a confirmation click, before any write. */
export type SignupConfirmationDecision = "pending" | "confirmed" | "expired" | "replaced" | "cancelled" | "gone" | "invalid"

export function signupConfirmationDecision(
  confirmation: (SignupConfirmationRow & { id: string }) | null,
  now: Date,
  provisionalStatuses: readonly string[],
  waitlistShiftIds: readonly string[],
): SignupConfirmationDecision {
  if (!confirmation) return "invalid"
  if (confirmation.confirmedAt) return "confirmed"
  if (confirmation.cancelledAt) return cancelledState(confirmation.cancelReason)
  if (confirmation.expiresAt.getTime() <= now.getTime()) return "expired"
  if (provisionalStatuses.every((s) => s !== "unconfirmed") && waitlistShiftIds.length === 0) return "gone"
  return "pending"
}

/**
 * Who the request was made for, shown above the button while it waits (#1253). Confirming writes
 * this name and phone into the member's profile (the click proves the address), so the person
 * sees them before clicking: a request typed by someone else with their address is recognisable.
 */
export function confirmationIdentityLines(input: { firstName: string; lastName: string; phone: string | null }): string[] {
  const name = `${input.firstName} ${input.lastName}`.replace(/\s+/g, " ").trim()
  const phone = input.phone?.trim()
  return [name ? `Nom : ${name}` : null, phone ? `Téléphone : ${phone}` : null].filter((l): l is string => l !== null)
}

/** The browser tab title per state (WCAG 2.4.2): set by generateMetadata, then by the page. */
export const SIGNUP_CONFIRMATION_PAGE_TITLES: Record<SignupConfirmationPageState | TooManyAttemptsState, string> = {
  pending: "Confirme ton inscription",
  confirmed: "Inscription confirmée",
  expired: "Lien expiré",
  replaced: "Demande remplacée",
  cancelled: "Demande annulée",
  invalid: "Ce lien ne fonctionne plus",
  unavailable: "Espace indisponible",
  [TOO_MANY_ATTEMPTS]: TOO_MANY_ATTEMPTS_TITLE,
}

/** What the result page says after a sign-up waiting for its email confirmation (#1253). */
export function confirmationRequestNotice(input: { held: number; waiting: number; deadline: string | null }): { heading: string; text: string; deadline: string | null; waitlist: string | null } {
  const held = Math.max(0, input.held)
  const waiting = Math.max(0, input.waiting)
  return {
    heading: "Vérifie tes emails",
    text: "Nous t'avons envoyé un email pour confirmer ton inscription. Ouvre-le et clique sur « Confirmer mon inscription » : c'est ce clic qui enregistre tes créneaux.",
    deadline: held > 0 && input.deadline ? `Tes places sont réservées jusqu'au ${input.deadline}. Passé ce délai, elles redeviendront disponibles.` : null,
    waitlist: waiting > 0
      ? held > 0
        ? "Les créneaux complets ne réservent rien avant ta confirmation : tu entreras en liste d'attente à ce moment-là."
        : "Aucune place n'est réservée pour l'instant : les créneaux choisis sont complets, tu entreras en liste d'attente au moment de ta confirmation."
      : null,
  }
}
