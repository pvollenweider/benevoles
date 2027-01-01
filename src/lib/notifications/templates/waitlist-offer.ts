// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

/** Waitlist: the offered place. Its texts are in the catalogue (messages/<language>/waitlist-offer.json). */

import { createTranslator } from "use-intl/core"
import { DEFAULT_LOCALE, frenchLang, isLocale } from "@/i18n/locales"
import { messagesFor } from "@/i18n/messages"
import type { NotificationPayload } from "../types"
import { clockTime } from "../../gantt-utils"
import { escapeHtml, btn, wrap, type RenderedEmail } from "./shared"

export function renderWaitlistOffered(p: NotificationPayload): RenderedEmail {
  const d = p.data as {
    volunteerName: string
    eventTitle: string
    shiftLabel: string
    shiftDate: string
    shiftStart: string
    shiftEnd: string
    confirmUrl: string
    expiresAt: string // human-readable
  }
  const locale = isLocale(p.locale) ? p.locale : DEFAULT_LOCALE
  const t = createTranslator({ locale, messages: messagesFor(locale), namespace: "waitlistOffer.email" })
  const frLang = frenchLang(locale)
  const firstName = d.volunteerName.split(" ")[0]
  const start = clockTime(d.shiftStart)
  const end = clockTime(d.shiftEnd)
  // In the HTML version, values are escaped before they enter the message; the message's own tags
  // are the only markup.
  const strong = (chunks: string) => `<strong>${chunks}</strong>`
  const own = (text: string) => (frLang ? `<span lang="${frLang}">${escapeHtml(text)}</span>` : escapeHtml(text))
  const text = [
    t("hello", { firstName }),
    ``,
    t("textIntro", { shiftLabel: d.shiftLabel, shiftDate: d.shiftDate, start, end }),
    ``,
    t("textConfirm", { expiresAt: d.expiresAt }),
    d.confirmUrl,
    ``,
    t("textAfter"),
  ].join("\n")
  const html = wrap(`
    <h2 style="margin:0 0 0.25em">${t("hello", { firstName: escapeHtml(firstName) })} 🎉</h2>
    <p style="color:#555;margin:0 0 1em">${t.markup("htmlIntro", { shiftLabel: own(d.shiftLabel), eventTitle: own(d.eventTitle), strong })}</p>
    <div style="background:#f9fafb;border-radius:10px;padding:14px 16px;line-height:2;margin-bottom:1.25em">
      <div>📅 ${escapeHtml(d.shiftDate)}</div>
      <div>🕐 ${escapeHtml(start)}–${escapeHtml(end)}</div>
    </div>
    <p style="margin-top:1.5em">${btn(d.confirmUrl, t("button"))}</p>
    <p style="color:#b91c1c;font-size:0.85em;margin-top:1em">⏱ ${t.markup("htmlExpires", { expiresAt: escapeHtml(d.expiresAt), strong })}</p>
  `, t("preheader", { expiresAt: d.expiresAt }), locale)
  return { subject: t("subject", { eventTitle: d.eventTitle }), html, text }
}
