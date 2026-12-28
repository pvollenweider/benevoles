// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

/**
 * Invitations: a member invited to an event, an admin invited to an organization.
 */

import { inviteLead, inviteTeam, registrantWordOf } from "../../registrant-word"
import type { NotificationPayload } from "../types"
import { eventPublicUrl } from "@/lib/urls"
import { docUrl, escapeHtml, btn, wrap, type RenderedEmail } from "./shared"
import { SECTION_DOC_LINKS } from "@/lib/help-links"
import { siteName } from "@/lib/site"

// ── Invitation d'un membre ───────────────────────────────────────────────────

export function renderMemberInvite(p: NotificationPayload): RenderedEmail {
  const {
    memberName,
    organizationName,
    registrantWord,
    eventTitle,
    eventDate,
    eventLocation,
    orgSlug,
    eventSlug,
    message,
    token,
  } = p.data as {
    memberName: string
    organizationName: string
    /** Missing in an email queued before #1919: the default word. */
    registrantWord?: string
    eventTitle: string
    eventDate: string
    eventLocation: string | null
    orgSlug: string
    eventSlug: string
    message: string | null
    token: string
  }
  // Built with URL/searchParams, not string concatenation (#558): eventPublicUrl already carries
  // a query string in local dev (`?org=`, no subdomains), and `${url}?token=` there produced a
  // second `?`, which URLSearchParams reads as part of the first param's value — the token was
  // silently never found. searchParams.set merges into whichever query string is already there.
  const inviteUrlObj = new URL(eventPublicUrl(orgSlug, eventSlug))
  inviteUrlObj.searchParams.set("token", token)
  const inviteUrl = inviteUrlObj.toString()
  // Second explicit action (#558): opens the same event page, where a confirmation step asks
  // again before anything is recorded — a mail client scanning this link never answers by itself.
  const declineUrlObj = new URL(inviteUrl)
  declineUrlObj.searchParams.set("decline", "1")
  const declineUrl = declineUrlObj.toString()
  const firstName = memberName.split(" ")[0]
  const word = registrantWordOf(registrantWord)
  // How signing up works (#1096): the guide's page, a text link under the button.
  const guideUrl = docUrl(SECTION_DOC_LINKS.benevole.signUp)
  const guideLabel = "Comment s'inscrire, pas à pas"
  const subject = `[${organizationName}] On a besoin de toi — ${eventTitle} 🙌`

  const text = [
    `Hello ${firstName} !`,
    ``,
    `${inviteLead(word)} ${eventTitle} !`,
    message ? `\n${message}\n` : ``,
    `📅 ${eventDate}`,
    eventLocation ? `📍 ${eventLocation}` : ``,
    ``,
    `Consulte les missions disponibles et inscris-toi ici :`,
    inviteUrl,
    ``,
    `${guideLabel} :`,
    guideUrl,
    ``,
    `Tu ne peux pas participer cette fois ? Indiquer que je ne suis pas disponible :`,
    declineUrl,
    ``,
    `Un grand merci d'avance, une grosse bise et à très vite !`,
    `L'équipe ${organizationName}`,
  ].filter(Boolean).join("\n")

  const preheader = `Tu es invité·e par ${organizationName} à rejoindre ${inviteTeam(word)} : inscris-toi en un clic.`
  const html = wrap(`
    <h2 style="margin:0 0 0.25em">Hello ${escapeHtml(firstName)} ! 👋</h2>
    <p style="margin:0 0 1em;color:#555">${inviteLead(word)} <strong>${escapeHtml(eventTitle)}</strong> !</p>
    ${message ? `<div style="background:#f3f4f6;padding:14px;border-radius:10px;white-space:pre-wrap;margin-bottom:1em">${escapeHtml(message)}</div>` : ""}
    <p style="color:#555">📅 ${escapeHtml(eventDate)}${eventLocation ? `<br>📍 ${escapeHtml(eventLocation)}` : ""}</p>
    <p style="margin-top:1.5em">${btn(inviteUrl, "Voir les missions et m'inscrire")}</p>
    <p style="color:#555;font-size:0.9em"><a href="${guideUrl}" style="color:#1d4ed8;text-decoration:underline">${guideLabel}</a></p>
    <p style="color:#666;font-size:0.85em;margin-top:2em">Un grand merci d'avance, une grosse bise et à très vite !<br><strong>${escapeHtml(organizationName)}</strong></p>
    <p style="color:#666;font-size:0.8em">Tu ne peux pas participer cette fois ? <a href="${declineUrl}" style="color:#2563eb">Indiquer que je ne suis pas disponible</a>.</p>
  `, preheader)

  return { subject, html, text }
}

