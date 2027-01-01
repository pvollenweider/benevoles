// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { recipientLanguage } from "@/lib/recipient-language"
import nodemailer from "nodemailer"
import { prisma } from "../../prisma"
import { env } from "@/lib/env"
import type { NotificationPayload, Send } from "../types"
import { render, type EmailBrand } from "../templates"
import { ORG_LOGO_SELECT, orgLogoOf } from "@/lib/org-logo"
import { orgBaseUrl } from "@/lib/urls"
import { classifySmtpOutcome, type SmtpErrorLike, type SmtpInfoLike } from "../smtp-outcome"
import { recordDeliveryOutcomes, isRecordedKind } from "../delivery-outcomes"
import { directMessageId, directMessageRef } from "../outbox-message-id"
import { isRecipientAddressRejection } from "../recipient-rejection"
import { encodeOutcomeReason } from "@/lib/outbox-view"
import { siteDomain, siteName } from "@/lib/site"
import { withReadBeforeShiftPages } from "@/lib/read-before-shift-data"

/**
 * Outcome when no SMTP server is configured. Outside production (dev, tests) the message is printed
 * to the console so it can be read. In production that would log a recipient and a body that may
 * hold a personal link, and report a success for an email that never left: the send fails instead,
 * with a reason free of personal data, so the outbox retries it and alerts when it gives up.
 * Decision (#598): nothing was ever submitted to a relay, so this is `failed_temporary`, not a
 * permanent rejection — a later send, once SMTP_HOST is configured, must still be retried.
 */
export function missingSmtpOutcome(nodeEnv: string | undefined): { ok: true } | { ok: false; reason: string } {
  if (nodeEnv === "production") return { ok: false, reason: "SMTP_HOST manquant : email non envoyé." }
  return { ok: true }
}

/**
 * Masks the token of a personal link before a body is printed to the console (#598, #1429 lot B):
 * the development fallback has no SMTP, and either segment opens the volunteer's page. Only the
 * token is replaced, so the rest of the URL stays readable while debugging.
 */
