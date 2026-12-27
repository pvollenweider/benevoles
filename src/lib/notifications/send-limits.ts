// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { createHash } from "node:crypto"
import { memoryStore, postgresStore, type RateLimitStore } from "@/lib/rate-limit"
import { reportError } from "@/lib/report-error"
import type { NotificationKind } from "./types"
import { siteName } from "@/lib/site"

/**
 * Sending limits (#810, phase 1): every email, whatever its recipient (a member of the
 * organisation included: importing thousands of « members » must not bypass anything), is
 * counted at the one place every email goes through, `sendNotification`, before SMTP. No feature
 * can send around them.
 *
 * Fixed windows in the shared `RateLimit` table (src/lib/rate-limit.ts), so every replica counts
 * the same emails. A **rate** (per minute) as well as a **daily cap**: 500 emails in one minute is
 * not the same profile as 500 over a day. Over a limit the email is **held**, not failed: the
 * outbox keeps it pending and tries again when the window ends; a direct send reports it to its
 * caller. One alert per window (the first email over the limit), never one per held email.
 *
 * Only an email that goes is counted (every window is checked first, then counted): an email held
 * and retried every minute never eats into a window again, so a backlog cannot exhaust a daily cap
 * on its own. Emails anyone can trigger from a public page (password reset, registration
 * confirmation, lost link) also have a per-recipient cap, checked first: a flood of requests for
 * one address stops there, without using up the organisation's caps and without blocking the
 * other administrators' password resets.
 *
 * Defaults are generous for real use (a message to a whole roster goes out over a few minutes)
 * and can be changed by environment variables, read at each call so tests and operators can set
 * them without a restart of the logic.
 */

/** What an email counts against, by kind. Platform emails (no organisation) only meet the global rate. */
export type SendCategory = "bulk" | "automatic" | "account"

const BULK: readonly NotificationKind[] = ["targeted_message", "member_invite", "manual_reminder", "open_shifts", "replacement_call", "availability_request"]
// Admin invitations come from an authenticated owner or the super admin, and so does a front-desk
// access invitation (#1142). A password reset is not here: anyone can request one, so it has its
// per-recipient cap instead of an organisation-wide one that a stranger could use up.
const ACCOUNT: readonly NotificationKind[] = ["admin_invite", "admin_welcome", "front_desk_invite"]

/** Kinds anyone can trigger from a public page: capped per recipient address. */
export const PUBLIC_TRIGGERED: readonly NotificationKind[] = ["password_reset", "registration_confirmation", "registration_link_resend", "org_personal_link", "org_personal_link_renewed", "signup_confirmation", "signup_account_link", "registration_withdrawn", "signup_email_confirmation", "org_reactivation", "series_handover_offer", "series_handover_done", "series_handover_pending", "series_handover_ended"]

/**
 * Public kinds whose per-recipient cap is taken when the request is made, not at delivery: a
 * password reset (src/lib/password-recovery.ts) and a space reactivation (#1792,
 * src/app/api/public/org-reactivation/request/route.ts). Each request replaces the account's link,
 * so a request over the cap must be refused before it does, never by dropping its email
 * afterwards: that would leave the account with a link nobody received. Delivery then skips this
 * window for them (the email was already counted), the other windows still apply.
 */
export const RECIPIENT_CAP_AT_REQUEST: readonly NotificationKind[] = ["password_reset", "org_reactivation"]

/** The per-recipient window of a public kind, shared by the delivery and the request-time cap. */
export function recipientWindowKey(email: string, kind: NotificationKind): string {
  return `email:recipient:${recipientKey(email)}:${kind}:hour`
}

/**
 * The window of one source asking for one public kind for one address: the source is hashed, like
 * the address, so the table holds neither.
 */
export function recipientSourceWindowKey(email: string, source: string, kind: NotificationKind): string {
  const src = createHash("sha256").update(source.trim().toLowerCase()).digest("hex").slice(0, 32)
  return `email:recipient-source:${recipientKey(email)}:${src}:${kind}:hour`
}

export function sendCategory(kind: NotificationKind): SendCategory {
  if (BULK.includes(kind)) return "bulk"
  if (ACCOUNT.includes(kind)) return "account"
  return "automatic"
}

