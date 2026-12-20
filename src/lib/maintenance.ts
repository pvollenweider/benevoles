// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import fs from "node:fs"
import { APP_TIME_ZONE } from "@/lib/time-zone"
import { siteName } from "@/lib/site"

/**
 * Maintenance mode (#1533): the platform is frozen for a database restore or a move to another
 * machine. While the flag is on, the request proxy answers every request with a 503 and a plain
 * page; nothing reaches a page or a route, so nothing reads or writes the database.
 *
 * The flag is a file, not a setting in the database: restoring an older dump would otherwise
 * reopen the site in the middle of the restore. In production it is a key of a ConfigMap mounted
 * in the pod (k8s/deployment.yaml), written by scripts/maintenance.mjs. No file means open, and
 * so does a file that cannot be read: a broken mount must never close the site.
 *
 * The file may be empty, or carry two optional lines:
 *
 *   message: Déménagement vers un nouveau serveur.
 *   until: 2026-12-14T06:00:00Z
 */
export const DEFAULT_MAINTENANCE_FILE = "/etc/benevoles/maintenance/maintenance"

export function maintenanceFilePath(env: Record<string, string | undefined>): string {
  return env.MAINTENANCE_FILE || DEFAULT_MAINTENANCE_FILE
}

export type Maintenance = { message: string | null; until: Date | null }

/** The longest message shown: the file is written by the operator, but the page stays short. */
export const MAINTENANCE_MESSAGE_MAX = 300

/** What the file says. Unknown lines are ignored, an unreadable date is no date. */
export function parseMaintenance(content: string): Maintenance {
  let message: string | null = null
  let until: Date | null = null
  for (const line of content.split("\n")) {
    const colon = line.indexOf(":")
    if (colon === -1) continue
    const key = line.slice(0, colon).trim().toLowerCase()
    const value = line.slice(colon + 1).trim()
    if (!value) continue
    if (key === "message") message = value.slice(0, MAINTENANCE_MESSAGE_MAX)
    if (key === "until") {
      const date = new Date(value)
      if (!Number.isNaN(date.getTime())) until = date
    }
  }
  return { message, until }
}

type ReadFile = (path: string) => string

/** The flag as it is on disk now: null when the platform is open. */
export function readMaintenance(path: string, read: ReadFile = (p) => fs.readFileSync(p, "utf8")): Maintenance | null {
  try {
    return parseMaintenance(read(path))
  } catch {
    // No file (the usual case), a directory, a refused read: open.
    return null
  }
}

/** How long one reading of the file is kept: the freeze and the reopening take effect within it. */
export const MAINTENANCE_CACHE_MS = 5_000

let cached: { at: number; path: string; state: Maintenance | null } | null = null

/** The flag, read at most once every few seconds: the proxy asks on every request. */
export function currentMaintenance(env: Record<string, string | undefined> = process.env, now: number = Date.now(), read?: ReadFile): Maintenance | null {
  const path = maintenanceFilePath(env)
  if (cached && cached.path === path && now - cached.at < MAINTENANCE_CACHE_MS && now >= cached.at) return cached.state
  cached = { at: now, path, state: readMaintenance(path, read) }
  return cached.state
}

/** For tests: forget the last reading. */
export function resetMaintenanceCache(): void {
  cached = null
}

/**
 * The probes of the pod (k8s/deployment.yaml). They read the database, which is stopped during a
 * restore: unanswered, the liveness probe would restart the pod in a loop and the readiness probe
 * would take it out of the service, and visitors would get the ingress's bare error instead of
 * the maintenance page. During a freeze the proxy answers them itself.
 */
export const HEALTH_PATHS = ["/api/health", "/api/health/ready", "/api/health/live"]

/** `Retry-After` when no return time is given, and its bounds when one is. */
export const RETRY_AFTER_DEFAULT_S = 600
const RETRY_AFTER_MIN_S = 60
const RETRY_AFTER_MAX_S = 24 * 3600

