// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

/**
 * What the success page says after a sign-up: a confirmed place, the waitlist, or a request on a
 * « Sur validation » shift (#484), which is not a place and must never read like one.
 */

export type SignupOutcome = {
  waitlist: boolean
  /** Shifts on a waiting list in a sign-up that also got places or requests (`waitlist` is false then). */
  waitlisted: number
  requested: number
  active: number
  /** The event asks for the address to be proven before the places become firm (#1253). */
  emailConfirmation: boolean
  /** Held places and waitlist intents of that pending request, and its deadline. */
  held: number
  waiting: number
  expiresAt: string | null
  timeZone: string | null
}

export function readOutcome(params: { get(name: string): string | null }): SignupOutcome {
  const n = (v: string | null) => (v && /^\d+$/.test(v) ? Number(v) : 0)
  return {
    waitlist: params.get("waitlist") === "1",
    waitlisted: n(params.get("waitlisted")),
    requested: n(params.get("requested")),
    active: n(params.get("active")),
    emailConfirmation: params.get("confirm") === "1",
    held: n(params.get("held")),
    waiting: n(params.get("waiting")),
    expiresAt: params.get("expires"),
    timeZone: params.get("tz"),
  }
}

/** Which heading of the catalogue (`signupSuccess.heading`) says the outcome. */
export function outcomeHeading(o: SignupOutcome): "checkEmails" | "waitlist" | "requested" | "confirmed" {
  if (o.emailConfirmation) return "checkEmails"
  if (o.waitlist) return "waitlist"
  return o.requested > 0 && o.active === 0 ? "requested" : "confirmed"
}

/**
 * Which request notice (`signupSuccess.request`), or null when nothing waits for the organizer's
 * decision. « some » when other shifts are beside the requests (places, or a waiting list): « un de
 * tes créneaux », never « ce créneau ».
 */
export function requestNotice(o: SignupOutcome): "all" | "some" | null {
  if (o.requested === 0) return null
  return o.active > 0 || o.waitlisted > 0 ? "some" : "all"
}

/**
 * Whether to say that part of the sign-up is only a waiting list (`signupSuccess.waitlisted`). When
 * every shift is on a waiting list the whole page is about it (heading and « Comment ça marche »), so
 * nothing is added. Without it, « Inscription confirmée ! » read as if every chosen shift were a place.
 */
export const showsWaitlistNotice = (o: SignupOutcome): boolean => !o.waitlist && o.waitlisted > 0
