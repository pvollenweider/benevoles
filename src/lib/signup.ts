// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { z } from "zod"
import { signupSourceFields } from "@/lib/signup-source"
import { siteRequest } from "@/lib/site-texts"
import { trimChars } from "@/lib/trim-chars"

/**
 * Self-service sign-up (#810, part 4b). Pure rules, shared by the form, the API routes and tests.
 *
 * The flow: the form (/inscription) creates a SignupRequest and emails a confirmation link; the
 * link opens a page with a « Confirmer » button (a link never acts by itself: mail scanners open
 * links); confirming creates the organisation **awaiting validation** (both grants null,
 * src/lib/org-approval.ts) and its owner account, inactive until the password is chosen on the
 * existing account activation page. The operator then validates (part 4c).
 *
 * Abuse: no CAPTCHA (accessibility, privacy). A hidden field (honeypot), a minimum fill time, the
 * request limits of the route (per IP), and the email limits (per recipient, global cap on
 * confirmation emails, src/lib/notifications/send-limits.ts). The answer is always the same,
 * so the form never tells whether an address is already known.
 */

export const SIGNUP_LINK_HOURS = 24
/** Below this, the form was filled by a script. */
export const SIGNUP_MIN_FILL_MS = 3000

/**
 * A name typed on a public form must not carry a link, an address or a line break: it is shown
 * to the operator and in the space, and must never become a way to pass a message or a link.
 */
const LINKISH = /(https?:\/\/|www\.|@|[\r\n]|\.(com|net|org|ch|fr|io|ru|xyz|info|biz)\b)/i
/** The refusals, in the language of the form: read when they are said, never when the file loads. */
export const noLinkMessage = () => siteRequest("noLink")

/** « Votre association et votre besoin »: a few sentences, read by the operator before validating. */
export const SIGNUP_DESCRIPTION_MIN = 20
export const SIGNUP_DESCRIPTION_MAX = 1000
export const descriptionShortMessage = () => siteRequest("description.short", { min: SIGNUP_DESCRIPTION_MIN })
export const descriptionLongMessage = () => siteRequest("description.long", { max: SIGNUP_DESCRIPTION_MAX })

export const signupSchema = z.object({
  organizationName: z.string().trim().min(2, { error: () => siteRequest("organisation.short") }).max(100, { error: () => siteRequest("organisation.long") }).refine((v) => !LINKISH.test(v), { error: noLinkMessage }),
  contactName: z.string().trim().min(2, { error: () => siteRequest("name.short") }).max(100, { error: () => siteRequest("name.long") }).refine((v) => !LINKISH.test(v), { error: noLinkMessage }),
  email: z.string().trim().toLowerCase().email({ error: () => siteRequest("email.invalid") }).max(200),
  // Free text: links and line breaks allowed (a website helps the validation). It is never put in
  // an email, only shown as plain text in the super admin space, and shortened by plainLabel in
  // the operator alert.
  description: z.string({ error: descriptionShortMessage }).trim().min(SIGNUP_DESCRIPTION_MIN, { error: descriptionShortMessage }).max(SIGNUP_DESCRIPTION_MAX, { error: descriptionLongMessage }),
  // « Comment avez-vous connu … ? » (#1094): optional, an empty choice changes nothing.
  ...signupSourceFields,
  /** Honeypot: hidden from people, filled by naive scripts. */
  website: z.string().optional(),
  /** When the form was shown (ms since epoch), set by the page. */
  startedAt: z.number().int().optional(),
})

export type SignupInput = z.infer<typeof signupSchema>

/** Whether the submission looks automated: honeypot filled, or filled faster than a person can. */
export function looksAutomated(input: Pick<SignupInput, "website" | "startedAt">, now: number): boolean {
  if (input.website && input.website.trim() !== "") return true
  if (input.startedAt === undefined) return true
  return now - input.startedAt < SIGNUP_MIN_FILL_MS
}

/**
 * The server configuration's part of the sign-up switch: `SIGNUP=off` closes it. Open by default.
 * The operator's switch in the super admin space is added by src/lib/signup-switch.ts
 * (`isSignupOpen`), which every caller uses.
 */
export function signupOpen(env: Record<string, string | undefined> = process.env): boolean {
  return (env.SIGNUP ?? "").trim().toLowerCase() !== "off"
}

/** The one answer of the form, whatever happened (sent, already known, automated). */
export const signupAcceptedMessage = () => siteRequest("done.text")

/** The answer when sign-up is closed (#760: the instance's contact address, if it has one). */
export function signupClosedMessage(contact: string | null): string {
  return contact ? siteRequest("closedContact", { contact }) : siteRequest("closed")
}

/** A request can be confirmed once, before it expires. */
export function confirmable(req: { expiresAt: Date; confirmedAt: Date | null } | null, now: Date): "ok" | "unknown" | "expired" | "used" {
  if (!req) return "unknown"
  if (req.confirmedAt) return "used"
  if (req.expiresAt.getTime() <= now.getTime()) return "expired"
  return "ok"
}

/** An organisation's subdomain from its name: lowercase ASCII, dashes, 60 characters at most, never starting or ending with a dash. */
export function slugify(name: string): string {
  const dashed = name
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .slice(0, 60)
  return trimChars(dashed, "-")
}

/** The operator alert of a new space: its name and the start of its description, one line each. */
export function signupAlertMessage(name: string, description: string | null): string {
  const line = `${plainLabel(name)} a créé son espace et attend une validation.`
  return description ? `${line}\n« ${plainLabel(description)} »` : line
}

/** Typed text shown in an operator alert: one line, no link-like part, 80 characters at most. */
export function plainLabel(text: string): string {
  const flat = text.replace(/[\r\n\t]+/g, " ").replace(/https?:\/\/\S+|www\.\S+/gi, "[lien retiré]").replace(/\s+/g, " ").trim()
  return flat.length > 80 ? `${flat.slice(0, 79)}…` : flat
}

