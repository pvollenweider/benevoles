// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { dateText } from "@/lib/dates"
import { audienceLabel, audienceSchema, type Audience } from "./targeted-message"

/**
 * How the « Messages » page shows the message drafts an assistant prepared (#1742, lot 4): the
 * list items, and for the draft opened in the form, its audience if it still exists in the event,
 * else the sentence that says it is gone (the form then chooses none). Pure: no Prisma, no clock.
 */

export type StoredDraft = { id: string; clientName: string; subject: string; message: string; audience: unknown; createdAt: Date; expiresAt: Date }
export type AudienceChoices = { roles: readonly string[]; shifts: readonly { id: string; name: string }[]; sectors: readonly { value: string; label: string }[] }

const GONE: Record<"shift" | "role" | "sector", string> = {
  shift: "Le créneau choisi par l'assistant n'existe plus dans cet événement : choisissez à qui écrire.",
  role: "Le poste choisi par l'assistant n'existe plus dans cet événement : choisissez à qui écrire.",
  sector: "Le secteur choisi par l'assistant n'existe plus dans cet événement : choisissez à qui écrire.",
}
const UNREADABLE = "Les destinataires de ce brouillon ne sont pas lisibles : choisissez à qui écrire."

/** The draft's audience if the event still offers it, else why not. */
export function draftAudience(raw: unknown, choices: AudienceChoices): { audience: Audience; gone: null } | { audience: null; gone: string } {
  const parsed = audienceSchema.safeParse(raw)
  if (!parsed.success) return { audience: null, gone: UNREADABLE }
  const a = parsed.data
  if (a.kind === "shift" && !choices.shifts.some((s) => s.id === a.shiftId)) return { audience: null, gone: GONE.shift }
  if (a.kind === "role" && !choices.roles.includes(a.roleName)) return { audience: null, gone: GONE.role }
  if (a.kind === "sector" && !choices.sectors.some((s) => s.value === a.sectorId)) return { audience: null, gone: GONE.sector }
  return { audience: a, gone: null }
}

/** « tous les bénévoles inscrits », « les bénévoles du créneau Bar — sam. 20 juin, 17:00-21:00 »…, or the gone sentence's subject. */
export function draftAudienceLabel(raw: unknown, choices: AudienceChoices): string {
  const { audience } = draftAudience(raw, choices)
  if (!audience) return "à choisir : la sélection de l'assistant n'existe plus"
  const shiftName = audience.kind === "shift" ? choices.shifts.find((s) => s.id === audience.shiftId)?.name : undefined
  const sectorName = audience.kind === "sector" ? choices.sectors.find((s) => s.value === audience.sectorId)?.label : undefined
  return audienceLabel(audience, shiftName, sectorName)
}

const created = (d: Date, timeZone: string) => dateText(d, "fr", { timeZone, day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })
const day = (d: Date, timeZone: string) => dateText(d, "fr", { timeZone, day: "numeric", month: "long" })

/** The items of « Brouillons préparés par un assistant », newest first as given. */
export function assistantDraftItems(drafts: readonly StoredDraft[], choices: AudienceChoices, timeZone: string, openId: string | null) {
  return drafts.map((d) => ({
    id: d.id,
    clientName: d.clientName,
    subject: d.subject,
    message: d.message,
    audienceLabel: draftAudienceLabel(d.audience, choices),
    created: created(d.createdAt, timeZone),
    expires: day(d.expiresAt, timeZone),
    open: d.id === openId,
  }))
}
