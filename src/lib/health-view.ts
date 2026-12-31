// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import type { useTranslations } from "next-intl"
import type { JobName } from "./job-runs"
import { canonicalIp, isInternalAddress } from "./ip-address"

/**
 * Super-admin health page (#383): how each fact reads as ok / warn / error, with a plain sentence.
 * Pure; the loader gathers the facts (database, outbox, job runs, migrations, configuration).
 */

export type HealthLevel = "ok" | "warn" | "error" | "unknown"
export type HealthItem = { id: string; label: string; level: HealthLevel; detail: string }

/** The texts of the health page (view `operatorHealth`), given by the page or, for an alert, by health-answer.ts. */
export type HealthTexts = ReturnType<typeof useTranslations<"operatorHealth">>

const HOUR = 3_600_000
const DAY = 24 * HOUR

/**
 * « il y a 10 min », « il y a 3 h », « il y a 3 jours ». The value is rounded before the unit is
 * chosen: 59,6 minutes reads « il y a 1 h », never « il y a 60 min » (#1553).
 */
export function ago(t: HealthTexts, from: Date, now: Date): string {
  const ms = now.getTime() - from.getTime()
  const minutes = Math.round(ms / 60_000)
  if (minutes < 60) return t("ago.minutes", { count: Math.max(1, minutes) })
  const hours = Math.round(ms / HOUR)
  return hours < 24 ? t("ago.hours", { count: hours }) : t("ago.days", { count: Math.max(1, Math.round(ms / DAY)) })
}

export type JobRunFacts = {
  job: string
  startedAt: Date
  finishedAt: Date | null
  ok: boolean | null
  error: string | null
}

/** Cron jobs: last success within `maxAgeHours`, or something is wrong with the scheduler or the job. */
export function assessJob(t: HealthTexts, job: JobName, run: JobRunFacts | null | undefined, now: Date, maxAgeHours: number): HealthItem {
  const id = `job:${job}`
  const label = t(`jobs.${job}`)
  if (!run) return { id, label, level: "unknown", detail: t("run.never") }
  if (run.finishedAt === null) {
    const stale = now.getTime() - run.startedAt.getTime() > 2 * HOUR
    return { id, label, level: stale ? "error" : "ok", detail: t(stale ? "run.stale" : "run.running", { ago: ago(t, run.startedAt, now) }) }
  }
  const age = now.getTime() - run.finishedAt.getTime()
  if (run.ok === false) return { id, label, level: "error", detail: t(run.error ? "run.failedWith" : "run.failed", { ago: ago(t, run.finishedAt, now), error: run.error ?? "" }) }
  if (age > maxAgeHours * HOUR) return { id, label, level: "error", detail: t("run.late", { ago: ago(t, run.finishedAt, now), hours: String(maxAgeHours) }) }
  return { id, label, level: "ok", detail: t("run.ok", { ago: ago(t, run.finishedAt, now) }) }
}

/** The restore test is manual and monthly: a warning past 45 days, a problem past 90. */
export function assessRestoreTest(t: HealthTexts, run: JobRunFacts | null | undefined, now: Date): HealthItem {
  const id = "job:restore-test"
  const label = t("jobs.restore-test")
  if (!run?.finishedAt) return { id, label, level: "warn", detail: t("restoreTest.never") }
  const days = Math.floor((now.getTime() - run.finishedAt.getTime()) / DAY)
  if (run.ok === false) return { id, label, level: "error", detail: t("restoreTest.failed", { ago: ago(t, run.finishedAt, now) }) }
  if (days > 90) return { id, label, level: "error", detail: t("restoreTest.tooOld", { ago: ago(t, run.finishedAt, now) }) }
  if (days > 45) return { id, label, level: "warn", detail: t("restoreTest.due", { ago: ago(t, run.finishedAt, now) }) }
  return { id, label, level: "ok", detail: t("restoreTest.ok", { ago: ago(t, run.finishedAt, now) }) }
}

export type OutboxFacts = {
  failedLastDay: number
  recipientFailuresLastDay: number
  otherFailuresLastDay: number
  oldestPendingMinutes: number | null
  staleClaims: number
  healthy: boolean
}



export function assessOutbox(t: HealthTexts, o: OutboxFacts): HealthItem {
  const id = "outbox"
  const label = t("outbox.label")
  if (o.healthy && o.recipientFailuresLastDay === 0) {
    return { id, label, level: "ok", detail: o.oldestPendingMinutes === null ? t("outbox.empty") : t("outbox.oldest", { minutes: String(o.oldestPendingMinutes) }) }
  }
  const parts: string[] = []
  if (o.otherFailuresLastDay > 0) parts.push(t("outbox.failed", { count: o.otherFailuresLastDay }))
  // The recipient's address is wrong, not the platform.
  if (o.recipientFailuresLastDay > 0) parts.push(t("outbox.refused", { count: o.recipientFailuresLastDay }))
  if (o.staleClaims > 0) parts.push(t("outbox.stuck", { count: o.staleClaims }))
  if (o.oldestPendingMinutes !== null && o.oldestPendingMinutes > 15) parts.push(t("outbox.waiting", { minutes: String(o.oldestPendingMinutes) }))
  const level: HealthLevel = o.otherFailuresLastDay > 0 || o.staleClaims > 0 ? "error" : "warn"
  return { id, label, level, detail: `${parts.join(", ")}.` }
}

