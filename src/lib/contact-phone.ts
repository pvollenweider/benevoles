// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

/**
 * The phone number to show admins and sector leaders for a registration: the one given on the
 * public form for this very registration first (Registration.phone), else the volunteer
 * profile's. The profile isn't updated from an unverified public submission (#285), so a phone
 * required by the event (Event.requirePhone) only lives on the registration for an
 * already-known volunteer.
 */
export function contactPhone(reg: { phone?: string | null; volunteer: { phone: string | null } }): string | null {
  return reg.phone?.trim() || reg.volunteer.phone?.trim() || null
}

/** What a person reads next to a number, so that the origin is in words, never only in a colour. */
export const PHONE_NOTE_SIGNUP = "Numéro indiqué lors de l\u2019inscription (non vérifié)"
export const PHONE_NOTE_PROFILE = "Numéro de la fiche membre"

export type ContactPhoneLine = { phone: string; note: string | null }

/** Digits only, and the last nine when there are enough: « +41 79 … » and « 079 … » are one number. */
function comparable(phone: string): string {
  const digits = phone.replace(/\D/g, "")
  return digits.length >= 9 ? digits.slice(-9) : digits
}

/**
 * The numbers to show for a registration, each with a note on where it comes from. The first line
 * is the number `contactPhone` returns, so the first thing an organiser reads does not change.
 *
 * A registration keeps no proof of who owns the email, and the profile is never overwritten from an
 * unproven sign-up (#285), yet the sign-up number shows first (#298). Anyone who knows a volunteer's
 * email can type any number there. So a number from the public form is flagged « non vérifié »
 * unless the profile holds the same one, and the profile's number is shown beside it when the two
 * differ: an organiser can then tell a changed number from a wrong one. A number an organiser typed,
 * or the profile's own, needs no note.
 */
export function contactPhoneLines(reg: {
  phone?: string | null
  source?: string | null
  volunteer: { phone: string | null }
}): ContactPhoneLine[] {
  const own = reg.phone?.trim() || null
  const profile = reg.volunteer.phone?.trim() || null
  if (!own) return profile ? [{ phone: profile, note: null }] : []
  if (reg.source === "admin_manual") return [{ phone: own, note: null }]
  if (profile && comparable(profile) === comparable(own)) return [{ phone: own, note: null }]
  const lines: ContactPhoneLine[] = [{ phone: own, note: PHONE_NOTE_SIGNUP }]
  if (profile) lines.push({ phone: profile, note: PHONE_NOTE_PROFILE })
  return lines
}
