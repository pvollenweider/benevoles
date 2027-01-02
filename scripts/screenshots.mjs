// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

/**
 * Documentation screenshots (#497): every image of content/guide/GUIDE_ADMIN.md and content/guide/*.md, written
 * to public/doc-img/ (served as /doc-img/… by /doc). Reproducible: run against a local stack
 * seeded with the demo event (scripts/seed-demo.ts), never against production.
 *
 *   1. A throwaway Postgres, e.g. `docker run -d -p 55432:5432 … postgres:16-alpine`.
 *   2. DATABASE_URL, AUTH_SECRET, ORG_ADMIN_EMAIL (a realistic one such as
 *      elodie.rochat@example.org: it shows in the team and email settings captures), ORG_ADMIN_PASSWORD and
 *      NEXT_PUBLIC_APP_URL=http://localhost:3200 in the environment.
 *   3. npx prisma migrate deploy && npx tsx prisma/seed.ts && npx tsx scripts/seed-demo.ts
 *      && npx tsx scripts/seed-demo-permanences.ts && npx tsx scripts/seed-demo-day-of.ts
 *      && npx tsx scripts/seed-demo-roster.ts
 *      (the last one dates its shifts around the current hour: run it again right before
 *      the shots if an hour or more has passed, and capture during the day)
 *   4. npx next dev -p 3200    (from a checkout with its own node_modules: Turbopack refuses a
 *      symlinked one)
 *   5. BASE_URL=http://localhost:3200 BROWSER_CHANNEL=chrome npm run screenshots
 *      (the installed Chrome writes the date fields day first; Playwright's own browser, used
 *      without BROWSER_CHANNEL, always writes them the American way)
 *
 * In English, for the English guides (#1981): another database, steps 3 and 5 with DEMO_LANG=en
 * (the demo's texts, scripts/demo-texts.ts), the server started after the seeds. The captures go to
 * public/doc-img/en/. A change that regenerates a capture regenerates both.
 *
 * Only some shots:  ONLY=admin-dashboard,public-timeline npm run screenshots
 * Each shot is independent: a failure is reported, the others still run, the exit code is 1.
 */

import { chromium } from "playwright"
import fs from "fs"
import os from "os"
import path from "path"
import { fileURLToPath } from "url"

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const ENGLISH = process.env.DEMO_LANG === "en"
/** A label of the application, or a text of the demo, in the language of the captures. */
const say = (french, english) => (ENGLISH ? english : french)
const OUT = path.join(__dirname, say("../public/doc-img", "../public/doc-img/en"))

const BASE = (process.env.BASE_URL ?? "http://localhost:3200").replace(/\/$/, "")
const ORG = process.env.DEMO_ORG ?? "default"
const EVENT_SLUG = say("fete-du-village", "village-fete")
// Fixed in scripts/seed-demo.ts (demo database only).
const TOKENS = { volunteer: "demo-volunteer-camille-0001", invite: "demo-invite-camille-0001", leader: "demo-leader-buvette-0001" }
// « Qui est inscrit » (#1068): its own organization, fixed in scripts/seed-demo-roster.ts.
const ROSTER = { org: say("amicale-du-marche", "market-friends"), event: say("marche-de-noel", "winter-market"), token: "demo-roster-lea-0001", email: "marche.admin@example.org", seed: "scripts/seed-demo-roster.ts" }
const ORG_ADMIN_EMAIL = process.env.ORG_ADMIN_EMAIL ?? "org-admin@localhost"
const ORG_ADMIN_PASSWORD = process.env.ORG_ADMIN_PASSWORD
const ONLY = process.env.ONLY ? new Set(process.env.ONLY.split(",")) : null

const DESKTOP = { viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1, locale: say("fr-CH", "en-GB"), timezoneId: "Europe/Zurich" }
const MOBILE = { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2, locale: say("fr-CH", "en-GB"), timezoneId: "Europe/Zurich" }

const withOrg = (p) => `${BASE}${p}${p.includes("?") ? "&" : "?"}org=${ORG}`
// No capture may catch the one-time hint mid-animation (#1407): mark it played before any load.
const playedShiftViewHint = () => localStorage.setItem("benevoles:public-shift-view-hint", "1")

/**
 * The installed browser, when asked for. On a Mac, Chrome writes its date fields in the computer's
 * language whatever `--lang` says: a launcher gives it the language of the captures.
 */
function installedBrowser() {
  const channel = process.env.BROWSER_CHANNEL
  const chrome = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"
  if (channel !== "chrome" || process.platform !== "darwin" || !fs.existsSync(chrome)) return { channel: channel || undefined }
  const executablePath = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "screenshots-")), "chrome")
  fs.writeFileSync(executablePath, `#!/bin/sh\nexec "${chrome}" "$@" -AppleLanguages "(${say("fr-CH", "en-GB")})"\n`, { mode: 0o755 })
  return { executablePath }
}

async function settle(page) {
  await page.waitForLoadState("networkidle")
  // The dev server's floating indicator isn't part of the product.
  await page.addStyleTag({ content: "nextjs-portal { display: none !important; }" })
  await page.evaluate(() => document.fonts?.ready)
  // The local host never shows in a capture: addresses read as on the hosted service.
  const host = new URL(BASE).host
  await page.evaluate((h) => {
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT)
    for (let n = walker.nextNode(); n; n = walker.nextNode()) {
      if (n.nodeValue?.includes(h)) n.nodeValue = n.nodeValue.replaceAll(h, "benevol.app")
    }
  }, host)
  // The timeline measures its card once mounted.
  await page.waitForTimeout(500)
}

/**
 * A phone drawn around a capture of its screen, so a reader sees at once that the picture is a
 * phone and which way it is held. Plain shapes, no brand: a dark rounded body, the screen, a
 * camera dot on the short side. Transparent outside the body, for the light and dark doc themes.
 */