export type DeferredBounceCounts = {
  scanned: number
  flagged: number
  alreadyKnown: number
  ignoredTemporary: number
  ignored: number
  uncorrelated: number
  errors: number
}

function countOf(value: unknown): number {
  return typeof value === "number" && Number.isFinite(value) && value >= 0 ? Math.floor(value) : 0
}

/** The counts stored in the JobRun summary by src/lib/bounce-mailbox.ts, tolerant of old/absent JSON. */
export function deferredBounceCounts(summary: unknown): DeferredBounceCounts {
  const s = (summary ?? {}) as Record<string, unknown>
  return {
    scanned: countOf(s.scanned),
    flagged: countOf(s.flagged),
    alreadyKnown: countOf(s.alreadyKnown),
    ignoredTemporary: countOf(s.ignoredTemporary),
    ignored: countOf(s.ignored),
    uncorrelated: countOf(s.uncorrelated),
    errors: countOf(s.errors),
  }
}

/**
 * High-water mark of uncorrelated messages over the runs of the last 24 h. Uncorrelated messages
 * are left in the inbox, so every run sees them again: the largest recent count is the useful
 * figure, not the sum (which would increase by the same message every 15 minutes).
 */
export function uncorrelatedInLastDay(summary: unknown, now: Date): number {
  const raw = (summary as { uncorrelatedRuns?: unknown } | null)?.uncorrelatedRuns
  if (!Array.isArray(raw)) return 0
  const cutoff = now.getTime() - DAY
  let max = 0
  for (const entry of raw) {
    if (!entry || typeof entry !== "object") continue
    const at = (entry as { at?: unknown }).at
    const count = (entry as { count?: unknown }).count
    if (typeof at !== "string" || typeof count !== "number" || !Number.isFinite(count) || count < 0) continue
    const time = Date.parse(at)
    if (!Number.isFinite(time) || time < cutoff) continue
    max = Math.max(max, Math.floor(count))
  }
  return max
}

export type DeferredBounceFacts = {
  configured: boolean
  run: (JobRunFacts & { summary?: unknown }) | null | undefined
}

/** « Rejets différés » (#602): not configured, last run and counts, or an error/stale run to look at. */
export function assessDeferredBounces(t: HealthTexts, f: DeferredBounceFacts, now: Date): HealthItem {
  const id = "deferred-bounces"
  const label = t("jobs.bounces")
  if (!f.configured) {
    return { id, label, level: "unknown", detail: t("bounces.notConfigured") }
  }
  const run = f.run
  if (!run) return { id, label, level: "warn", detail: t("bounces.never") }
  if (run.finishedAt === null) {
    const stale = now.getTime() - run.startedAt.getTime() > 2 * HOUR
    return { id, label, level: stale ? "error" : "ok", detail: t(stale ? "run.stale" : "run.running", { ago: ago(t, run.startedAt, now) }) }
  }
  if (run.ok === false) {
    return { id, label, level: "error", detail: t(run.error ? "run.failedWith" : "run.failed", { ago: ago(t, run.finishedAt, now), error: run.error ?? "" }) }
  }

  const counts = deferredBounceCounts(run.summary)
  // One noun, then only the non-zero kinds: six bare numbers say nothing when read aloud.
  const kinds = ([["flagged", counts.flagged], ["known", counts.alreadyKnown], ["temporary", counts.ignoredTemporary], ["unmatched", counts.uncorrelated], ["ignored", counts.ignored]] as const)
    .filter(([, count]) => count > 0)
    .map(([kind, count]) => t(`bounces.${kind}`, { count }))
  const countsText = t(kinds.length > 0 ? "bounces.scannedKinds" : "bounces.scanned", { count: counts.scanned, kinds: kinds.join(", ") })
  const age = now.getTime() - run.finishedAt.getTime()
  if (age > HOUR) {
    return { id, label, level: "warn", detail: t("bounces.late", { ago: ago(t, run.finishedAt, now) }) }
  }
  if (counts.errors > 0) {
    return { id, label, level: "warn", detail: t("bounces.errors", { ago: ago(t, run.finishedAt, now), counts: countsText, count: counts.errors }) }
  }
  const uncorrelated = uncorrelatedInLastDay(run.summary, now)
  if (uncorrelated > 0) {
    return {
      id,
      label,
      level: "warn",
      detail: t("bounces.unmatchedDay", { ago: ago(t, run.finishedAt, now), counts: countsText, count: uncorrelated }),
    }
  }
  return { id, label, level: "ok", detail: t("bounces.ok", { ago: ago(t, run.finishedAt, now), counts: countsText }) }
}

