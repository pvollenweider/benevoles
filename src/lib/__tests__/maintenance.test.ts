// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import { afterEach, beforeEach, describe, expect, it } from "vitest"
import {
  currentMaintenance, DEFAULT_MAINTENANCE_FILE, HEALTH_PATHS, MAINTENANCE_API_ERROR, MAINTENANCE_CACHE_MS, MAINTENANCE_MESSAGE_MAX,
  MAINTENANCE_HEADING, MAINTENANCE_TEXT, MAINTENANCE_TITLE, maintenanceAnswer, maintenanceFilePath, maintenancePage, maintenanceReturnLabel, parseMaintenance,
  readMaintenance, resetMaintenanceCache, RETRY_AFTER_DEFAULT_S, retryAfterSeconds, type Maintenance,
} from "../maintenance"

// Maintenance mode (#1533): a file freezes the platform; the request proxy then answers everything
// itself. These are the rules of that answer and of the reading of the file.

const NOW = Date.parse("2026-12-13T20:00:00Z")
const ON: Maintenance = { message: null, until: null }

describe("the flag file", () => {
  let dir: string
  beforeEach(() => { dir = fs.mkdtempSync(path.join(os.tmpdir(), "maintenance-")); resetMaintenanceCache() })
  afterEach(() => fs.rmSync(dir, { recursive: true, force: true }))

  it("is read from MAINTENANCE_FILE, or from the path mounted in the pod", () => {
    expect(maintenanceFilePath({})).toBe(DEFAULT_MAINTENANCE_FILE)
    expect(maintenanceFilePath({ MAINTENANCE_FILE: "/run/flag" })).toBe("/run/flag")
  })

  it("no file means open", () => {
    expect(readMaintenance(path.join(dir, "absent"))).toBeNull()
  })

  it("a file that cannot be read means open: a directory, a refused read", () => {
    expect(readMaintenance(dir)).toBeNull()
    expect(readMaintenance("/x", () => { throw Object.assign(new Error("EACCES"), { code: "EACCES" }) })).toBeNull()
  })

  it("an empty file freezes the platform, with no message and no return time", () => {
    const file = path.join(dir, "flag")
    fs.writeFileSync(file, "")
    expect(readMaintenance(file)).toEqual({ message: null, until: null })
  })

  it("carries an optional message and an optional return time", () => {
    const file = path.join(dir, "flag")
    fs.writeFileSync(file, "message: Déménagement vers un nouveau serveur.\nuntil: 2026-12-14T06:00:00Z\n")
    expect(readMaintenance(file)).toEqual({ message: "Déménagement vers un nouveau serveur.", until: new Date("2026-12-14T06:00:00Z") })
  })

  it("ignores unknown lines and an unreadable date, and shortens a long message", () => {
    expect(parseMaintenance("on\nnote: x\nuntil: demain matin\nMessage:  Restauration.  ")).toEqual({ message: "Restauration.", until: null })
    expect(parseMaintenance(`message: ${"a".repeat(1000)}`).message).toHaveLength(MAINTENANCE_MESSAGE_MAX)
    expect(parseMaintenance("message:\nuntil:")).toEqual({ message: null, until: null })
  })

  it("is read once per cache window, so a freeze and a reopening take effect within seconds", () => {
    const file = path.join(dir, "flag")
    const env = { MAINTENANCE_FILE: file }
    expect(currentMaintenance(env, NOW)).toBeNull()
    fs.writeFileSync(file, "")
    // Still the cached reading, then the new one.
    expect(currentMaintenance(env, NOW + MAINTENANCE_CACHE_MS - 1)).toBeNull()
    expect(currentMaintenance(env, NOW + MAINTENANCE_CACHE_MS)).toEqual(ON)
    fs.rmSync(file)
    expect(currentMaintenance(env, NOW + MAINTENANCE_CACHE_MS + 1)).toEqual(ON)
    expect(currentMaintenance(env, NOW + 2 * MAINTENANCE_CACHE_MS)).toBeNull()
  })

  it("reads again when the path changes or the clock goes back", () => {
    const file = path.join(dir, "flag")
    fs.writeFileSync(file, "")
    expect(currentMaintenance({ MAINTENANCE_FILE: path.join(dir, "absent") }, NOW)).toBeNull()
    expect(currentMaintenance({ MAINTENANCE_FILE: file }, NOW)).toEqual(ON)
    fs.rmSync(file)
    expect(currentMaintenance({ MAINTENANCE_FILE: file }, NOW - 1)).toBeNull()
  })
})