export const DEFAULT_SEND_LIMITS = {
  /** Every email of one organisation, per minute. */
  orgPerMinute: 120,
  /** Every email of one organisation, per day. */
  orgPerDay: 5000,
  /** Bulk emails (targeted messages, invitations, open shifts, manual reminders) of one organisation, per day. */
  orgBulkPerDay: 2000,
  /**
   * The same bulk cap while a space was validated automatically (#1371) and the operator has not
   * reviewed it yet (`awaitsAutoApprovalReview`, src/lib/auto-approval.ts). Counted in the same
   * daily window as `orgBulkPerDay`: once the space is reviewed, the normal cap applies to the next
   * email, on the same count. A space validated by hand never gets it.
   */
  orgBulkPerDayUnreviewed: 100,
  /** Account emails (admin invitations, password resets) of one organisation, per day. */
  orgAccountPerDay: 50,
  /** Every email of the platform, per minute: a safety net for the sending domain's reputation. */
  globalPerMinute: 600,
  /** Emails triggered from a public page (password reset, confirmation, lost link) to one address, per hour. */
  recipientPerHour: 5,
  /**
   * Password-reset requests for one address from one source (the requester's network, see
   * `getClientIp`), per hour (SEC-002). Smaller than `recipientPerHour`, so one source cannot use up
   * the address's whole budget and keep its owner from getting a link.
   */
  recipientPerSourcePerHour: 2,
  /**
   * Sign-up confirmation emails of the whole platform, per hour (#810): the form must not become a
   * mail cannon. A trade-off: someone can use it up on purpose and delay real sign-ups for up to an
   * hour (past the per-IP and per-address limits); the operator is alerted when it is reached.
   */
  signupConfirmationsPerHour: 60,
} as const

export type SendLimits = { -readonly [K in keyof typeof DEFAULT_SEND_LIMITS]: number }

const ENV: Record<keyof SendLimits, string> = {
  orgPerMinute: "EMAIL_LIMIT_ORG_PER_MINUTE",
  orgPerDay: "EMAIL_LIMIT_ORG_PER_DAY",
  orgBulkPerDay: "EMAIL_LIMIT_ORG_BULK_PER_DAY",
  orgBulkPerDayUnreviewed: "EMAIL_LIMIT_ORG_BULK_PER_DAY_UNREVIEWED",
  orgAccountPerDay: "EMAIL_LIMIT_ORG_ACCOUNT_PER_DAY",
  globalPerMinute: "EMAIL_LIMIT_GLOBAL_PER_MINUTE",
  recipientPerHour: "EMAIL_LIMIT_RECIPIENT_PER_HOUR",
  recipientPerSourcePerHour: "EMAIL_LIMIT_RECIPIENT_PER_SOURCE_PER_HOUR",
  signupConfirmationsPerHour: "EMAIL_LIMIT_SIGNUP_PER_HOUR",
}

/** The limits in force: each default replaced by its variable when that is a positive integer. */
export function sendLimits(env: Record<string, string | undefined> = process.env): SendLimits {
  const out = { ...DEFAULT_SEND_LIMITS } as SendLimits
  for (const key of Object.keys(ENV) as (keyof SendLimits)[]) {
    const n = Number(env[ENV[key]])
    if (Number.isInteger(n) && n > 0) out[key] = n
  }
  return out
}

const MINUTE = 60_000
const HOUR = 60 * MINUTE
const DAY = 24 * HOUR

/** The address as a key: a hash, never the address itself in the RateLimit table. */
export function recipientKey(email: string): string {
  return createHash("sha256").update(email.trim().toLowerCase()).digest("hex").slice(0, 32)
}

type Window = { key: string; windowMs: number; limit: number; name: string }

/** What the send-time check read about the organisation, for the windows that depend on it. */
export type OrgSendContext = {
  /** Validated automatically and not yet reviewed by the operator: the reduced bulk cap. */
  unreviewedAutoApproval?: boolean
}

/**
 * The daily bulk window's limit and name: the reduced cap while the space awaits the operator's
 * review, unless the normal cap is already lower (a variable set lower is never raised). The key
 * is the same either way, so a review neither resets nor doubles the day's count.
 */
export function bulkDayLimit(limits: SendLimits, context: OrgSendContext = {}): { limit: number; name: string } {
  if (context.unreviewedAutoApproval && limits.orgBulkPerDayUnreviewed < limits.orgBulkPerDay) {
    return { limit: limits.orgBulkPerDayUnreviewed, name: "org_bulk_per_day_unreviewed" }
  }
  return { limit: limits.orgBulkPerDay, name: "org_bulk_per_day" }
}

/**
 * The windows one email counts against: the per-recipient one first (public-triggered kinds), so a
 * flood for one address is stopped before it reaches the organisation's or the platform's.
 */