/** Spaces awaiting the operator's validation (#810): fine while young, to look at after 24 hours. */
export function assessPendingSpaces(t: HealthTexts, createdAts: readonly Date[], now: Date): HealthItem {
  const id = "pending-spaces"
  const label = t("spaces.label")
  const n = createdAts.length
  if (n === 0) return { id, label, level: "ok", detail: t("spaces.none") }
  const late = createdAts.filter((d) => now.getTime() - d.getTime() > 24 * 60 * 60 * 1000).length
  return late > 0
    ? { id, label, level: "warn", detail: t("spaces.late", { count: n, late }) }
    : { id, label, level: "ok", detail: t("spaces.waiting", { count: n }) }
}

export function assessDatabase(t: HealthTexts, latencyMs: number | null): HealthItem {
  const id = "database"
  const label = t("database.label")
  if (latencyMs === null) return { id, label, level: "error", detail: t("database.unreachable") }
  return { id, label, level: latencyMs > 500 ? "warn" : "ok", detail: t("database.ok", { ms: String(latencyMs) }) }
}

/**
 * How the reverse proxy passes on the visitors' addresses, judged on the address of the person who
 * reads the page: when the proxy hides it, everybody arrives with the same internal address and
 * shares one set of rate limits (docs/deploiement.md, « Adresse des visiteurs »). Someone on the
 * server's own network has an internal address too, so this is a warning, never an error.
 */
export function assessVisitorAddress(t: HealthTexts, address: string): HealthItem {
  const id = "config:visitor-address"
  const label = t("visitors.label")
  if (!canonicalIp(address)) return { id, label, level: "warn", detail: t("visitors.hidden") }
  if (isInternalAddress(address)) return { id, label, level: "warn", detail: t("visitors.internal", { address }) }
  return { id, label, level: "ok", detail: t("visitors.ok") }
}

export type ConfigFacts = { smtp: boolean; push: boolean; cronSecret: boolean; tokenEncryption: boolean; sentry: boolean }

export function assessConfig(t: HealthTexts, c: ConfigFacts): HealthItem[] {
  const item = (key: "smtp" | "push" | "cron" | "tokens" | "sentry", set: boolean, missing: HealthLevel): HealthItem =>
    ({ id: `config:${key}`, label: t(`settings.${key}.label`), level: set ? "ok" : missing, detail: set ? t("settings.done") : t(`settings.${key}.missing`) })
  return [item("smtp", c.smtp, "error"), item("push", c.push, "warn"), item("cron", c.cronSecret, "error"), item("tokens", c.tokenEncryption, "warn"), item("sentry", c.sentry, "warn")]
}

export type ReleaseCheckFacts = { enabled: boolean; latestVersion: string | null; lastCheckedAt: Date | null; isNewer: boolean }

/** Self-hosted release check (#612): latest known release, when it was last checked, or that it's off. */
export function assessReleaseCheck(t: HealthTexts, f: ReleaseCheckFacts, currentVersion: string, now: Date): HealthItem {
  const id = "release"
  const label = t("release.label")
  if (!f.enabled) return { id, label, level: "unknown", detail: t("release.off") }
  if (!f.lastCheckedAt) return { id, label, level: "unknown", detail: t("release.never") }
  if (!f.latestVersion) return { id, label, level: "unknown", detail: t("release.none", { ago: ago(t, f.lastCheckedAt, now) }) }
  if (f.isNewer) return { id, label, level: "warn", detail: t("release.newer", { version: f.latestVersion, current: currentVersion, ago: ago(t, f.lastCheckedAt, now) }) }
  return { id, label, level: "ok", detail: t("release.ok", { version: f.latestVersion, ago: ago(t, f.lastCheckedAt, now) }) }
}

export type MigrationFacts = { applied: number; lastName: string | null; lastAt: Date | null; pending: number }

export function assessMigrations(t: HealthTexts, m: MigrationFacts): HealthItem {
  const id = "migrations"
  const label = t("migrations.label")
  if (m.pending > 0) return { id, label, level: "error", detail: t("migrations.pending", { count: m.pending, applied: String(m.applied) }) }
  return { id, label, level: "ok", detail: t("migrations.ok", { applied: String(m.applied), name: m.lastName ?? "—" }) }
}

/** The worst level of a list, for the page headline. */
export function worstLevel(items: HealthItem[]): HealthLevel {
  const rank: Record<HealthLevel, number> = { ok: 0, unknown: 1, warn: 2, error: 3 }
  return items.reduce<HealthLevel>((w, i) => (rank[i.level] > rank[w] ? i.level : w), "ok")
}

export function healthHeadline(t: HealthTexts, items: HealthItem[]): string {
  const errors = items.filter((i) => i.level === "error").length
  const warnings = items.filter((i) => i.level === "warn").length
  if (errors > 0) return warnings > 0 ? t("headline.errorsAndWarnings", { count: errors, warnings }) : t("headline.errors", { count: errors })
  return warnings > 0 ? t("headline.warnings", { count: warnings }) : t("headline.ok")
}
