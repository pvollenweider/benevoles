// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

/**
 * The application's own server resources for the super-admin health page (#1415): memory and CPU
 * from the pod's cgroup v2 files, event-loop lag, process uptime, database size and open
 * connections. Pure parsing and wording; the file reads and the measurement are in
 * src/lib/server-metrics-data.ts.
 *
 * The app has no access to the Kubernetes API (#1413): no metrics-server, no `kubectl top`. On a
 * local dev machine or Docker Compose without cgroup v2 files, the cgroup figures read
 * « non disponible » instead of failing the page.
 */

import type { HealthItem, HealthTexts } from "./health-view"

export type CgroupMemoryFacts = {
  currentBytes: number | null
  /** memory.max in bytes; null when unlimited or unreadable. */
  maxBytes: number | null
  /** memory.max was the literal "max": no memory limit on the container. */
  unlimited: boolean
}

export type ServerMetricFacts = {
  memory: CgroupMemoryFacts
  /** CPU used during the short sample, in percent of one core (can exceed 100 on several cores). */
  cpuPercent: number | null
  cpuSampleMs: number | null
  eventLoop: { meanMs: number | null; maxMs: number | null }
  uptimeSeconds: number | null
  database: { sizeBytes: number | null; connections: number | null }
  /** loadServerMetrics() itself threw: every figure is unknown for a neutral reason, not a cgroup one. */
  measurementFailed: boolean
}

export const UNAVAILABLE_SERVER_METRICS: ServerMetricFacts = {
  memory: { currentBytes: null, maxBytes: null, unlimited: false },
  cpuPercent: null,
  cpuSampleMs: null,
  eventLoop: { meanMs: null, maxMs: null },
  uptimeSeconds: null,
  database: { sizeBytes: null, connections: null },
  measurementFailed: false,
}

/** The whole probe failed, rather than the cgroup files being absent (local dev, Docker Compose). */
export const FAILED_SERVER_METRICS: ServerMetricFacts = { ...UNAVAILABLE_SERVER_METRICS, measurementFailed: true }

/** A cgroup value in bytes ("12345") or null when absent or unreadable. */
export function parseByteCount(raw: string | null | undefined): number | null {
  if (raw == null || !raw.trim()) return null
  const value = Number(raw.trim())
  return Number.isFinite(value) && value >= 0 ? value : null
}

/** memory.max: a byte count, or the literal "max" meaning no limit. */
export function parseCgroupMemoryMax(raw: string | null | undefined): { bytes: number | null; unlimited: boolean } {
  if (raw == null || !raw.trim()) return { bytes: null, unlimited: false }
  if (raw.trim() === "max") return { bytes: null, unlimited: true }
  return { bytes: parseByteCount(raw), unlimited: false }
}

/** usage_usec from a cgroup v2 cpu.stat file ("usage_usec 123456"), or null. */
export function parseCpuUsageUsec(raw: string | null | undefined): number | null {
  if (raw == null) return null
  const match = /^[ \t]*usage_usec[ \t]+(\d+)[ \t]*$/m.exec(raw)
  if (!match) return null
  const value = Number(match[1])
  return Number.isFinite(value) && value >= 0 ? value : null
}

/** CPU share of one core between two usage_usec readings. */
export function cpuPercent(beforeUsec: number | null, afterUsec: number | null, elapsedMs: number | null): number | null {
  if (beforeUsec == null || afterUsec == null || elapsedMs == null || elapsedMs <= 0) return null
  const deltaUsec = afterUsec - beforeUsec
  if (!Number.isFinite(deltaUsec) || deltaUsec < 0) return null
  return (deltaUsec / (elapsedMs * 1000)) * 100
}

const BYTE_UNITS = ["b", "kb", "mb", "gb", "tb"] as const

/** A size in French units: « 512 Mo », « 1,5 Go », « 840 o ». */
export function formatBytes(t: HealthTexts, bytes: number | null): string {
  if (bytes == null || !Number.isFinite(bytes) || bytes < 0) return "—"
  let value = bytes
  let unit = 0
  while (value >= 1024 && unit < BYTE_UNITS.length - 1) {
    value /= 1024
    unit += 1
  }
  const digits = unit === 0 || value >= 10 ? 0 : 1
  const number = new Intl.NumberFormat("fr-FR", { maximumFractionDigits: digits, minimumFractionDigits: 0 }).format(value)
  return t(`server.bytes.${BYTE_UNITS[unit]}`, { value: number })
}

/** A duration of work in milliseconds: « 3 ms », « 0,4 ms ». */
export function formatMs(t: HealthTexts, ms: number | null): string {
  if (ms == null || !Number.isFinite(ms)) return "—"
  const digits = ms < 10 ? 1 : 0
  const number = new Intl.NumberFormat("fr-FR", { maximumFractionDigits: digits, minimumFractionDigits: 0 }).format(ms)
  return t("server.ms", { value: number })
}

/** Process uptime in plain French: « 45 s », « 12 min », « 3 h 20 min », « 4 jours ». */
export function formatUptime(t: HealthTexts, seconds: number | null): string {
  if (seconds == null || !Number.isFinite(seconds) || seconds < 0) return "—"
  // Rounded before the unit is chosen: 59,6 seconds reads « 1 min », never « 60 s » (#1553).
  const whole = Math.round(seconds)
  if (whole < 60) return t("server.duration.seconds", { count: whole })
  const minutes = Math.floor(whole / 60)
  if (minutes < 60) return t("server.duration.minutes", { count: minutes })
  const hours = Math.floor(minutes / 60)
  if (hours < 24) return t(minutes % 60 === 0 ? "server.duration.hours" : "server.duration.hoursMinutes", { count: hours, minutes: String(minutes % 60) })
  return t("server.duration.days", { count: Math.floor(hours / 24) })
}

