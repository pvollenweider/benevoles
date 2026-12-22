// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { describe, it, expect } from "vitest"
import { isProbePath, probeAnswer } from "../probe-paths"

describe("isProbePath", () => {
  it("recognizes what scanners ask for, at any depth (Sentry P2028 on /.env.production, 2026-12-21)", () => {
    for (const p of [
      "/.env", "/.env.production", "/.env.local", "/api/.env", "/admin/.env", "/.git/config", "/.git/HEAD", "/.ssh/id_rsa",
      "/.vite/manifest.json", "/docker-compose.yml", "/application.yml", "/config.php", "/xmlrpc.php", "/wp-admin/install.php",
      "/wp-json/wc/store/v1/cart", "/boaform/admin/formLogin", "/cgi-bin/luci", "/backup.sql", "/site.tar.gz", "/server.key",
      "/%2eenv", "/%2Egit/config", "/WP-ADMIN/", "/%E0%A4%A",
    ]) expect(isProbePath(p), p).toBe(true)
  })

  it("lets the site's own paths through, dotted files and OAuth metadata included", () => {
    for (const p of [
      "/", "/fete-de-la-musique", "/fete-de-la-musique/inscription", "/admin/events/abc", "/api/public/events",
      "/robots.txt", "/sitemap.xml", "/sitemap-index.xml", "/video-sitemap.xml", "/llms.txt", "/llms-full.txt", "/fonctionnalites.md",
      "/feed.xml", "/manifest.webmanifest", "/og-image.png", "/doc-img/admin.png", "/api/calendar/tok/calendar.ics",
      "/.well-known/oauth-authorization-server", "/.well-known/oauth-protected-resource/api/mcp",
      "/i/AbC_d-123", "/passation/xyz", "/blog/environnement",
    ]) expect(isProbePath(p), p).toBe(false)
  })

  it("only lets .well-known through as the first segment", () => {
    expect(isProbePath("/x/.well-known/oauth-authorization-server")).toBe(true)
  })
})

describe("probeAnswer", () => {
  it("is a bare, uncached, unindexed 404, empty for HEAD", () => {
    const get = probeAnswer("GET")
    expect(get).toMatchObject({ status: 404, body: "Not Found" })
    expect(get.headers).toMatchObject({ "Cache-Control": "no-store", "X-Robots-Tag": "noindex", "Content-Type": "text/plain; charset=utf-8" })
    expect(probeAnswer("HEAD").body).toBe("")
  })
})