describe("the answer while the platform is frozen", () => {
  const METHODS = ["GET", "HEAD", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"]

  it.each(HEALTH_PATHS)("%s answers 200 without the database, so the pod is neither restarted nor taken out", (pathname) => {
    for (const method of METHODS) {
      const answer = maintenanceAnswer({ pathname, method }, ON, NOW)
      expect(answer.status, method).toBe(200)
      expect(answer.headers["Cache-Control"]).toBe("no-store")
      expect(answer.headers).not.toHaveProperty("Retry-After")
      if (method !== "HEAD") expect(JSON.parse(answer.body)).toEqual({ ok: true, maintenance: true })
    }
  })

  it("only the two probe paths are spared, exactly", () => {
    for (const pathname of ["/api/health/", "/api/health/ready/x", "/api/healthz", "/api/health-check", "/health"]) {
      expect(maintenanceAnswer({ pathname, method: "GET" }, ON, NOW).status, pathname).toBe(503)
    }
  })

  it.each([
    "/api/admin/events", "/api/public/signup", "/api/cron/reminders", "/api/auth/session", "/api/auth/callback/credentials", "/api/v/abc/registrations",
  ])("an API call to %s gets a JSON 503 with Retry-After, whatever the method", (pathname) => {
    for (const method of METHODS) {
      const answer = maintenanceAnswer({ pathname, method }, ON, NOW)
      expect(answer.status, method).toBe(503)
      expect(answer.headers["Content-Type"]).toBe("application/json")
      expect(answer.headers["Retry-After"]).toBe(String(RETRY_AFTER_DEFAULT_S))
      expect(answer.headers["Cache-Control"]).toBe("no-store")
      if (method !== "HEAD") expect(JSON.parse(answer.body)).toEqual({ error: MAINTENANCE_API_ERROR, maintenance: true })
    }
  })

  it.each([
    "/", "/fonctionnalites", "/admin", "/admin/login", "/super-admin", "/super-admin/organizations", "/fete-du-village", "/v/abc123",
    "/llms.txt", "/sitemap.xml", "/fonctionnalites.md", "/doc/admin", "/apiculture",
  ])("a page such as %s gets the maintenance page with a 503 and Retry-After, whatever the method", (pathname) => {
    for (const method of METHODS) {
      const answer = maintenanceAnswer({ pathname, method }, ON, NOW)
      expect(answer.status, method).toBe(503)
      expect(answer.headers["Content-Type"]).toBe("text/html; charset=utf-8")
      expect(answer.headers["Retry-After"]).toBe(String(RETRY_AFTER_DEFAULT_S))
      expect(answer.headers["Cache-Control"]).toBe("no-store")
      expect(answer.headers["Content-Security-Policy"]).toContain("default-src 'none'")
      if (method !== "HEAD") expect(answer.body).toContain(MAINTENANCE_TITLE)
    }
  })

  it("a HEAD gets the headers and no body", () => {
    for (const pathname of ["/", "/api/admin/events", "/api/health"]) {
      expect(maintenanceAnswer({ pathname, method: "HEAD" }, ON, NOW).body, pathname).toBe("")
    }
  })
})

describe("Retry-After", () => {
  it("is ten minutes without a return time", () => {
    expect(retryAfterSeconds(ON, NOW)).toBe(600)
  })

  it("is the time left until the return, between one minute and one day", () => {
    const until = (seconds: number) => ({ message: null, until: new Date(NOW + seconds * 1000) })
    expect(retryAfterSeconds(until(1800), NOW)).toBe(1800)
    expect(retryAfterSeconds(until(5), NOW)).toBe(60)
    expect(retryAfterSeconds(until(-3600), NOW)).toBe(60)
    expect(retryAfterSeconds(until(3 * 24 * 3600), NOW)).toBe(24 * 3600)
  })
})

describe("the maintenance page", () => {
  it("is a self-contained French page: no script, no file of the application, not indexed", () => {
    const html = maintenancePage(ON, NOW, "benevol.app")
    expect(html).toMatch(/^<!doctype html>\n<html lang="fr">/)
    expect(html).toContain(`<title>${MAINTENANCE_TITLE} · benevol.app</title>`)
    // The status in words first, then the playful heading, then the facts.
    expect(html).toContain(`<p class="status">${MAINTENANCE_TITLE}</p>\n<h1>${MAINTENANCE_HEADING}</h1>\n<p>${MAINTENANCE_TEXT}</p>`)
    expect(html).toContain(MAINTENANCE_TEXT)
    expect(html).toContain("Réessayez dans quelques minutes.")
    expect(html).toContain('<meta name="robots" content="noindex">')
    expect(html).not.toMatch(/<script|<link|<img|src=|href=/)
  })

  it("draws a decorative scene, hidden from assistive technologies, whose motion stops", () => {
    const html = maintenancePage(ON, NOW, "benevol.app")
    expect(html).toMatch(/<div class="scene" aria-hidden="true">[\s\S]*En travaux[\s\S]*Quelques minutes/)
    // Three passes then still (WCAG 2.2.2), none with reduced motion, no paint in forced colours.
    expect(html).toMatch(/@media \(prefers-reduced-motion:no-preference\)\{\n\.coat\{animation:coat [^}]* 3 alternate both\}/)
    expect(html).not.toMatch(/infinite/)
    // Under 5 s in all: three alternating passes end painted.
    for (const [, seconds, passes] of html.matchAll(/animation:\w+ ([\d.]+)s [^}]*? (\d+) alternate/g)) {
      expect(Number(seconds) * Number(passes)).toBeLessThanOrEqual(5)
    }
    expect([...html.matchAll(/animation:\w+ [\d.]+s/g)]).toHaveLength(2)
    expect(html).toMatch(/@media \(forced-colors:active\)\{[^}]*\}\.tape,\.paint\{display:none\}/)
    // The card's slot gives the return time when it is known and ahead.
    const until = new Date("2026-12-14T06:30:00Z")
    expect(maintenancePage({ message: null, until }, NOW, "benevol.app", "Europe/Zurich")).toContain("<dd>Jusqu'à 07:30</dd>")
  })

  it("gives the return time in the instance's time zone when it is still ahead", () => {
    const until = new Date("2026-12-14T06:00:00Z")
    expect(maintenanceReturnLabel(until, "Europe/Zurich")).toBe("lundi 14 décembre à 07:00")
    const html = maintenancePage({ message: null, until }, NOW)
    expect(html).toContain("Retour prévu : ")
    expect(html).not.toContain("Réessayez dans quelques minutes.")
    // A return time already past is not shown: the page asks to try again instead.
    expect(maintenancePage({ message: null, until }, until.getTime() + 1)).toContain("Réessayez dans quelques minutes.")
  })

  it("shows the operator's message as text, never as markup", () => {
    const html = maintenancePage({ message: `Retour <b>bientôt</b> & "merci"`, until: null }, NOW)
    expect(html).toContain("Retour &lt;b&gt;bientôt&lt;/b&gt; &amp; &quot;merci&quot;")
    expect(html).not.toContain("<b>")
  })
})