export function maskPersonalLinkTokens(text: string): string {
  return text
    .replace(/(\/mes-inscriptions\/)[^/?#\s]+/g, "$1…")
    .replace(/(\/my\/)[^/?#\s]+/g, "$1…")
}

function createTransport() {
  const { SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASSWORD, SMTP_SECURE } = process.env
  if (!SMTP_HOST) return null

  return nodemailer.createTransport({
    host: SMTP_HOST,
    port: Number(SMTP_PORT ?? 587),
    secure: SMTP_SECURE === "true",
    // Mailpit accepts unauth'd connections; nodemailer needs the auth
    // object to be omitted in that case.
    auth: SMTP_USER && SMTP_PASSWORD ? { user: SMTP_USER, pass: SMTP_PASSWORD } : undefined,
    // Hard fail fast when SMTP is unreachable so the route doesn't
    // hang for 30s+ per recipient on a misconfigured port.
    connectionTimeout: 5_000,
    greetingTimeout: 5_000,
    socketTimeout: 10_000,
  })
}

/**
 * Name, reply-to and logo (#300) of an organization, looked up per send; the outbox worker sends a
 * handful per run. The logo's metadata only, never its bytes: the email links to its image.
 */
async function orgEmailContext(organizationId: string): Promise<{ name: string | null; replyTo: string | null; brand: EmailBrand | null; languages: string[]; defaultLanguage: string | null }> {
  try {
    const org = await prisma.organization.findUnique({
      where: { id: organizationId },
      select: { name: true, slug: true, active: true, replyToEmail: true, languages: true, defaultLanguage: true, logo: ORG_LOGO_SELECT },
    })
    if (!org) return { name: null, replyTo: null, brand: null, languages: [], defaultLanguage: null }
    const logo = org.active ? orgLogoOf(organizationId, org.logo) : null
    return {
      name: org.name,
      replyTo: org.replyToEmail?.trim() || null,
      brand: logo ? { organizationName: org.name, logo, baseUrl: orgBaseUrl(org.slug) } : null,
      languages: org.languages,
      defaultLanguage: org.defaultLanguage,
    }
  } catch {
    return { name: null, replyTo: null, brand: null, languages: [], defaultLanguage: null }
  }
}

export const emailChannel: { send: Send } = {
  async send(payload: NotificationPayload) {
    const to = payload.recipient.email
    if (!to) {
      // Nothing to retry: no address will appear on this queued row. Permanent, so the outbox
      // stops at once instead of retrying MAX_ATTEMPTS times (rows queued before such payloads
      // were filtered out at enqueue time).
      return { ok: false as const, reason: "recipient has no email", permanent: true as const }
    }

    const org = payload.organizationId ? await orgEmailContext(payload.organizationId) : null
    // Pages attached to a shift's poste (#1324) are read now, not when the email was queued: a
    // page deleted since then leaves no dead link. A read failure never blocks the email.
    const prepared = await withReadBeforeShiftPages(payload).catch(() => payload)
    // Every email can name the association (templates/shared.ts, teamName), rows queued earlier too.
    const named = org?.name && !prepared.data.organizationName ? { ...prepared, data: { ...prepared.data, organizationName: org.name } } : prepared
    // A failed look-up never holds an email back: it leaves in French.
    const locale = await recipientLanguage(payload, org ?? undefined).catch(() => undefined)
    const { subject, html, text } = render({ ...named, locale }, org?.brand)
    const from = env.EMAIL_FROM ?? `${siteName()} <notifications@${siteDomain()}>`
    // The organization's own reply-to when it set one (#381), else the platform's.
    const replyTo = org?.replyTo ?? env.EMAIL_REPLY_TO ?? undefined
    const transport = createTransport()

    // The outbox sets `messageId` (stable per row); a direct send with recorded outcomes gets its
    // own random reference instead, so a later deferred bounce can find its rows. A kind
    // that records nothing gets neither: there would be no row to match the notice against.
    const messageRef = !payload.messageId && isRecordedKind(payload.kind) ? directMessageRef() : null
    const messageId = payload.messageId ?? (messageRef ? directMessageId(messageRef) : undefined)
    const recordCtx = { kind: payload.kind, organizationId: payload.organizationId, volunteerId: payload.volunteerId, outboxId: payload.outboxId, messageRef }

    if (!transport) {
      const outcome = missingSmtpOutcome(process.env.NODE_ENV)
      if (!outcome.ok) {
        console.error(`[notif:email] ${payload.kind} failed: code=SMTP_HOST_MISSING category=failed_temporary`)
        const classified = [{ recipient: to, outcome: "failed_temporary" as const, reason: "other" as const, responseCode: null, enhancedStatus: null }]
        // Nothing was submitted, so there is no Message-ID to correlate a later notice with.
        await recordDeliveryOutcomes({ ...recordCtx, messageRef: null }, classified)
        return { ok: false as const, reason: encodeOutcomeReason(classified[0]) }
      }
      console.log(`[notif:email→${to}] ${subject}`)
      console.log(`[notif:body]\n${maskPersonalLinkTokens(text)}\n`)
      return outcome
    }

    try {
      const info = await transport.sendMail({ from, to, subject, html, text, replyTo, ...(messageId ? { messageId } : {}) })
      const [classified] = classifySmtpOutcome([to], { info: info as SmtpInfoLike })
      await recordDeliveryOutcomes(recordCtx, [classified])
      if (classified.outcome !== "accepted_by_relay") {
        // Nodemailer only resolves like this when *some* recipient was accepted; with a single
        // `to` that can't happen, but stay honest about what was actually proven.
        console.error(`[notif:email] ${payload.kind} partial: code=${classified.responseCode ?? "-"} category=${classified.outcome}`)
        const permanent = classified.outcome === "rejected_permanent"
        const recipientRejected = permanent && isRecipientAddressRejection({ rejectedErrors: info.rejectedErrors as SmtpErrorLike[] | undefined }, to)
        return { ok: false as const, reason: encodeOutcomeReason(classified), permanent, ...(recipientRejected ? { recipientRejected: true as const } : {}) }
      }
      return { ok: true as const }
    } catch (err) {
      const errLike = toSmtpErrorLike(err)
      const [classified] = classifySmtpOutcome([to], { error: errLike })
      await recordDeliveryOutcomes(recordCtx, [classified])
      // Code, category and kind only — never the recipient or the raw server reply (#598).
      console.error(`[notif:email] ${payload.kind} failed: code=${errLike.code ?? classified.responseCode ?? "-"} category=${classified.outcome}`)
      const permanent = classified.outcome === "rejected_permanent"
      // A mailbox or domain that doesn't exist (5.1.x): the outbox still fails the row, but doesn't
      // report it to Sentry (a member's wrong address, not an application error).
      const recipientRejected = permanent && isRecipientAddressRejection(errLike, to)
      return { ok: false as const, reason: encodeOutcomeReason(classified), permanent, ...(recipientRejected ? { recipientRejected: true as const } : {}) }
    }
  },
}

/** Structural view of whatever `sendMail` rejected with — an Error with Nodemailer's extra fields. */
function toSmtpErrorLike(err: unknown): SmtpErrorLike {
  if (err && typeof err === "object") {
    const e = err as Record<string, unknown>
    return {
      code: typeof e.code === "string" ? e.code : undefined,
      command: typeof e.command === "string" ? e.command : undefined,
      response: typeof e.response === "string" ? e.response : undefined,
      responseCode: typeof e.responseCode === "number" ? e.responseCode : undefined,
      recipient: typeof e.recipient === "string" ? e.recipient : undefined,
      rejected: Array.isArray(e.rejected) ? (e.rejected as string[]) : undefined,
      rejectedErrors: Array.isArray(e.rejectedErrors) ? (e.rejectedErrors as SmtpErrorLike[]) : undefined,
      message: err instanceof Error ? err.message : undefined,
    }
  }
  return { message: String(err) }
}
