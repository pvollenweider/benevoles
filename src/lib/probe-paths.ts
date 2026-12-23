// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

/**
 * Paths that only scanners ask for (`/.env`, `/.git/config`, `/wp-admin/…`, `/x.php`), answered with
 * a bare 404 by the proxy before any page renders. Each one otherwise rendered the site's 404 page,
 * which looks the organization up in the database: thousands a day, and a burst of them drained the
 * connection pool on 2026-12-21 (Prisma P2028 on `/.env.production`).
 *
 * Never matched: `/.well-known/…` (OAuth metadata for the connector), and the site's own dotted
 * files (`/robots.txt`, `/sitemap.xml`, `/llms.txt`, `/x.md`, images, feeds), whose extensions are
 * not in the list below. An event or organization slug never starts with a dot nor ends with one of
 * these extensions (slugs are letters, digits and hyphens).
 */

/** Extensions of server-side scripts, secrets, dumps and configuration files. */
const PROBE_EXTENSIONS = new Set([
  "php", "php5", "php7", "phtml", "asp", "aspx", "ashx", "jsp", "jspx", "cgi", "pl", "do", "action",
  "env", "bak", "old", "orig", "swp", "save", "sql", "db", "sqlite", "dump", "ini", "conf", "cfg",
  "yml", "yaml", "toml", "properties", "log", "pem", "key", "crt", "p12", "pfx",
  "zip", "tar", "gz", "tgz", "rar", "7z",
])

/** Whole segments that belong to other software. */
const PROBE_SEGMENTS = new Set([
  "wp-admin", "wp-content", "wp-includes", "wp-json", "cgi-bin", "phpmyadmin", "boaform", "node_modules",
])

export function isProbePath(pathname: string): boolean {
  let path: string
  try {
    path = decodeURIComponent(pathname)
  } catch {
    return true
  }
  const segments = path.toLowerCase().split("/").filter(Boolean)
  for (const [i, segment] of segments.entries()) {
    if (segment.startsWith(".") && !(i === 0 && segment === ".well-known")) return true
    if (PROBE_SEGMENTS.has(segment)) return true
  }
  const last = segments.at(-1)
  if (!last) return false
  const dot = last.lastIndexOf(".")
  return dot > 0 && PROBE_EXTENSIONS.has(last.slice(dot + 1))
}

export type ProbeAnswer = { status: 404; headers: Record<string, string>; body: string }

/** A bare 404: no page, no cookie, nothing to index. */
export function probeAnswer(method: string): ProbeAnswer {
  return {
    status: 404,
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
      "X-Robots-Tag": "noindex",
    },
    body: method === "HEAD" ? "" : "Not Found",
  }
}
