// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { createHmac } from "node:crypto"

/**
 * Block list of the self-service sign-up (#810, part 5). Three levels:
 * - an **email address**: targeted, rarely a problem;
 * - a **domain**: exceptional; a common mail provider asks for an explicit confirmation, since
 *   blocking it shuts out every legitimate person using it;
 * - an **IP address**: always temporary (shared addresses: a school, a café, a mobile operator),
 *   stored only as a keyed hash, never in clear.
 * Every entry has a reason. A blocked sign-up gets the same answer as any other and stores
 * nothing (src/app/api/public/signup/route.ts): the form never tells it was blocked.
 *
 * Pure (crypto only): validation, normalisation, matching.
 */

import { canonicalIp } from "./ip-address"
import { IP_DEFAULT_DAYS, IP_MAX_DAYS, REASON_MAX, REASON_MIN, type BlockKind } from "./signup-blocklist-limits"
import { looksLikeEmail } from "./email-format"

export { IP_DEFAULT_DAYS, IP_MAX_DAYS, REASON_MAX, REASON_MIN, type BlockKind }

/** Domains shared by many people: blocking one needs an explicit confirmation. */
export const COMMON_PROVIDERS: readonly string[] = [
  "gmail.com", "googlemail.com", "outlook.com", "hotmail.com", "hotmail.fr", "live.com", "live.fr", "msn.com",
  "yahoo.com", "yahoo.fr", "icloud.com", "me.com", "proton.me", "protonmail.com", "gmx.ch", "gmx.fr", "gmx.de", "gmx.net",
  "bluewin.ch", "orange.fr", "wanadoo.fr", "free.fr", "sfr.fr", "laposte.net", "hispeed.ch", "sunrise.ch",
]

const hmacIp = (text: string, secret: string) => createHmac("sha256", secret).update(text).digest("hex")

/**
 * An IP as a key: HMAC with the application secret, so a dump of the table yields no address. The
 * address is put in its canonical spelling first (SEC-002), so `2001:DB8::1` and
 * `2001:db8:0:0:0:0:0:1` are one entry.
 */
export function ipKey(ip: string, secret: string): string {
  return hmacIp(canonicalIp(ip) ?? ip.trim().toLowerCase(), secret)
}

/**
 * The keys a request's address can match: the canonical one, and the key an entry made before the
 * canonical spelling existed would carry (the raw lowercase text), so an old IPv6 block still applies.
 */
export function ipKeys(ip: string, secret: string): string[] {
  const legacy = hmacIp(ip.trim().toLowerCase(), secret)
  const canonical = ipKey(ip, secret)
  return canonical === legacy ? [canonical] : [canonical, legacy]
}

/** The last characters of an IP, for the super admin's list (never the whole address). */
export function ipLabel(ip: string): string {
  const t = ip.trim()
  return `IP …${t.slice(-4)}`
}

const DOMAIN = /^(?=.{3,253}$)([a-z0-9-]+\.)+[a-z]{2,}$/
const IPV4 = /^(25[0-5]|2[0-4]\d|1?\d?\d)(\.(25[0-5]|2[0-4]\d|1?\d?\d)){3}$/
const IPV6 = /^[0-9a-f:]{2,39}$/i

export type BlockInput = { kind: unknown; value: unknown; reason: unknown; days?: unknown; confirmCommonProvider?: unknown }

export type NewBlock = { kind: BlockKind; value: string; label: string; reason: string; expiresAt: Date | null }

export type BlockValidation = { ok: true; block: NewBlock } | { ok: false; error: string; field: "kind" | "value" | "reason" | "days"; needsConfirmation?: true }

/** Checks and normalises a new entry; the IP is turned into its key here. */
export function validateBlock(input: BlockInput, secret: string, now: Date = new Date()): BlockValidation {
  const kind = input.kind
  if (kind !== "email" && kind !== "domain" && kind !== "ip") return { ok: false, error: "Choisissez ce qui est bloqué : une adresse, un domaine ou une adresse IP.", field: "kind" }
  const raw = typeof input.value === "string" ? input.value.trim().toLowerCase() : ""
  const reason = typeof input.reason === "string" ? input.reason.trim() : ""
  if (reason.length < REASON_MIN || reason.length > REASON_MAX) return { ok: false, error: `Indiquez la raison du blocage (${REASON_MIN} à ${REASON_MAX} caractères).`, field: "reason" }

  if (kind === "email") {
    if (!looksLikeEmail(raw)) return { ok: false, error: "Indiquez une adresse email complète, par exemple nom@exemple.org.", field: "value" }
    return { ok: true, block: { kind, value: raw, label: raw, reason, expiresAt: null } }
  }
  if (kind === "domain") {
    const domain = raw.replace(/^@/, "")
    if (!DOMAIN.test(domain)) return { ok: false, error: "Indiquez un nom de domaine, par exemple exemple.org.", field: "value" }
    if (COMMON_PROVIDERS.includes(domain) && input.confirmCommonProvider !== true) {
      return { ok: false, error: `${domain} est utilisé par beaucoup de personnes : le bloquer empêche toutes de s'inscrire. Cochez la confirmation pour le bloquer quand même.`, field: "value", needsConfirmation: true }
    }
    return { ok: true, block: { kind, value: domain, label: domain, reason, expiresAt: null } }
  }
  if (!IPV4.test(raw) && !(raw.includes(":") && IPV6.test(raw))) return { ok: false, error: "Indiquez une adresse IP, par exemple 203.0.113.7.", field: "value" }
  const days = input.days === undefined || input.days === "" ? IP_DEFAULT_DAYS : Number(input.days)
  if (!Number.isInteger(days) || days < 1 || days > IP_MAX_DAYS) return { ok: false, error: `Une adresse IP se bloque de 1 à ${IP_MAX_DAYS} jours.`, field: "days" }
  return { ok: true, block: { kind, value: ipKey(raw, secret), label: ipLabel(raw), reason, expiresAt: new Date(now.getTime() + days * 24 * 60 * 60 * 1000) } }
}

/** The address with its `+tag` removed, when it has one. */
function withoutPlusTag(address: string, at: number): string {
  if (at <= 0) return address
  const local = address.slice(0, at)
  const plus = local.indexOf("+")
  return plus > 0 ? `${local.slice(0, plus)}${address.slice(at)}` : address
}

/** The values a sign-up is checked against: its address, its domain, its IP's key. */
export function signupKeys(email: string, ip: string | null, secret: string): { kind: BlockKind; value: string }[] {
  const address = email.trim().toLowerCase()
  const keys: { kind: BlockKind; value: string }[] = [{ kind: "email", value: address }]
  const at = address.lastIndexOf("@")
  // `name+tag@host` reaches the same mailbox as `name@host`: a block on the plain address covers it.
  const plain = withoutPlusTag(address, at)
  if (plain !== address) keys.push({ kind: "email", value: plain })
  if (at > 0) keys.push({ kind: "domain", value: address.slice(at + 1) })
  if (ip) for (const value of ipKeys(ip, secret)) keys.push({ kind: "ip", value })
  return keys
}

/** Whether an entry still applies: an expired IP entry no longer blocks. */
export function blockApplies(block: { expiresAt: Date | null }, now: Date): boolean {
  return !block.expiresAt || block.expiresAt.getTime() > now.getTime()
}