/** « 31 % », « 7,5 % ». */
export function formatPercent(t: HealthTexts, percent: number | null): string {
  if (percent == null || !Number.isFinite(percent)) return "—"
  const digits = percent < 10 ? 1 : 0
  return t("server.percent", { value: new Intl.NumberFormat("fr-FR", { maximumFractionDigits: digits, minimumFractionDigits: 0 }).format(percent) })
}

/** On a warning or a problem, name the threshold that was crossed, so the level is not colour alone. */
function thresholdNote(t: HealthTexts, level: string, alert: string, critical: string): string {
  if (level === "warn") return t("server.alert", { value: alert })
  if (level === "error") return t("server.critical", { value: critical })
  return ""
}

/**
 * The « Serveur » rows of the health page. Thresholds are deliberately conservative: a warning
 * above 85 % of the memory limit or 70 % of a core, a problem above 95 % or 90 %; an event loop
 * mean above 50 ms is a warning, above 200 ms a problem. A missing figure is « unknown », never
 * silently green.
 */
export function assessServerMetrics(t: HealthTexts, facts: ServerMetricFacts): HealthItem[] {
  const memory = assessMemory(t, facts.memory)
  const cpu = assessCpu(t, facts.cpuPercent, facts.cpuSampleMs)
  const eventLoop = assessEventLoop(t, facts.eventLoop)
  const uptime = assessUptime(t, facts.uptimeSeconds)
  const database = assessDatabaseResources(t, facts.database)
  const items = [memory, cpu, eventLoop, uptime, database]
  if (!facts.measurementFailed) return items
  return items.map((item): HealthItem => ({ ...item, level: "unknown", detail: t("server.notMeasured") }))
}

function assessMemory(t: HealthTexts, memory: CgroupMemoryFacts): HealthItem {
  const id = "server:memory"
  const label = t("server.memory.label")
  if (memory.currentBytes === null) return { id, label, level: "unknown", detail: t("server.noCgroup") }
  if (memory.maxBytes !== null && memory.maxBytes > 0) {
    const percent = (memory.currentBytes / memory.maxBytes) * 100
    const level = percent >= 95 ? "error" : percent >= 85 ? "warn" : "ok"
    return { id, label, level, detail: t("server.memory.used", { used: formatBytes(t, memory.currentBytes), max: formatBytes(t, memory.maxBytes), percent: formatPercent(t, percent), threshold: thresholdNote(t, level, t("server.percent", { value: "85" }), t("server.percent", { value: "95" })) }) }
  }
  if (memory.unlimited) return { id, label, level: "ok", detail: t("server.memory.unlimited", { used: formatBytes(t, memory.currentBytes) }) }
  return { id, label, level: "ok", detail: t("server.memory.noLimit", { used: formatBytes(t, memory.currentBytes) }) }
}

function assessCpu(t: HealthTexts, percent: number | null, sampleMs: number | null): HealthItem {
  const id = "server:cpu"
  const label = t("server.cpu.label")
  if (percent === null) return { id, label, level: "unknown", detail: t("server.cpu.unavailable") }
  const level = percent >= 90 ? "error" : percent >= 70 ? "warn" : "ok"
  const values = { percent: formatPercent(t, percent), threshold: thresholdNote(t, level, t("server.percent", { value: "70" }), t("server.percent", { value: "90" })) }
  if (sampleMs === null) return { id, label, level, detail: t("server.cpu.used", values) }
  const duration = sampleMs >= 1000 ? t("server.duration.seconds", { count: Math.round(sampleMs / 1000) }) : t("server.ms", { value: String(Math.round(sampleMs)) })
  return { id, label, level, detail: t("server.cpu.usedSample", { ...values, duration }) }
}

function assessEventLoop(t: HealthTexts, eventLoop: { meanMs: number | null; maxMs: number | null }): HealthItem {
  const id = "server:event-loop"
  const label = t("server.eventLoop.label")
  if (eventLoop.meanMs === null) return { id, label, level: "unknown", detail: t("server.unavailable") }
  const level = eventLoop.meanMs >= 200 ? "error" : eventLoop.meanMs >= 50 ? "warn" : "ok"
  const threshold = thresholdNote(t, level, t("server.ms", { value: "50" }), t("server.ms", { value: "200" }))
  return { id, label, level, detail: t(eventLoop.maxMs === null ? "server.eventLoop.mean" : "server.eventLoop.meanPeak", { mean: formatMs(t, eventLoop.meanMs), peak: formatMs(t, eventLoop.maxMs), threshold }) }
}

function assessUptime(t: HealthTexts, seconds: number | null): HealthItem {
  const id = "server:uptime"
  const label = t("server.uptime.label")
  if (seconds === null) return { id, label, level: "unknown", detail: t("server.unavailable") }
  return { id, label, level: "ok", detail: t("server.uptime.since", { duration: formatUptime(t, seconds) }) }
}

function assessDatabaseResources(t: HealthTexts, database: { sizeBytes: number | null; connections: number | null }): HealthItem {
  const id = "server:database"
  const label = t("server.database.label")
  if (database.sizeBytes === null && database.connections === null) return { id, label, level: "unknown", detail: t("server.unavailable") }
  const size = database.sizeBytes === null ? t("server.database.noSize") : formatBytes(t, database.sizeBytes)
  const connections = database.connections === null ? t("server.database.noConnections") : t("server.database.connections", { count: database.connections })
  // A partial reading is never green: one of the two figures is missing.
  const level = database.sizeBytes === null || database.connections === null ? "unknown" : "ok"
  return { id, label, level, detail: t("server.database.text", { size, connections }) }
}