export function sendWindows(organizationId: string | null | undefined, kind: NotificationKind, limits: SendLimits = sendLimits(), recipientEmail?: string | null, context: OrgSendContext = {}): Window[] {
  const windows: Window[] = []
  if (recipientEmail && PUBLIC_TRIGGERED.includes(kind) && !RECIPIENT_CAP_AT_REQUEST.includes(kind)) {
    windows.push({ key: recipientWindowKey(recipientEmail, kind), windowMs: HOUR, limit: limits.recipientPerHour, name: "recipient_per_hour" })
  }
  if (kind === "signup_confirmation") {
    windows.push({ key: "email:signup:hour", windowMs: HOUR, limit: limits.signupConfirmationsPerHour, name: "signup_per_hour" })
  }
  windows.push({ key: "email:global:minute", windowMs: MINUTE, limit: limits.globalPerMinute, name: "global_per_minute" })
  if (!organizationId) return windows
  windows.push(
    { key: `email:org:${organizationId}:minute`, windowMs: MINUTE, limit: limits.orgPerMinute, name: "org_per_minute" },
    { key: `email:org:${organizationId}:day`, windowMs: DAY, limit: limits.orgPerDay, name: "org_per_day" },
  )
  const category = sendCategory(kind)
  if (category === "bulk") windows.push({ key: `email:org:${organizationId}:bulk:day`, windowMs: DAY, ...bulkDayLimit(limits, context) })
  if (category === "account") windows.push({ key: `email:org:${organizationId}:account:day`, windowMs: DAY, limit: limits.orgAccountPerDay, name: "org_account_per_day" })
  return windows
}

/**
 * `drop`: over the per-recipient cap, the email is abandoned instead of held. Holding it would
 * queue every request of a flood and trickle them out hour after hour, each new reset link
 * invalidating the previous one: the real request would wait behind them.
 */
/**
 * `taken`: the windows counted for an allowed email, to give back with `releaseSendAllowance`
 * when the send fails before anything left (#1794). Absent when nothing was counted.
 */
export type SendAllowance = { ok: true; taken?: string[] } | { ok: false; limit: string; retryAfterMs: number; drop?: true }

const LIMIT_SENTENCES: Record<string, string> = {
  recipient_per_hour: "trop de demandes publiques pour une même adresse en une heure",
  signup_per_hour: "trop de demandes d'inscription sur la plateforme en une heure",
  global_per_minute: "plafond de la plateforme par minute",
  org_per_minute: "plafond d'une organisation par minute",
  org_per_day: "plafond d'une organisation par jour",
  org_bulk_per_day: "plafond d'envois en masse d'une organisation par jour",
  org_bulk_per_day_unreviewed: "plafond réduit d'envois en masse par jour d'un espace validé automatiquement, pas encore relu",
  org_account_per_day: "plafond d'emails de compte d'une organisation par jour",
}

/** The alert's key: one per limit, organisation and hour, whatever the number of addresses or windows. */
export function alertKey(limit: string, organizationId: string | null, now: Date = new Date()): string {
  return `email-limit:${limit}:${organizationId ?? "platform"}:${now.toISOString().slice(0, 13)}`
}

/**
 * Whether this alert is the first of its key: an atomic counter in the shared store, one hour
 * long. Gates the whole alert (Sentry, push and email): the per-recipient cap has a window per
 * address, so a flood over many addresses would otherwise push once per address. If the store
 * fails, no alert (the failure itself is reported): a broken store must not turn into a flood.
 */
export async function firstAlertOfKey(key: string, store: RateLimitStore): Promise<boolean> {
  try {
    return (await store.hit(`alert:${key}`, HOUR)).count === 1
  } catch (e) {
    reportError("email.limit.alert_gate")(e)
    return false
  }
}

/**
 * Default alert: Sentry, plus ntfy and email to the operator (#810), at most once per limit,
 * organisation and hour (`firstAlertOfKey`). Loaded lazily: operator-alerts queues through the
 * outbox, which sends through this module.
 */
async function alertOperator(limit: string, organizationId: string | null, store: RateLimitStore): Promise<void> {
  const key = alertKey(limit, organizationId)
  if (!(await firstAlertOfKey(key, store))) return
  reportError(`email.limit.${limit}`)(new Error(`Email sending limit reached: ${limit}${organizationId ? ` (organisation ${organizationId})` : ""}`))
  const base = (process.env.NEXT_PUBLIC_APP_URL ?? "").replace(/\/$/, "")
  try {
    const m = await import("@/lib/operator-alerts")
    await m.notifyOperator({
      key,
      title: `${siteName()} : plafond d'envoi atteint`,
      message: limit === "recipient_per_hour"
        ? `Emails abandonnés : ${LIMIT_SENTENCES[limit]}${organizationId ? ` (organisation ${organizationId})` : ""}. Pendant l'heure, les demandes suivantes pour une même adresse sont ignorées.`
        : `Emails retenus : ${LIMIT_SENTENCES[limit] ?? limit}${organizationId ? ` (organisation ${organizationId})` : ""}. Ils partiront à la fin de la fenêtre.`,
      priority: 4,
      url: base ? `${base}/super-admin/organizations` : undefined,
    })
  } catch (e) {
    reportError("email.limit.operator_alert")(e)
  }
}

const defaultStore: RateLimitStore = process.env.NODE_ENV === "test" ? memoryStore() : postgresStore