// ── Invitation d'un admin ────────────────────────────────────────────────────

export function renderAdminInvite(p: NotificationPayload): RenderedEmail {  const d = p.data as {
    adminName: string
    organizationName: string
    inviteUrl: string
  }
  const subject = `Invitation à rejoindre ${d.organizationName} sur ${siteName()}`

  const text = [
    `Bonjour ${d.adminName},`,
    ``,
    `Nous vous invitons à rejoindre ${d.organizationName} en tant qu'organisatrice ou organisateur sur ${siteName()}.`,
    ``,
    `Créez votre compte en cliquant sur ce lien (valable 7 jours) :`,
    d.inviteUrl,
  ].join("\n")

  const html = wrap(`
    <h2 style="margin:0 0 0.5em">Bonjour ${escapeHtml(d.adminName)},</h2>
    <p>Nous vous invitons à rejoindre <strong>${escapeHtml(d.organizationName)}</strong> en tant qu'organisatrice ou organisateur sur ${escapeHtml(siteName())}.</p>
    <p style="margin-top:1.5em">${btn(d.inviteUrl, "Créer mon compte")}</p>
    <p style="color:#666;font-size:0.85em;margin-top:2em">Ce lien est valable 7 jours. Si vous n'attendiez pas cette invitation, ignorez cet email.</p>
  `, `Créez votre compte en un clic — lien valable 7 jours.`)

  return { subject, html, text }
}

// ── Invitation à un accès accueil, limité à un événement (#1142) ─────────────

export function renderFrontDeskInvite(p: NotificationPayload): RenderedEmail {
  const d = p.data as {
    adminName: string
    organizationName: string
    eventTitle: string
    /** « du 12 au 14 juin 2026 » or « le 14 juin 2026 », in the organisation's calendar. */
    eventDates: string
    /** « 14 juin 2026 »: the event's last day. */
    untilLabel: string
    inviterName: string
    inviteUrl: string
  }
  const subject = `${d.organizationName} : votre accès accueil pour ${d.eventTitle}`
  const allows = "Il vous permet de marquer les présences le jour de l'événement et de voir le nom et le téléphone des bénévoles attendus."
  const until = `Il est valable jusqu'à la fin de l'événement, le ${d.untilLabel} inclus.`
  const only = "Aucune autre partie de l'espace de l'organisation ne vous est ouverte : vous ne verrez ni ses autres événements, ni ses membres, ni ses réglages."

  const text = [
    `Bonjour ${d.adminName},`,
    ``,
    `${d.inviterName} vous invite à un accès accueil pour ${d.eventTitle}, ${d.eventDates}, sur ${siteName()}.`,
    ``,
    allows,
    until,
    ``,
    `Pour l'activer, choisissez votre mot de passe avec ce lien (valable 7 jours) :`,
    d.inviteUrl,
    ``,
    only,
  ].join("\n")

  const html = wrap(`
    <h2 style="margin:0 0 0.5em">Bonjour ${escapeHtml(d.adminName)},</h2>
    <p><strong>${escapeHtml(d.inviterName)}</strong> vous invite à un accès accueil pour <strong>${escapeHtml(d.eventTitle)}</strong>, ${escapeHtml(d.eventDates)}, sur ${escapeHtml(siteName())}.</p>
    <p>${escapeHtml(allows)}</p>
    <p>${escapeHtml(until)}</p>
    <p style="margin-top:1.5em">${btn(d.inviteUrl, "Choisir mon mot de passe")}</p>
    <p style="color:#666;font-size:0.85em;margin-top:2em">Ce lien est valable 7 jours. Si vous n'attendiez pas cette invitation, ignorez cet email.</p>
    <p>${escapeHtml(only)}</p>
  `, `Votre accès accueil pour ${d.eventTitle}, ${d.eventDates} — lien valable 7 jours.`)

  return { subject, html, text }
}