export function retryAfterSeconds(state: Maintenance, now: number): number {
  if (!state.until) return RETRY_AFTER_DEFAULT_S
  const seconds = Math.ceil((state.until.getTime() - now) / 1000)
  return Math.min(RETRY_AFTER_MAX_S, Math.max(RETRY_AFTER_MIN_S, seconds))
}

export const MAINTENANCE_TITLE = "Maintenance en cours"
export const MAINTENANCE_TEXT = "Le service est momentanément indisponible pour une opération de maintenance. Vos inscriptions et vos données sont conservées."
export const MAINTENANCE_API_ERROR = "Le service est en maintenance. Réessayez plus tard."

/** « lundi 14 décembre à 07:00 », in the instance's time zone. */
export function maintenanceReturnLabel(until: Date, timeZone: string = APP_TIME_ZONE): string {
  const day = until.toLocaleDateString("fr-FR", { timeZone, weekday: "long", day: "numeric", month: "long" })
  const time = until.toLocaleTimeString("fr-FR", { timeZone, hour: "2-digit", minute: "2-digit" })
  return `${day} à ${time}`
}

const escapeHtml = (text: string) => text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;")

/**
 * The page shown during a freeze: self-contained (no script, no file of the application, which
 * the proxy would refuse too), readable without styles, in French.
 */
export function maintenancePage(state: Maintenance, now: number, name: string = siteName()): string {
  const back = state.until && state.until.getTime() > now
    ? `<p>Retour prévu : ${escapeHtml(maintenanceReturnLabel(state.until))}.</p>`
    : "<p>Réessayez dans quelques minutes.</p>"
  const message = state.message ? `<p>${escapeHtml(state.message)}</p>` : ""
  return `<!doctype html>
<html lang="fr">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex">
<meta name="color-scheme" content="light dark">
<title>${escapeHtml(MAINTENANCE_TITLE)} · ${escapeHtml(name)}</title>
<style>
body{margin:0;font-family:system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;background:#f9fafb;color:#111827;line-height:1.5}
main{max-width:34rem;margin:0 auto;padding:clamp(1.5rem,8vh,4rem) 1.5rem;overflow-wrap:anywhere}
h1{font-size:1.5rem;margin:0 0 1rem}
p{margin:0 0 .75rem;color:#374151}
@media (prefers-color-scheme:dark){body{background:#111827;color:#f9fafb}p{color:#d1d5db}}
</style>
</head>
<body>
<main>
<h1>${escapeHtml(MAINTENANCE_TITLE)}</h1>
<p>${escapeHtml(MAINTENANCE_TEXT)}</p>
${message}
${back}
</main>
</body>
</html>
`
}

export type MaintenanceAnswer = { status: 200 | 503; headers: Record<string, string>; body: string }

/**
 * What the proxy answers while the platform is frozen: the probes get a 200 without the database,
 * an API call a JSON 503, anything else the page with a 503. `Retry-After` tells browsers,
 * monitors and search engines that the stop is temporary. A HEAD gets the headers alone.
 */
export function maintenanceAnswer(request: { pathname: string; method: string }, state: Maintenance, now: number): MaintenanceAnswer {
  const noStore = { "Cache-Control": "no-store" }
  const head = request.method === "HEAD"
  if (HEALTH_PATHS.includes(request.pathname)) {
    return { status: 200, headers: { ...noStore, "Content-Type": "application/json" }, body: head ? "" : JSON.stringify({ ok: true, maintenance: true }) }
  }
  const retry = { ...noStore, "Retry-After": String(retryAfterSeconds(state, now)) }
  if (request.pathname.startsWith("/api/")) {
    return { status: 503, headers: { ...retry, "Content-Type": "application/json" }, body: head ? "" : JSON.stringify({ error: MAINTENANCE_API_ERROR, maintenance: true }) }
  }
  return {
    status: 503,
    headers: {
      ...retry,
      "Content-Type": "text/html; charset=utf-8",
      "Content-Security-Policy": "default-src 'none'; style-src 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'",
      "X-Content-Type-Options": "nosniff",
      "Referrer-Policy": "no-referrer",
    },
    body: head ? "" : maintenancePage(state, now),
  }
}