/**
 * A request refused by a request-time cap (RECIPIENT_CAP_AT_REQUEST): the same operator alert as
 * an email dropped at delivery, once per window. Best effort: never fails the request.
 */
export async function alertRefusedAtRequest(organizationId: string | null, kind: NotificationKind, recipientEmail: string, opts: { store?: RateLimitStore; alert?: (limit: string, organizationId: string | null) => void } = {}): Promise<void> {
  const store = opts.store ?? defaultStore
  const alert = opts.alert ?? ((limit: string, org: string | null) => void alertOperator(limit, org, store))
  try {
    // As long as the window it belongs to, like a delivery's marker: the next full window alerts again.
    const key = recipientWindowKey(recipientEmail, kind)
    const window = await store.peek(key)
    const marker = await store.hit(`${key}:held`, Math.max(1000, Math.ceil(window?.msLeft ?? HOUR)))
    if (marker.count === 1) alert("recipient_per_hour", organizationId)
  } catch (e) {
    reportError("email.limit.alert_marker")(e)
  }
}

/**
 * Says whether one email may go, and counts it only if it does: every window is read first; if one
 * is full the email is held (dropped for the per-recipient cap) and nothing is counted, otherwise
 * every window counts it. Two sends at the same instant can overshoot a limit by a few emails,
 * which is acceptable for a safety cap.
 *
 * Store failures never change a decision once it is made. Only when the windows cannot be read
 * at all does the email go (fail open, reported): a limiter must never be the reason no email
 * leaves. A failure to record the alert marker, or to count an email that goes, is reported and
 * changes nothing: a held email stays held, an allowed one goes.
 */
export async function takeSendAllowance(
  organizationId: string | null | undefined,
  kind: NotificationKind,
  opts: { store?: RateLimitStore; limits?: SendLimits; recipientEmail?: string | null; alert?: (limit: string, organizationId: string | null) => void } & OrgSendContext = {},
): Promise<SendAllowance> {
  const store = opts.store ?? defaultStore
  const alert = opts.alert ?? ((limit: string, org: string | null) => void alertOperator(limit, org, store))
  const windows = sendWindows(organizationId, kind, opts.limits, opts.recipientEmail, { unreviewedAutoApproval: opts.unreviewedAutoApproval })

  // 1. Decide, from the windows as they are.
  let full: { window: Window; msLeft: number } | null = null
  try {
    // One read for every window when the store can (the outbox sends emails one after another,
    // so a read per window per email added up); windows are still checked in their order.
    const states = store.peekMany ? await store.peekMany(windows.map((w) => w.key)) : null
    for (const w of windows) {
      const state = states ? states.get(w.key) ?? null : await store.peek(w.key)
      if (state && state.count >= w.limit) { full = { window: w, msLeft: state.msLeft }; break }
    }
  } catch (e) {
    reportError("email.limit.store")(e)
    return { ok: true }
  }

  // 2a. Held or dropped: one alert per window (the first email over the limit marks it).
  if (full) {
    const retryAfterMs = Math.max(1000, Math.ceil(full.msLeft))
    try {
      // The reduced bulk cap shares its window with the normal one but has its own marker: once
      // the space is reviewed, reaching the normal cap in the same window alerts again.
      const markerKey = full.window.name === "org_bulk_per_day_unreviewed" ? `${full.window.key}:held:unreviewed` : `${full.window.key}:held`
      const marker = await store.hit(markerKey, retryAfterMs)
      if (marker.count === 1) alert(full.window.name, organizationId ?? null)
    } catch (e) {
      reportError("email.limit.alert_marker")(e)
    }
    const drop = full.window.name === "recipient_per_hour" || full.window.name === "signup_per_hour"
    return { ok: false, limit: full.window.name, retryAfterMs, ...(drop ? { drop: true as const } : {}) }
  }

  // 2b. Allowed: counted in every window.
  const taken: string[] = []
  try {
    for (const w of windows) {
      await store.hit(w.key, w.windowMs)
      taken.push(w.key)
    }
  } catch (e) {
    reportError("email.limit.store")(e)
  }
  return taken.length > 0 ? { ok: true, taken } : { ok: true }
}

/**
 * Gives back the windows an allowed email counted (#1794), when its send failed temporarily:
 * nothing left, and the outbox retries it later. Without it, a relay down for an hour used up the
 * organisation's daily cap with emails nobody received. A permanent refusal keeps its count: the
 * relay did answer, and a public form must not get unlimited tries at a rejected address.
 */
export async function releaseSendAllowance(taken: string[] | undefined, store: RateLimitStore = defaultStore): Promise<void> {
  if (!taken || !store.release) return
  for (const key of taken) {
    try {
      await store.release(key)
    } catch (e) {
      reportError("email.limit.release")(e)
    }
  }
}