const PHONE = { side: 14, end: 40, radius: 38, body: "#22262c", edge: "#3b424b", dot: "#0c0e11" }
async function framePhone(browser, screen, { width, height }, file) {
  const turned = width > height
  const [padX, padY] = turned ? [PHONE.end, PHONE.side] : [PHONE.side, PHONE.end]
  const dot = turned ? `left:${PHONE.end / 2 - 4}px;top:calc(50% - 4px)` : `top:${PHONE.end / 2 - 4}px;left:calc(50% - 4px)`
  const context = await browser.newContext({ deviceScaleFactor: 2, viewport: { width: width + 2 * padX + 8, height: height + 2 * padY + 8 } })
  const page = await context.newPage()
  await page.setContent(`<body style="margin:0;background:transparent">
    <div id="phone" style="position:relative;display:inline-block;box-sizing:border-box;padding:${padY}px ${padX}px;background:${PHONE.body};border:2px solid ${PHONE.edge};border-radius:${PHONE.radius}px">
      <span style="position:absolute;width:8px;height:8px;border-radius:50%;background:${PHONE.dot};${dot}"></span>
      <img alt="" width="${width}" height="${height}" style="display:block" src="data:image/png;base64,${screen.toString("base64")}">
    </div></body>`)
  await page.locator("#phone img").evaluate((img) => img.decode())
  await page.locator("#phone").screenshot({ path: file, omitBackground: true })
  await context.close()
}

/**
 * Screenshot of the viewport, of the full page, or of one element. `phone`: the viewport as a
 * phone's screen, drawn inside a phone (never with `target`, `clip` or `fullPage`: a screen is
 * what the phone shows, no more).
 */
async function save(page, name, { target, fullPage = false, clip, phone = false } = {}) {
  const file = path.join(OUT, `${name}.png`)
  // A bar caught while it changes colour has lost its hours: every running transition ends first.
  await page.evaluate(() => Promise.all(document.getAnimations().filter((a) => a.effect?.getComputedTiming().endTime !== Infinity).map((a) => a.finished.catch(() => {}))))
  if (phone) await framePhone(page.context().browser(), await page.screenshot(), page.viewportSize(), file)
  else if (target) await target.screenshot({ path: file })
  else if (clip) await page.screenshot({ path: file, clip, fullPage })
  else await page.screenshot({ path: file, fullPage })
  console.log(`  ✓ ${name}.png`)
}

/** The box of `target` with a margin around it, as a clip of the page: nothing at its edges is cut. */
async function framed(target, margin = 16) {
  await target.scrollIntoViewIfNeeded()
  const box = await target.boundingBox()
  if (!box) throw new Error("framed: the target is not visible")
  const x = Math.max(0, Math.floor(box.x - margin))
  const y = Math.max(0, Math.floor(box.y - margin))
  return { x, y, width: Math.ceil(box.x + box.width + margin) - x, height: Math.ceil(box.y + box.height + margin) - y }
}

const failures = []
async function shot(name, fn) {
  if (ONLY && !ONLY.has(name)) return
  try {
    await fn()
  } catch (e) {
    failures.push(name)
    console.error(`  ✗ ${name}: ${String(e.message).split("\n")[0]}`)
  }
}