// The guard runs before anything else in the proxy: the canonical-host redirects, the session and
// the origin check never run during a freeze.
describe("the proxy", () => {
  const source = fs.readFileSync(path.join(process.cwd(), "src/proxy.ts"), "utf8")
  const entry = source.slice(source.indexOf("export default function proxy("))

  it("asks for the flag first, before the auth endpoints and the session", () => {
    const guard = entry.indexOf("currentMaintenance()")
    expect(guard).toBeGreaterThan(-1)
    expect(guard).toBeLessThan(entry.indexOf("isAuthEndpoint("))
    expect(guard).toBeLessThan(entry.indexOf("withSession("))
  })

  it("a pod restarted while frozen starts without waiting for the database, only where migrations are not its job", () => {
    const entrypoint = fs.readFileSync(path.join(process.cwd(), "docker-entrypoint.sh"), "utf8")
    expect(entrypoint).toContain(`MAINTENANCE_FLAG="\${MAINTENANCE_FILE:-${DEFAULT_MAINTENANCE_FILE}}"`)
    expect(entrypoint).toContain(`if [ -f "$MAINTENANCE_FLAG" ] && [ "\${MIGRATE_ON_START:-true}" = "false" ]; then`)
    // The skip closes before the migrations: they keep their own switch.
    expect(entrypoint.indexOf('echo "✓ PostgreSQL prêt"\nfi\n')).toBeGreaterThan(-1)
    expect(entrypoint.indexOf('echo "✓ PostgreSQL prêt"\nfi\n')).toBeLessThan(entrypoint.indexOf("prisma migrate deploy"))
  })

  it("the deploy workflow stops before applying anything when the site answers « maintenance »", () => {
    const workflow = fs.readFileSync(path.join(process.cwd(), ".github/workflows/deploy.yml"), "utf8")
    const guard = workflow.indexOf("- name: Refuse a deploy during maintenance")
    expect(guard).toBeGreaterThan(-1)
    expect(workflow.slice(guard, guard + 600)).toContain(`grep -q '"maintenance":true'`)
    // What the frozen application answers on its health check is what the workflow looks for.
    expect(maintenanceAnswer({ pathname: "/api/health", method: "GET" }, ON, NOW).body).toContain('"maintenance":true')
    for (const step of ["- name: Sync k8s secret", "kubectl apply -f k8s/networkpolicy.yaml", "k8s/job-migrate.yaml | kubectl apply"]) {
      expect(workflow.indexOf(step), step).toBeGreaterThan(guard)
    }
  })

  it("mounts the flag in the pod at the path the application reads", () => {
    const deployment = fs.readFileSync(path.join(process.cwd(), "k8s/deployment.yaml"), "utf8")
    expect(deployment).toContain(`mountPath: ${path.dirname(DEFAULT_MAINTENANCE_FILE)}`)
    expect(deployment).toMatch(/configMap:\n\s+name: benevoles-maintenance\n\s+optional: true/)
  })
})
