// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

/**
 * Where a successful sign-up lands: `/<event>/success` with what the confirmation reads. Pure and
 * client-safe (no Prisma): the public event page imports it.
 *
 * The organisation of the page (`?org=`, where there is no organisation subdomain, e.g. locally)
 * always carries over: without it the confirmation of an organisation other than the default
 * one answers 404, although the sign-up went through.
 */
import { embedFlowParams } from "./embed"
import { setUpdatedParams, type SignupUpdates } from "./signup-updates"
import { outcomeHeading, readOutcome } from "./signup-outcome"
import { tokenOrNull } from "./token-path"
import type { SignupSeriesOutcome } from "./registration-series-copy"

export interface SignupResult {
  editToken?: string | null
  onWaitlist?: boolean
  /** How many of the shifts are on a waiting list; carried only when the sign-up got more than that. */
  waitlistShifts?: number | string | null
  requestedShifts?: number | string | null
  activeShifts?: number | string | null
  /** What a sign-up from the personal page updated (#1013), said by the confirmation. */
  updated?: SignupUpdates | null
  /** A request waiting for the address's confirmation (#1253). */
  emailConfirmation?: boolean
  confirmationHeld?: number | string | null
  confirmationWaiting?: number | string | null
  confirmationExpiresAt?: string | null
  confirmationTimeZone?: string | null
  /** « Venir chaque mardi » ticked (#1921): what became of it, said by the confirmation. */
  series?: SignupSeriesOutcome | null
}

export function successPath(eventSlug: string, result: SignupResult, current: URLSearchParams, embed: boolean): string {
  const params = new URLSearchParams()
  const org = current.get("org")
  if (org) params.set("org", org)
  if (result.editToken) params.set("token", result.editToken)
  if (result.onWaitlist) params.set("waitlist", "1")
  // A place or a request on some shifts, the waiting list on others: the page says which part is not a place.
  else if (Number(result.waitlistShifts) > 0) params.set("waitlisted", String(result.waitlistShifts))
  if (Number(result.requestedShifts) > 0) {
    params.set("requested", String(result.requestedShifts))
    params.set("active", String(result.activeShifts ?? 0))
  }
  setUpdatedParams(params, result.updated)
  // A pending request (#1253): the result page says an email was sent, and until when the places
  // are held. Not a secret: the link token stays in the email.
  if (result.emailConfirmation) {
    params.set("confirm", "1")
    if (Number(result.confirmationHeld) > 0) params.set("held", String(result.confirmationHeld))
    if (Number(result.confirmationWaiting) > 0) params.set("waiting", String(result.confirmationWaiting))
    if (result.confirmationExpiresAt) params.set("expires", result.confirmationExpiresAt)
    if (result.confirmationTimeZone) params.set("tz", result.confirmationTimeZone)
  }
  if (result.series !== undefined && result.series !== null) params.set("series", String(result.series))
  // Embedded (#948): the frame keeps its group link, organisation and `embed=1` on the confirmation.
  if (embed) embedFlowParams(current).forEach((value, key) => params.set(key, value))
  const query = params.toString()
  return `/${eventSlug}/success${query ? `?${query}` : ""}`
}

/**
 * The confirmation's way out (#1097): back to the event, never to the organisation's home only.
 * Embedded (#948), back to the schedule in the frame with its flow; otherwise the event page with
 * the organisation of the page (`?org=`, no subdomain), nothing else of the address (the token
 * stays out).
 */
export function successBackLink(eventSlug: string, current: URLSearchParams, embed: boolean): { href: string; label: "schedule" | "event" } {
  if (embed) return { href: `/${eventSlug}?${embedFlowParams(current)}`, label: "schedule" }
  const org = current.get("org")
  return { href: `/${eventSlug}${org ? `?${new URLSearchParams({ org })}` : ""}`, label: "event" }
}

/**
 * Whether the confirmation says the personal link is in the email (#1097): when the page has no
 * link of its own to show (a public sign-up without proof of the address, #285), and always in
 * the frame (#948). Not for a waiting list only: that email carries no personal link.
 */
export function showsPersonalLinkEmailNote(o: { hasToken: boolean; embed: boolean; waitlistOnly: boolean }): boolean {
  return !o.waitlistOnly && (o.embed || !o.hasToken)
}

/**
 * The heading of the confirmation page, from its address (#1707): the page's h1 and its tab title
 * are this one text (`signupSuccess.heading`), so a screen reader hears the outcome on arrival, not the site's name.
 * Without a personal link in the address (a public sign-up without proof of the address), the
 * heading stays the neutral one, or asks to check the emails when a confirmation is awaited: the page
 * can't say what happened, the server answers the same whether the sign-up was recorded or not
 * (AUTHZ-01). The emails say it.
 */
export function successHeading(params: { get(name: string): string | null }): { key: ReturnType<typeof outcomeHeading> | "received"; count: number } {
  const outcome = readOutcome(params)
  const proven = !!tokenOrNull(params.get("token")) || outcome.emailConfirmation
  return { key: proven ? outcomeHeading(outcome) : "received", count: outcome.requested }
}