/** Signs in as `email` (the demo password) and returns the id of the event titled `title` (default: the first one). */
async function signIn(browser, { email = ORG_ADMIN_EMAIL, device = DESKTOP, title, seed = "scripts/seed-demo.ts" } = {}) {
  if (!ORG_ADMIN_PASSWORD) throw new Error("ORG_ADMIN_PASSWORD is required for the admin screenshots")
  const context = await browser.newContext(device)
  const page = await context.newPage()
  await page.goto(`${BASE}/admin/login`)
  await page.getByLabel("Email").fill(email)
  await page.getByLabel(say("Mot de passe", "Password")).fill(ORG_ADMIN_PASSWORD)
  await page.getByRole("button", { name: say("Se connecter", "Sign in") }).click()
  await page.waitForURL(/\/admin\/(events|dashboard)/)
  await page.goto(`${BASE}/admin/events`)
  await settle(page)
  const link = title ? page.getByRole("link", { name: `${say("Dupliquer", "Duplicate")} ${title}`, exact: true }) : page.getByRole("link", { name: say(/^Gérer/, /^Manage/) })
  const href = await link.first().getAttribute("href")
  const eventId = href?.match(/\/admin\/events\/([^/?#]+)/)?.[1]
  if (!eventId) throw new Error(`demo event not found: run ${seed} first`)
  return { context, page, eventId }
}

const adminSession = (browser) => signIn(browser)

async function run() {
  // Browser process in the same language too: native date fields show day before month (AGENTS.md).
  const browser = await chromium.launch({ ...installedBrowser(), args: [`--lang=${say("fr-CH", "en-GB")}`], env: { ...process.env, LANG: say("fr_CH.UTF-8", "en_GB.UTF-8"), LC_ALL: say("fr_CH.UTF-8", "en_GB.UTF-8") } })

  // ── What volunteers see ──────────────────────────────────────────────────
  console.log("Public pages…")
  const desk = await browser.newContext(DESKTOP)
  await desk.addInitScript(playedShiftViewHint)
  const p = await desk.newPage()

  await shot("public-timeline", async () => {
    await p.goto(withOrg(`/${EVENT_SLUG}`))
    await settle(p)
    await save(p, "public-timeline")
  })

  await shot("public-selection", async () => {
    await p.goto(withOrg(`/${EVENT_SLUG}`))
    await settle(p)
    await p.getByRole("button", { name: say(/^09h–12h .*Accueil : sélectionner/, /^09:00–12:00 .*Welcome desk.*: select/) }).first().click()
    await p.getByRole("button", { name: say(/^14h–18h .*Navette \(Chauffeur navette\).*: sélectionner/, /^14:00–18:00 .*Shuttle \(Shuttle driver\).*: select/) }).first().click()
    await save(p, "public-selection")
  })

  await shot("public-registration-birthdate", async () => {
    // Continues from the selection above (ask for both with ONLY): the navette asks for a minimum age.
    await p.getByRole("button", { name: say(/^Continuer/, /^Continue/) }).first().click()
    await settle(p)
    const field = p.getByLabel(say(/naissance/i, /date of birth/i)).first()
    // The form heading and the field both in view, the field in the lower half.
    await field.evaluate((el) => window.scrollTo(0, el.getBoundingClientRect().top + window.scrollY - 520))
    await save(p, "public-registration-birthdate")
  })

  // Share link per group (#947): the demo's « Amicale des pompiers » link (fixed code, seed-demo.ts).
  await shot("public-group-link", async () => {
    await p.goto(withOrg(`/${EVENT_SLUG}?groupe=pmpr2345`))
    await settle(p)
    await save(p, "public-group-link")
  })

  await shot("public-my-page", async () => {
    // Show the complete calendar card, including the hint below the download link.
    await p.setViewportSize({ ...DESKTOP.viewport, height: 912 })
    try {
      await p.goto(withOrg(`/my/${TOKENS.volunteer}`))
      await settle(p)
      await save(p, "public-my-page")
    } finally {
      await p.setViewportSize(DESKTOP.viewport)
    }
  })

  await shot("leader-page", async () => {
    // On the organisation's own address, as in production, its calls say whose page it is, hence its languages.
    await p.route("**/api/public/leader/**", (route) => route.continue({ url: `${route.request().url()}?org=${ORG}` }))
    await p.goto(withOrg(`/leader/${TOKENS.leader}`))
    await settle(p)
    await save(p, "leader-page")
  })
  // A full shift with a waitlist: the bar stays clickable, the selection says it is a waitlist.
  // A fresh context: the selection of the shots above is kept by the browser.
  await shot("public-waitlist-selection", async () => {
    const fresh = await browser.newContext(DESKTOP)
    await fresh.addInitScript(playedShiftViewHint)
    const w = await fresh.newPage()
    await w.goto(withOrg(`/${EVENT_SLUG}`))
    await settle(w)
    await w.getByRole("button", { name: say(/^14h–18h .*Buvette : rejoindre la file d.attente/, /^14:00–18:00 .*Refreshment stand.*: join the waiting list/) }).first().click()
    await save(w, "public-waitlist-selection")
    await fresh.close()
  })

  // The « Ton lien personnel » box of the personal page, and the page of a link that no longer works.
  await shot("public-personal-link", async () => {
    await p.goto(withOrg(`/my/${TOKENS.volunteer}`))
    await settle(p)
    await save(p, "public-personal-link", { target: p.getByRole("region", { name: say("Ton lien personnel", "Your personal link") }) })
  })
  // « Mes réponses » (#984): the volunteer's answers to the event's questions, under the registrations.
  await shot("public-my-answers", async () => {
    await p.goto(withOrg(`/my/${TOKENS.volunteer}`))
    await settle(p)
    await save(p, "public-my-answers", { target: p.getByRole("region", { name: say("Mes réponses", "My answers") }) })
  })
  await shot("public-link-invalid", async () => {
    await p.goto(withOrg("/my/demo-unknown-link-0000"))
    await settle(p)
    await save(p, "public-link-invalid", { target: p.getByRole("heading", { name: say("Ce lien ne fonctionne pas", "This link does not work") }).locator("xpath=..") })
  })

  // « Demander un espace »: the form only, without the site footer.
  await shot("public-signup", async () => {
    await p.goto(`${BASE}${say("/inscription", "/en/request-a-space")}`)
    await settle(p)
    await save(p, "public-signup", { target: p.locator("main") })
  })

  // The Frise on a phone, chosen with « Frise » (a phone opens on the list, #1407).
  await shot("public-timeline-mobile", async () => {
    const mob = await browser.newContext(MOBILE)
    await mob.addInitScript(playedShiftViewHint)
    const m = await mob.newPage()
    await m.addInitScript(() => localStorage.setItem("benevoles:public-shift-view", "frise"))
    await m.goto(withOrg(`/${EVENT_SLUG}`))
    await settle(m)
    await save(m, "public-timeline-mobile")
    await mob.close()
  })

  // The same screen drawn inside a phone, for the pages and the README that show it as a picture
  // (the home page draws its own phone around « public-timeline-mobile », which stays bare).
  await shot("public-timeline-phone", async () => {
    const mob = await browser.newContext(MOBILE)
    await mob.addInitScript(playedShiftViewHint)
    const m = await mob.newPage()
    await m.addInitScript(() => localStorage.setItem("benevoles:public-shift-view", "frise"))
    await m.goto(withOrg(`/${EVENT_SLUG}`))
    await settle(m)
    await save(m, "public-timeline-phone", { phone: true })
    await mob.close()
  })

  // The planning as a phone shows it (#1407), each capture drawn inside a phone:
  //  - held upright with no choice made: the list, and the sentence that offers the Frise;
  //  - held upright with « Frise » chosen: the chart cut at the right, to scroll sideways;
  //  - turned sideways: the whole day.
  // Always the screen as held, never a full-page capture: that one resizes the page, and what
  // depends on the way the phone is held (the sentence, the view) would be gone from the picture.
  const toPlanning = (page) => page.locator("#shift-view-label").evaluate((el) => window.scrollTo(0, el.getBoundingClientRect().top + window.scrollY - 20))
  await shot("public-list-mobile", async () => {
    const mob = await browser.newContext(MOBILE)
    await mob.addInitScript(playedShiftViewHint)
    const m = await mob.newPage()
    await m.goto(withOrg(`/${EVENT_SLUG}`))
    await settle(m)
    await m.getByText(say("Pour voir la journée en frise, tourne le téléphone ou touche « Frise ».", "To see the day as a timeline, turn your phone or tap “Timeline”.")).waitFor({ state: "visible" })
    await toPlanning(m)
    await save(m, "public-list-mobile", { phone: true })
    await mob.close()
  })
  await shot("public-timeline-phone-upright", async () => {
    const mob = await browser.newContext(MOBILE)
    await mob.addInitScript(playedShiftViewHint)
    const m = await mob.newPage()
    await m.addInitScript(() => localStorage.setItem("benevoles:public-shift-view", "frise"))
    await m.goto(withOrg(`/${EVENT_SLUG}`))
    await settle(m)
    await m.getByRole("region", { name: say(/^Planning du /, /^Schedule for /) }).first().waitFor({ state: "visible" })
    await toPlanning(m)
    await save(m, "public-timeline-phone-upright", { phone: true })
    await mob.close()
  })
  await shot("public-timeline-phone-turned", async () => {
    const mob = await browser.newContext({ ...MOBILE, viewport: { width: 844, height: 390 } })
    await mob.addInitScript(playedShiftViewHint)
    const m = await mob.newPage()
    await m.goto(withOrg(`/${EVENT_SLUG}`))
    await settle(m)
    const chart = m.getByRole("region", { name: say(/^Planning du /, /^Schedule for /) }).first()
    await chart.waitFor({ state: "visible" })
    // From the first day's title: its whole chart fits the screen, down to the hours.
    await m.getByRole("heading", { level: 2 }).first().evaluate((el) => window.scrollTo(0, el.getBoundingClientRect().top + window.scrollY - 16))
    await save(m, "public-timeline-phone-turned", { phone: true })
    await mob.close()
  })

  // A season of weekly permanences (#866, #872), on a phone: the month buttons and the first
  // dates. Needs scripts/seed-demo-permanences.ts (its own organisation, « Épicerie de la Gare »).
  await shot("public-permanences-mobile", async () => {
    const mob = await browser.newContext(MOBILE)
    await mob.addInitScript(playedShiftViewHint)
    const m = await mob.newPage()
    await m.goto(`${BASE}/${say("saison-automne?org=epicerie-de-la-gare", "shop-season?org=station-road-grocery")}`)
    await settle(m)
    await save(m, "public-permanences-mobile", { phone: true })
    await mob.close()
  })

  // « Qui est inscrit » (#1068), on « Marché de Noël » (scripts/seed-demo-roster.ts): the sign-up
  // form's « Visibilité » choice above the required boxes, and the card of Léa's personal page (registered
  // before the setting was turned on: her name is hidden, the others who chose it are listed).
  await shot("public-roster-signup-box", async () => {
    const fresh = await browser.newContext(DESKTOP)
    await fresh.addInitScript(playedShiftViewHint)
    const r = await fresh.newPage()
    await r.goto(`${BASE}/${ROSTER.event}?org=${ROSTER.org}`)
    await settle(r)
    await r.getByRole("button", { name: say(/^16h–20h .*Vin chaud : sélectionner/, /^16:00–20:00 .*Mulled wine.*: select/) }).first().click()
    await r.getByRole("button", { name: say(/^Continuer/, /^Continue/) }).first().click()
    await settle(r)
    await r.locator("#reg-firstname").fill("Aline")
    await r.locator("#reg-lastname").fill("Martin")
    const top = r.getByRole("group", { name: say(/^Visibilité/, /^Visibility/) })
    // The choice and the required boxes under it, all in the viewport.
    await top.evaluate((el) => window.scrollTo(0, el.getBoundingClientRect().top + window.scrollY - 120))
    const a = await top.boundingBox()
    const b = await r.getByRole("button", { name: say("Confirmer mon inscription", "Confirm my sign-up") }).boundingBox()
    if (!a || !b) throw new Error("visibility choice not found")
    const x = Math.min(a.x, b.x) - 16
    await save(r, "public-roster-signup-box", { clip: { x, y: a.y - 16, width: Math.max(a.x + a.width, b.x + b.width) - x + 16, height: b.y + b.height - a.y + 32 } })
    await fresh.close()
  })
  await shot("public-roster-card", async () => {
    await p.goto(`${BASE}/my/${ROSTER.token}?org=${ROSTER.org}`)
    await settle(p)
    await save(p, "public-roster-card", { target: p.getByRole("region", { name: say("Qui est inscrit", "Who is signed up") }) })
  })
  // The event page as Léa, back from her personal page (its link, « Voir qui est inscrit sur les
  // autres créneaux », turns the switch on): the frise of the first day, the line under it saying
  // who is on the bar she touched.
  await shot("public-roster-switch", async () => {
    const lea = await browser.newContext(DESKTOP)
    await lea.addInitScript(playedShiftViewHint)
    const l = await lea.newPage()
    await l.goto(`${BASE}/my/${ROSTER.token}?org=${ROSTER.org}`)
    await settle(l)
    await l.goto(`${BASE}/${ROSTER.event}?org=${ROSTER.org}&inscrits=1`)
    await settle(l)
    await l.getByRole("button", { name: say("Frise", "Timeline"), exact: true }).click()
    await l.getByText(say(/Touche, survole ou sélectionne/, /Tap, hover over or move to/)).first().waitFor()
    await l.locator("[data-shift-id]").nth(1).hover()
    await l.waitForTimeout(300)
    const top = await l.getByRole("switch", { name: say("Voir qui est inscrit", "See who is signed up") }).boundingBox()
    const day = await l.getByRole("region", { name: say(/^Planning du/, /^Schedule for/) }).first().boundingBox()
    const line = await l.locator("[data-roster-detail]").first().boundingBox()
    if (!top || !day || !line) throw new Error("roster switch not found")
    const x = day.x - 16
    await save(l, "public-roster-switch", { clip: { x, y: top.y - 16, width: day.width + 32, height: line.y + line.height - top.y + 32 } })
    await lea.close()
  })
  await desk.close()

  if (process.env.PUBLIC_ONLY) return finish(browser)

  // ── Administration ───────────────────────────────────────────────────────
  console.log("Administration…")
  // The sign-in screen, in its own signed-out context (the admin session below is not opened yet).
  await shot("admin-login", async () => {
    const signedOut = await browser.newContext(DESKTOP)
    const login = await signedOut.newPage()
    await login.goto(`${BASE}/admin/login`)
    await settle(login)
    await save(login, "admin-login", { target: login.locator("main") })
    await signedOut.close()
  })

  const { context, page: a, eventId } = await adminSession(browser)
  const ev = (suffix = "") => `${BASE}/admin/events/${eventId}${suffix}`
  const visit = async (url) => { await a.goto(url); await settle(a) }

  // « Nouvel événement »: the « Comment commencer ? » templates, one chosen and dated. Nothing is
  // created (no submit).
  await shot("admin-new-event", async () => {
    await visit(`${BASE}/admin/events/new`)
    await a.getByRole("radio", { name: say(/Fête de village/, /Village fête/) }).check()
    const start = new Date(Date.now() + 21 * 86_400_000).toISOString().slice(0, 10)
    await a.getByLabel(say(/Premier jour/, /First day/)).fill(start)
    await a.evaluate(() => document.activeElement?.blur())
    await a.waitForTimeout(200)
    await save(a, "admin-new-event", { target: a.locator("main") })
  })

  await shot("admin-dashboard", async () => { await visit(`${BASE}/admin/dashboard`); await save(a, "admin-dashboard") })
  await shot("admin-event-overview", async () => { await visit(ev()); await save(a, "admin-event-overview") })
  await shot("admin-milestones", async () => {
    await visit(ev())
    const section = a.getByRole("region", { name: say("Jalons", "Milestones") })
    await section.waitFor()
    await save(a, "admin-milestones", { target: section })
  })
  await shot("admin-group-links", async () => {
    await visit(ev("/share"))
    await save(a, "admin-group-links", { target: a.getByRole("main") })
  })
  // « Intégrer à votre site » (#948), opened: options, code, copy and preview buttons, instructions.
  await shot("admin-embed", async () => {
    await visit(ev("/share"))
    const section = a.getByRole("region", { name: say("Liens par groupe et intégration", "Group links and embedding") })
    await section.getByRole("button", { name: say("Code d'intégration", "Embed code") }).click()
    const panel = section.getByRole("heading", { name: say("Intégrer à votre site", "Add it to your website"), exact: true }).locator("xpath=../..")
    await save(a, "admin-embed", { target: panel })
  })
  await shot("admin-staffing", async () => { await visit(ev("/staffing")); await save(a, "admin-staffing") })
  // « Chercher des bénévoles » (#566, #1303, #1304): one shift chosen, the members by name and
  // their reasons, including « A répondu non le … » for the demo answer (scripts/seed-demo.ts),
  // the « Inscrits aujourd'hui » filter, « Tout cocher » and the push option.
  await shot("admin-staffing-search", async () => {
    await visit(ev("/staffing"))
    const href = await a.getByRole("link", { name: say(/^Chercher des bénévoles pour /, /^Find volunteers for /) }).first().getAttribute("href")
    if (!href) throw new Error("no underfilled shift link found")
    await visit(new URL(href, BASE).toString())
    // The member who answered « Je ne peux pas » for this shift, with the reason, in view.
    const declined = a.getByText(say(/A répondu non le /, /Answered no on /)).first()
    await declined.waitFor()
    await declined.scrollIntoViewIfNeeded()
    await save(a, "admin-staffing-search")
  })
  // The page a « Je ne peux pas » link opens (#1303): the shift named, one confirmation button.
  await shot("public-shift-decline", async () => {
    await visit(ev("/staffing"))
    const href = await a.getByRole("link", { name: say(/^Chercher des bénévoles pour /, /^Find volunteers for /) }).first().getAttribute("href")
    const shiftId = href ? new URL(href, BASE).searchParams.get("shift") : null
    if (!shiftId) throw new Error("no underfilled shift link found")
    const publicContext = await browser.newContext(DESKTOP)
    await publicContext.addInitScript(playedShiftViewHint)
    const d = await publicContext.newPage()
    await d.goto(withOrg(`/ne-peux-pas/invitation/${TOKENS.invite}/${shiftId}`))
    await settle(d)
    await save(d, "public-shift-decline")
    await publicContext.close()
  })
  await shot("admin-shifts", async () => { await visit(ev("/shifts")); await save(a, "admin-shifts") })
  // « Gérer les postes »: the panel, with the demo event's six postes and their actions.
  await shot("admin-roles", async () => {
    await visit(ev("/shifts"))
    await a.getByRole("button", { name: say("Gérer les postes", "Manage roles"), exact: true }).click()
    const panel = a.getByRole("heading", { name: say("Gérer les postes", "Manage roles"), exact: true }).locator("xpath=../..")
    await panel.waitFor()
    await save(a, "admin-roles", { target: panel })
  })
  // A bar of the timeline, opened: label, places, minimum, apply-to-poste, times, status, duplicate,
  // registrations and delete, without leaving the planning.
  await shot("admin-shift-quick-edit", async () => {
    // A taller window, so the side panel shows its last buttons instead of scrolling.
    await a.setViewportSize({ width: 1280, height: 1100 })
    await visit(ev("/shifts"))
    await a.getByRole("button", { name: say(/^Buvette, 10h–14h/, /^Refreshment stand, 10:00–14:00/) }).first().click()
    const dialog = a.getByRole("dialog")
    await dialog.waitFor()
    // The panel scrolls inside itself: stop above its footer instead of cutting it in half.
    const box = await dialog.boundingBox()
    const last = await dialog.getByText(say(/inscriptions? existantes?/, /existing sign-ups?/)).boundingBox()
    const bottom = last ? last.y + last.height + 12 : box.y + box.height
    await save(a, "admin-shift-quick-edit", { clip: { x: box.x, y: box.y, width: box.width, height: bottom - box.y } })
    await a.keyboard.press("Escape")
    await a.setViewportSize(DESKTOP.viewport)
  })
  // « Disponibilités »: the answer filters and the people asked, with their state and link.
  await shot("admin-availability", async () => {
    await visit(ev("/availability"))
    await a.getByRole("region", { name: say("Personnes sollicitées", "People asked") }).waitFor()
    await a.evaluate(() => window.scrollTo(0, 0))
    await save(a, "admin-availability")
  })
  // « Affecter selon les disponibilités » for the Sunday dismantling: the four availability groups.
  await shot("admin-availability-assign", async () => {
    await visit(ev("/availability/assign"))
    const value = await a.getByLabel(say("Créneau", "Shift")).locator("option").filter({ hasText: say(/Démontage, 15:00 à 18:00/, /Take-down, 15:00 to 18:00/) }).getAttribute("value")
    if (!value) throw new Error("Démontage shift not found in the availabilities page")
    await visit(`${ev("/availability/assign")}?shift=${encodeURIComponent(value)}`)
    await a.getByRole("heading", { name: say(/^Personnes à affecter/, /^People to assign/) }).waitFor()
    await a.evaluate(() => window.scrollTo(0, 0))
    // The shift picker and the first groups of people, not the whole (very long) list.
    const main = await a.locator("main").boundingBox()
    await save(a, "admin-availability-assign", { fullPage: true, clip: { x: main.x, y: main.y, width: main.width, height: Math.min(main.height, 1500) } })
  })
  // The event journal in « Explorer » mode, with the seeded history.
  await shot("admin-event-log", async () => {
    await visit(ev("/log"))
    await a.getByText(say("Voir le récit", "See the story")).first().waitFor()
    await a.evaluate(() => window.scrollTo(0, 0))
    await save(a, "admin-event-log", { target: a.locator("main") })
  })
  await shot("admin-registrations", async () => { await visit(ev("/registrations")); await save(a, "admin-registrations") })
  await shot("admin-registrations-requests", async () => { await visit(ev("/registrations?demandes=1")); await save(a, "admin-registrations-requests") })

  await shot("admin-refuse-request", async () => {
    await visit(ev("/registrations?demandes=1"))
    await a.getByRole("button", { name: say(/^Refuser la demande de/, /^Refuse the request of/) }).first().click()
    const dialog = a.getByRole("alertdialog")
    await dialog.getByLabel(say(/Message à la personne/, /Message to the person/)).fill(say("Merci ! Les deux places de chauffeur sont déjà prises ce matin-là.", "Thank you! Both driver places are already taken that morning."))
    await save(a, "admin-refuse-request", { target: dialog })
    await dialog.getByRole("button", { name: say("Annuler", "Cancel") }).click()
  })

  await shot("admin-make-leader-modal", async () => {
    await visit(ev("/registrations"))
    await a.getByRole("checkbox", { name: say(/Sélectionner l.inscription de Camille Rochat/, /Select the sign-up of Camille Rochat/) }).first().check()
    await a.getByRole("button", { name: say("Rendre responsable", "Put in charge") }).click()
    const dialog = a.getByRole("dialog")
    await dialog.waitFor()
    await save(a, "admin-make-leader-modal", { target: dialog })
    await a.keyboard.press("Escape")
  })

  await shot("admin-sector-leaders", async () => { await visit(ev("/sector-leaders")); await save(a, "admin-sector-leaders") })
  await shot("admin-questions", async () => { await visit(ev("/questions")); await save(a, "admin-questions") })
  await shot("admin-pages", async () => { await visit(ev("/pages")); await save(a, "admin-pages") })
  await shot("admin-message", async () => { await visit(ev("/message")); await save(a, "admin-message") })
  await shot("admin-print", async () => { await visit(ev("/print")); await save(a, "admin-print") })

  // Paramètres → Emails: the organisation's email settings, then the delivery list.
  await shot("admin-email-settings", async () => {
    await visit(`${BASE}/admin/settings/notifications`)
    const form = a.getByRole("heading", { name: say("Paramètres des emails", "Email settings") }).locator("xpath=..")
    await form.waitFor()
    await save(a, "admin-email-settings", { target: form })
  })
  await shot("admin-emails-sent", async () => {
    await visit(`${BASE}/admin/settings/notifications`)
    const heading = a.getByRole("heading", { name: say("Emails envoyés", "Emails sent") })
    await heading.waitFor()
    await heading.evaluate((el) => window.scrollTo(0, el.getBoundingClientRect().top + window.scrollY - 120))
    const region = a.getByRole("region", { name: say(/Emails récents de l'organisation/, /The organisation's recent emails/) })
    const h = await heading.boundingBox()
    const r = await region.boundingBox()
    if (!h || !r) throw new Error("sent emails table not found")
    const x = Math.min(h.x, r.x) - 16
    await save(a, "admin-emails-sent", { clip: { x, y: h.y - 16, width: Math.max(h.x + h.width, r.x + r.width) - x + 16, height: r.y + r.height - h.y + 32 } })
  })

  // Paramètres → Adresse de votre espace: the identifier and the old identifiers that still redirect.
  await shot("admin-organisation-settings", async () => {
    await visit(`${BASE}/admin/settings/admins`)
    const card = a.getByRole("heading", { name: say("Adresse de votre espace", "Address of your space") }).locator("xpath=..")
    await card.waitFor()
    await save(a, "admin-organisation-settings", { target: card })
  })
  // The same Paramètres page, « Organisateurs »: roles, pending invitations and the invitation button.
  await shot("admin-team", async () => {
    await visit(`${BASE}/admin/settings/admins`)
    const heading = a.getByRole("heading", { name: say(/^Organisateurs \(/, /^Organisers \(/) })
    await heading.waitFor()
    await save(a, "admin-team", { target: heading.locator("xpath=../..") })
  })

  await shot("admin-members", async () => { await visit(`${BASE}/admin/members`); await save(a, "admin-members") })

  // Bulk deletion (#1305): one member without registration and one with, so the confirmation says
  // how many records go and how many stay, and offers the unchecked checkbox to deactivate the
  // member that stays (#1307).
  await shot("admin-members-bulk-delete", async () => {
    await visit(`${BASE}/admin/members`)
    await a.getByRole("checkbox", { name: say("Sélectionner Manon Aebi", "Select Manon Aebi") }).check()
    await a.getByRole("checkbox", { name: say("Sélectionner Sofia Martin", "Select Sofia Martin") }).first().check()
    await a.getByRole("button", { name: say("Supprimer la sélection", "Delete the selection") }).click()
    const dialog = a.getByRole("alertdialog")
    await dialog.waitFor()
    await save(a, "admin-members-bulk-delete", { target: dialog })
    await dialog.getByRole("button", { name: say("Annuler", "Cancel") }).click()
  })

  // « Doublons possibles »: the seeded pair (same name, phone and birth date, one letter apart in
  // the address) with its reasons, « Ignorer » and « Comparer et fusionner ».
  await shot("admin-duplicates", async () => {
    await visit(`${BASE}/admin/members/duplicates`)
    await a.getByText(say(/Sofia Martin et Sofia Martin/, /Sofia Martin and Sofia Martin/)).first().waitFor()
    await save(a, "admin-duplicates", { target: a.getByRole("list").filter({ hasText: /Sofia Martin/ }).first() })
  })
  // The merge preview: the fields to keep, the notes, what will be moved, and the confirmation.
  await shot("admin-merge-preview", async () => {
    await visit(`${BASE}/admin/members/duplicates`)
    await a.getByRole("link", { name: say(/Comparer et fusionner/, /Compare and merge/) }).first().click()
    await a.waitForURL(/\/merge\?with=/)
    await settle(a)
    const preview = a.getByRole("heading", { name: say(/Aperçu de la fusion avec/, /Preview of the merge with/) })
    await preview.waitFor()
    await save(a, "admin-merge-preview", { target: preview.locator("xpath=..") })
  })

  await shot("admin-member-activity", async () => {
    await visit(`${BASE}/admin/members`)
    await a.getByRole("link", { name: say("Activité de Camille Rochat", "Activity of Camille Rochat") }).click()
    await a.waitForURL(/\/admin\/members\/[^/]+$/)
    await settle(a)
    await a.evaluate(() => window.scrollTo(0, 0))
    await save(a, "admin-member-activity")
  })

  // « Supprimer » on an inactive record without any registration (the seeded Antoine Bovard):
  // the irreversible confirmation, with what disappears and what is not sent.
  await shot("admin-member-delete", async () => {
    await visit(`${BASE}/admin/members?q=${encodeURIComponent("Antoine Bovard")}`)
    await a.getByRole("link", { name: say("Activité de Antoine Bovard", "Activity of Antoine Bovard") }).click()
    await a.waitForURL(/\/admin\/members\/[^/]+$/)
    await settle(a)
    await a.evaluate(() => window.scrollTo(0, 0))
    await a.getByRole("button", { name: say("Supprimer Antoine Bovard", "Delete Antoine Bovard") }).click()
    const dialog = a.getByRole("alertdialog")
    await dialog.waitFor()
    await save(a, "admin-member-delete", { target: dialog })
    await dialog.getByRole("button", { name: say("Annuler", "Cancel") }).click()
  })
  // « Effacer les données personnelles » of Camille: the recap of what is erased and kept, and the
  // word to type before the irreversible confirmation.
  await shot("admin-member-erase", async () => {
    await visit(`${BASE}/admin/members?q=${encodeURIComponent("Camille Rochat")}`)
    await a.getByRole("link", { name: say("Activité de Camille Rochat", "Activity of Camille Rochat") }).click()
    await a.waitForURL(/\/admin\/members\/[^/]+$/)
    await settle(a)
    await a.evaluate(() => window.scrollTo(0, 0))
    // A taller window, so the whole confirmation fits without scrolling inside it.
    await a.setViewportSize({ width: 1280, height: 1300 })
    await a.getByRole("button", { name: say("Effacer les données personnelles de Camille Rochat", "Erase the personal data of Camille Rochat") }).click()
    const dialog = a.getByRole("alertdialog")
    await dialog.waitFor()
    await dialog.getByLabel(say(/Pour confirmer, saisissez/, /To confirm, type/)).fill("effacer")
    await save(a, "admin-member-erase", { target: dialog })
    await dialog.getByRole("button", { name: say("Annuler", "Cancel") }).click()
    await a.setViewportSize(DESKTOP.viewport)
  })

  await shot("admin-event-review", async () => {
    await visit(ev("/review"))
    await save(a, "admin-event-review", { target: a.getByRole("region", { name: say("Vérification", "Checks") }) })
  })
  // « Créer une série », filled like the guide's example (a bar from 10 h to 22 h, two-hour shifts,
  // three people each): the preview lists the shifts. Nothing is created.
  await shot("admin-shift-series", async () => {
    await visit(ev("/shifts"))
    await a.getByRole("button", { name: say("Créer une série", "Create a series") }).click()
    const form = a.getByRole("region", { name: say("Créer une série de créneaux", "Create a series of shifts") })
    await form.getByRole("combobox", { name: say("Poste", "Role") }).fill(say("Buvette", "Refreshment stand"))
    await form.getByRole("combobox", { name: "Date" }).selectOption({ index: 2 })
    await form.getByRole("textbox", { name: say("Début", "Start") }).fill("10:00")
    await form.getByRole("textbox", { name: say("Fin", "End") }).fill("22:00")
    await form.getByRole("spinbutton", { name: say("Places par créneau", "Places per shift") }).fill("3")
    await form.getByRole("checkbox", { name: say("Activer la liste d'attente", "Turn on the waiting list") }).check()
    await a.evaluate(() => document.activeElement?.blur())
    await a.waitForTimeout(300)
    await save(a, "admin-shift-series", { target: form })
  })
  await shot("admin-invitations", async () => { await visit(ev("/invitations")); await save(a, "admin-invitations") })
  await shot("admin-reminders", async () => {
    await visit(ev("/message"))
    await save(a, "admin-reminders", { target: a.getByRole("region", { name: say("Rappels automatiques activés", "Automatic reminders turned on") }) })
  })
  // The event's own reminder delays (#1139): set two, capture the form with its next send, then
  // put the usual delays back so the other captures keep showing the default reminders.
  await shot("admin-reminder-rules", async () => {
    await visit(ev("/message"))
    const form = a.getByRole("form", { name: say("Délais des rappels automatiques", "When automatic reminders are sent") })
    const saveRules = async () => {
      await form.getByRole("button", { name: say("Enregistrer les rappels", "Save the reminders") }).click()
      await form.getByText(say(/^Rappels enregistrés\./, /^Reminders saved\./)).waitFor()
    }
    await form.getByLabel(say("Délais propres à cet événement", "This event's own times")).check()
    await form.getByLabel(say("Délai", "Time before"), { exact: true }).first().fill("3")
    await form.getByRole("button", { name: say("Ajouter un rappel", "Add a reminder") }).click()
    await form.getByLabel(say("Délai", "Time before"), { exact: true }).nth(1).fill("2")
    await form.getByLabel(say("Unité", "Unit")).nth(1).selectOption({ label: say("heures", "hours") })
    await saveRules()
    await visit(ev("/message"))
    await save(a, "admin-reminder-rules", { target: a.locator("#event-reminder-rules") })
    await a.getByLabel(say("Délais habituels : 2 jours avant, la veille et le jour même", "Usual times: 2 days before, the day before and on the day")).check()
    await a.getByRole("button", { name: say("Enregistrer les rappels", "Save the reminders") }).click()
    await a.getByText(say(/^Rappels enregistrés\./, /^Reminders saved\./)).waitFor()
  })
  await shot("admin-event-archive", async () => {
    await visit(ev("/print"))
    await save(a, "admin-event-archive", { target: a.getByRole("region", { name: "Archive" }) })
  })

  await context.close()

  // ── Permanences and Jour J: « Épicerie de la Gare » (scripts/seed-demo-permanences.ts and
  //    scripts/seed-demo-day-of.ts), signed in as its organizer ─────────────────
  const epicerie = { email: "epicerie.admin@example.org", seed: "scripts/seed-demo-permanences.ts" }
  const season = ONLY && !["admin-recurrence-form", "admin-recurrences", "admin-print-week", "admin-print-week-names"].some((n) => ONLY.has(n)) ? null : await signIn(browser, { ...epicerie, title: say("Saison d'automne", "Shop season") })
  if (season) {
    const shifts = `${BASE}/admin/events/${season.eventId}/shifts`
    // « Répéter un créneau », filled: a Friday afternoon reception, Swiss holidays excluded
    // (Christmas and New Year's Day of the 2026–2027 season fall on a Friday), and the second
    // Friday closed (the season starts on a Monday).
    await shot("admin-recurrence-form", async () => {
      await season.page.goto(shifts)
      await settle(season.page)
      await season.page.getByRole("button", { name: say("Répéter un créneau", "Repeat a shift") }).click()
      const form = season.page.getByRole("region", { name: say("Répéter un créneau", "Repeat a shift") })
      await form.getByRole("combobox", { name: say("Poste", "Role") }).fill(say("Accueil", "Welcome desk"))
      await form.getByRole("checkbox", { name: say("vendredi", "Friday") }).check()
      await form.getByRole("textbox", { name: say("Début", "Start") }).fill("14:00")
      await form.getByRole("textbox", { name: say("Fin", "End") }).fill("17:00")
      const from = await form.getByRole("textbox", { name: say("Du", "From") }).inputValue()
      const closed = new Date(Date.parse(`${from}T00:00:00Z`) + 11 * 86_400_000).toISOString().slice(0, 10)
      await form.getByLabel(say("Fermetures (vacances, jours sans permanence)", "Closures (holidays, days without a shift)")).fill(closed)
      await form.getByRole("button", { name: say("Ajouter la date", "Add the date") }).click()
      await season.page.evaluate(() => document.activeElement?.blur())
      await season.page.waitForTimeout(300)
      await save(season.page, "admin-recurrence-form", { target: form })
    })
    await shot("admin-recurrences", async () => {
      await season.page.goto(shifts)
      await settle(season.page)
      await save(season.page, "admin-recurrences", { target: season.page.getByRole("region", { name: say("Permanences récurrentes", "Repeating shifts") }) })
    })
    // « Planning de la semaine » (#1507): the season's first week, days as columns and the
    // permanences as rows, as the printable sheet shows it on screen before printing.
    await shot("admin-print-week", async () => {
      await season.page.goto(`${BASE}/api/admin/events/${season.eventId}/export/sheets/week`)
      await settle(season.page)
      // A margin around the section: its figures line is right-aligned on the section's edge, and
      // a capture framed on the element itself cut its last letters (#1512).
      await save(season.page, "admin-print-week", { clip: await framed(season.page.locator("section.block").first()) })
    })
    // The same week as a poster (#1507): « Masquer le nombre d'inscrits », names only.
    await shot("admin-print-week-names", async () => {
      await season.page.goto(`${BASE}/api/admin/events/${season.eventId}/export/sheets/week?inscrits=masquer`)
      await settle(season.page)
      await save(season.page, "admin-print-week-names", { clip: await framed(season.page.locator("section.block").first()) })
    })
    await season.context.close()
  }

  // « Présences et tâches » (guide presences-et-taches): the same grocery, one week of cash-desk
  // presences and one cumulable poste per task (scripts/seed-demo-permanences.ts).
  const tasks = ONLY && !["admin-tasks-roles", "admin-tasks-week"].some((n) => ONLY.has(n)) ? null : await signIn(browser, { ...epicerie, title: say("Présences et tâches", "Attendance and tasks") })
  if (tasks) {
    await shot("admin-tasks-roles", async () => {
      await tasks.page.goto(`${BASE}/admin/events/${tasks.eventId}/shifts`)
      await settle(tasks.page)
      await tasks.page.getByRole("button", { name: say("Gérer les postes", "Manage roles"), exact: true }).click()
      const panel = tasks.page.getByRole("heading", { name: say("Gérer les postes", "Manage roles"), exact: true }).locator("xpath=../..")
      await panel.waitFor()
      await save(tasks.page, "admin-tasks-roles", { target: panel })
    })
    await shot("admin-tasks-week", async () => {
      await tasks.page.goto(`${BASE}/api/admin/events/${tasks.eventId}/export/sheets/week?inscrits=masquer`)
      await settle(tasks.page)
      await save(tasks.page, "admin-tasks-week", { target: tasks.page.locator("section.block").first() })
    })
    await tasks.context.close()
  }

  // « Qui est inscrit » (#1068), the organizer's side: the setting of « Marché de Noël » (on, with
  // its reminder), and the publication page of the « Marché de printemps » draft (setting on, the
  // default of a new event).
  const roster = ONLY && !ONLY.has("admin-roster-setting") ? null : await signIn(browser, { email: ROSTER.email, title: say("Marché de Noël", "Winter market"), seed: ROSTER.seed })
  if (roster) {
    await shot("admin-roster-setting", async () => {
      await roster.page.goto(`${BASE}/admin/events/${roster.eventId}/edit`)
      await settle(roster.page)
      await save(roster.page, "admin-roster-setting", { target: roster.page.locator("#event-shift-roster-setting") })
    })
    await roster.context.close()
  }
  const spring = ONLY && !ONLY.has("admin-roster-publish-note") ? null : await signIn(browser, { email: ROSTER.email, title: say("Marché de printemps", "Spring market"), seed: ROSTER.seed })
  if (spring) {
    await shot("admin-roster-publish-note", async () => {
      await spring.page.goto(`${BASE}/admin/events/${spring.eventId}/review`)
      await settle(spring.page)
      await save(spring.page, "admin-roster-publish-note", { target: spring.page.getByRole("region", { name: "Publication" }) })
    })
    await spring.context.close()
  }

  // « Jour J » on a phone, as on site: the card of the running shift, with a person not marked
  // yet and a person marked present, and the buttons each state offers (#1141). Framed on the
  // card: the first screen of the page stops above the volunteers' rows.
  await shot("admin-day-of", async () => {
    const dayOf = await signIn(browser, { ...epicerie, device: MOBILE, title: say("Inventaire d'automne", "Stock check"), seed: "scripts/seed-demo-day-of.ts" })
    await dayOf.page.goto(`${BASE}/admin/events/${dayOf.eventId}/day-of`)
    await settle(dayOf.page)
    const card = dayOf.page.locator("li[data-shift-id]").filter({ has: dayOf.page.getByRole("heading", { name: say("Comptage en rayon", "Shelf count") }) }).first()
    await card.scrollIntoViewIfNeeded()
    await save(dayOf.page, "admin-day-of", { target: card })
    await dayOf.context.close()
  })

  return finish(browser)
}

async function finish(browser) {
  await browser.close()
  if (failures.length > 0) {
    console.error(`\n${failures.length} screenshot(s) failed: ${failures.join(", ")}`)
    process.exit(1)
  }
  console.log(`\nDone — ${OUT}`)
}

run().catch((e) => { console.error(e); process.exit(1) })
