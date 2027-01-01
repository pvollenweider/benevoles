// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { dateText } from "@/lib/dates"
import fs from "node:fs"
import type { useTranslations } from "next-intl"
import { createTranslator } from "use-intl/core"
import { DEFAULT_LOCALE } from "@/i18n/locales"
import { APP_TIME_ZONE } from "@/lib/time-zone"
import { siteName } from "@/lib/site"
import { escapeHtml } from "@/lib/html-escape"
import { deadlineMoment } from "@/lib/cancel-deadline"
import maintenance from "../../messages/fr/public/maintenance.json"

/** One file of texts, not the whole catalogue: the proxy loads this module. */
const t = createTranslator({ locale: DEFAULT_LOCALE, messages: { maintenance }, namespace: "maintenance" }) as unknown as ReturnType<typeof useTranslations<"maintenance">>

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

export const MAINTENANCE_TITLE = t("title")
export const MAINTENANCE_TEXT = t("text")
export const MAINTENANCE_API_ERROR = t("api")

/** « lundi 14 décembre à 07:00 », in the instance's time zone. */
export function maintenanceReturnLabel(until: Date, timeZone: string = APP_TIME_ZONE): string {
  return deadlineMoment(t, until, timeZone)
}

/** The playful heading of the page; the status is said in words just above and below it. */
export const MAINTENANCE_HEADING = t("heading")

/** « 07:30 » for the card's slot when the return time is known and ahead, else a vaguer line. */
function sceneSlot(state: Maintenance, now: number, timeZone: string): string {
  if (!state.until || state.until.getTime() <= now) return t("picture.fewMinutes")
  const time = dateText(state.until, "fr", { timeZone, hour: "2-digit", minute: "2-digit" })
  return t("picture.until", { time })
}

/**
 * The picture of the page, in the spirit of the 404 one (NotFoundPage): a shift card of the
 * schedule « En travaux », in front of a site tape, that a roller repaints in the action blue.
 * Purely decorative (the text says everything), hidden from assistive technologies, inline only
 * (the page may load no file). The roller passes three times in under 5 s then stops (2.2.2), not at all with
 * reduced motion; in forced colours the tape and the paint go, the card keeps its borders.
 */
function maintenanceScene(slot: string): string {
  return `<div class="scene" aria-hidden="true">
<div class="tape"></div>
<div class="card">
<div class="head"><span class="name">${t("picture.name")}</span><span class="badge">${t("picture.badge")}</span></div>
<dl>
<dt>${t("picture.slot")}</dt><dd>${escapeHtml(slot)}</dd>
<dt>${t("picture.poste")}</dt><dd>${t("picture.painting")}</dd>
<dt>${t("picture.places")}</dt><dd>${t("picture.full")}</dd>
</dl>
<div class="paint"><span class="coat"></span><svg class="roller" viewBox="0 0 64 64" width="56" height="56"><rect x="25" y="2" width="10" height="16" rx="3" class="grip"/><path d="M30 18v10h26v22h-6" class="handle"/><rect x="6" y="42" width="44" height="16" rx="5" class="drum"/></svg></div>
</div>
</div>`
}

/**
 * The page shown during a freeze: self-contained (no script, no file of the application, which
 * the proxy would refuse too), readable without styles, in French. The status in words comes
 * first (« Maintenance en cours »), then the playful heading, then the facts.
 */
export function maintenancePage(state: Maintenance, now: number, name: string = siteName(), timeZone: string = APP_TIME_ZONE): string {
  const back = state.until && state.until.getTime() > now
    ? `<p>${escapeHtml(t("back", { moment: maintenanceReturnLabel(state.until, timeZone) }))}</p>`
    : `<p>${t("soon")}</p>`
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
*{box-sizing:border-box}
body{margin:0;font-family:system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;background:#f9fafb;color:#111827;line-height:1.5}
main{max-width:64rem;margin:0 auto;padding:clamp(1.5rem,8vh,5rem) 1.5rem;display:grid;gap:2.5rem;align-items:center;overflow-wrap:anywhere}
@media (min-width:52rem){main{grid-template-columns:minmax(0,1.2fr) minmax(0,1fr)}}
.status{margin:0 0 .75rem;font-size:.875rem;font-weight:600;color:#1d4ed8}
h1{font-size:clamp(2.25rem,1.6rem + 3vw,4.5rem);line-height:1;letter-spacing:-.03em;font-weight:800;margin:0 0 1.5rem;text-wrap:balance}
p{margin:0 0 .75rem;color:#374151;max-width:38rem}
.scene{position:relative;height:20rem;max-width:22rem;width:100%;margin:0 auto;overflow:hidden}
.card{position:absolute;z-index:1;left:50%;top:2rem;width:16.5rem;max-width:calc(100% - 1rem);transform:translateX(-50%) rotate(-4deg);background:#fff;border:1px solid #e5e7eb;border-radius:1rem;padding:1rem 1.25rem 1.25rem}
.head{display:flex;justify-content:space-between;align-items:flex-start;gap:.75rem}
.name{font-weight:600;color:#111827}
.badge{flex-shrink:0;font-size:.75rem;font-weight:600;color:#111827;background:#facc15;border:1px solid #a16207;border-radius:999px;padding:.1rem .5rem}
dl{display:grid;grid-template-columns:auto 1fr;gap:.25rem 1rem;margin:.75rem 0 0;font-size:.875rem}
dt{color:#4b5563}dd{margin:0;color:#111827}
.paint{position:relative;height:3.5rem;margin-top:.75rem;border-top:1px dashed #d1d5db}
.coat{position:absolute;left:0;bottom:.6rem;height:.9rem;width:100%;border-radius:.45rem;background:#2563eb;transform-origin:left;transform:scaleX(1)}
.roller{position:absolute;bottom:.3rem;left:calc(100% - 3.5rem)}
.drum{fill:#2563eb;stroke:#1d4ed8;stroke-width:2}.handle{fill:none;stroke:#4b5563;stroke-width:3;stroke-linejoin:round}.grip{fill:#111827}
.tape{position:absolute;left:-15%;right:-15%;top:8.5rem;height:2.25rem;transform:rotate(-7deg);background:repeating-linear-gradient(-45deg,#facc15 0 16px,#111827 16px 32px);border-block:3px solid #111827}
@media (prefers-reduced-motion:no-preference){
.coat{animation:coat 1.6s ease-in-out 3 alternate both}
.roller{animation:roll 1.6s ease-in-out 3 alternate both}
@keyframes coat{from{transform:scaleX(.04)}to{transform:scaleX(1)}}
@keyframes roll{from{left:-.5rem}to{left:calc(100% - 3.5rem)}}
}
@media (prefers-color-scheme:dark){
body{background:#111827;color:#f9fafb}p{color:#d1d5db}.status{color:#93c5fd}
.card{background:#1f2937;border-color:#374151}.name,dd{color:#f9fafb}dt{color:#d1d5db}
.paint{border-top-color:#4b5563}.coat{background:#60a5fa}.drum{fill:#60a5fa}.handle{stroke:#d1d5db}.grip{fill:#f9fafb}
}
@media (forced-colors:active){
.card,.badge{border:1px solid CanvasText}.tape,.paint{display:none}
}
</style>
</head>
<body>
<main>
<div>
<p class="status">${escapeHtml(MAINTENANCE_TITLE)}</p>
<h1>${escapeHtml(MAINTENANCE_HEADING)}</h1>
<p>${escapeHtml(MAINTENANCE_TEXT)}</p>
${message}
${back}
</div>
${maintenanceScene(sceneSlot(state, now, timeZone))}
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
