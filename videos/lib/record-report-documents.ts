// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import type { Locator, Page } from "playwright"
import path from "node:path"
import { showRenderedPdfPage } from "./show-rendered-pdf-page"
import type { Cue } from "./sentence-timing"

type Scene = (id: string, action: (at: Cue) => Promise<void>) => Promise<void>

/** Document chapters only; CSV and final printing chapters must be recorded separately. */
export async function recordReportDocuments(options: { page: Page; base: string; eventId: string; directory: string; scene: Scene; tap: (page: Page, target: Locator) => Promise<void>; settle: (page: Page) => Promise<void> }) {
  const { page, base, eventId, directory, scene, tap, settle } = options
  const open = async (label: string, suffix: string) => {
    await page.goto(`${base}/admin/events/${eventId}/print`); await settle(page)
    await page.getByRole("link", { name: new RegExp(`^${label}`) }).scrollIntoViewIfNeeded()
    await page.waitForTimeout(650)
    const ready = page.waitForEvent("popup")
    await tap(page, page.getByRole("link", { name: new RegExp(`^${label}`) }))
    const popup = await ready
    await popup.waitForLoadState("networkidle")
    const url = new URL(popup.url())
    if (url.origin !== new URL(base).origin || !url.pathname.endsWith(`/export/${suffix}`)) throw new Error("Unexpected report destination")
    await popup.close()
    await page.goto(url.href); await settle(page)
    if (/Demande Témoin|Attente Témoin|Annulée Témoin|\/my\//.test(await page.locator("body").innerText())) throw new Error("Excluded identity in document capture")
  }
  await scene("complete", async at => {
    await at(0.12) /* mid-sentence */; await open("Export complet", "pdf")
    await at("Lisons une journée, puis retrouvons"); await page.getByText("Buvette", { exact: true }).first().scrollIntoViewIfNeeded()
    // The complete report renders first and last names in separate cells. Léa's row needs time to
    // be read, before and after her name is pointed at.
    await page.waitForTimeout(700)
    const leaName = page.getByText("Léa", { exact: true }).last()
    await leaName.evaluate(element => element.scrollIntoView({ block: "center" })); await tap(page, leaName)
    await at("Les effectifs indiquent où il manque du monde")
    await page.waitForTimeout(900)
    await page.getByRole("heading", { name: "Récap par poste", exact: true }).evaluate(heading => heading.scrollIntoView({ block: "start" }))
  })
  // Opening the real popup and navigating can exceed the first spoken sentence.
  // Prepare Saturday in the transition so both days are visible in spoken order.
  await open("Planning par jour", "sheets/day")
  await page.getByText(/Samedi 10 octobre 2026/i).first().scrollIntoViewIfNeeded()
  await scene("day", async at => {
    // Keep the first day visible for « Voici la première journée », then reveal the next
    // within that sentence, on « puis la suivante » (no separate pause anchor).
    await at("Voici la première journée")
    await page.getByText(/Samedi 10 octobre 2026/i).first().scrollIntoViewIfNeeded()
    await at(0.20) /* mid-sentence: « puis la suivante » */
    await page.getByText(/Dimanche 11 octobre 2026/i).first().scrollIntoViewIfNeeded()
    await at("Repérons l'accueil du matin et la buvette")
    const morning = page.getByText("Accueil du matin", { exact: true }).first()
    await morning.scrollIntoViewIfNeeded(); await tap(page, morning)
  })
  await open("Planning par poste", "sheets/role")
  await scene("role", async at => {
    await at("La buvette a sa propre")
    await page.getByRole("heading", { name: "Buvette", exact: true }).evaluate(heading => heading.scrollIntoView({ block: "start" }))
    await at("Regardons aussi les autres postes")
    await page.getByRole("heading", { name: "Loge", exact: true }).evaluate(heading => heading.scrollIntoView({ block: "start" }))
    await at("Remettre cette feuille à un")
    await page.getByRole("heading", { name: "Buvette", exact: true }).evaluate(heading => heading.scrollIntoView({ block: "start" }))
  })
  // The narration starts with Léa's name: prepare the actual document before that cue,
  // keeping its real opening click visible in the short transition between chapters.
  await open("Planning individuel", "sheets/individual")
  const lea = page.locator("section.block").filter({ has: page.getByRole("heading", { name: "Léa Giroud", exact: true }) })
  // No timeline and no per-shift card since #1444: one row per shift in the day's table.
  if (await lea.locator("table.individual-table tbody tr").count() !== 5) throw new Error("Incomplete individual planning")
  if (await lea.locator(".card, .gantt-table").count() !== 0) throw new Error("Individual planning still shows a timeline or cards")
  await lea.getByRole("heading", { name: "Léa Giroud", exact: true }).scrollIntoViewIfNeeded()
  await scene("individual", async at => {
    await at("Ses contacts sont réunis"); await lea.getByRole("heading", { name: "Contacts", exact: true }).scrollIntoViewIfNeeded()
    await at("Le tableau de chaque journée donne"); await lea.locator("table.individual-table").first().scrollIntoViewIfNeeded()
    await at("On retrouve aussi le lieu"); await showRenderedPdfPage(page, path.join(directory, "documents", "rendered", "individual", "page-04.png"), "planning de Léa, première feuille")
    await at("Le dernier créneau est à la loge"); await page.locator("img").scrollIntoViewIfNeeded()
    await page.evaluate(() => window.scrollTo({ top: document.body.scrollHeight, behavior: "smooth" }))
  })
  await open("Feuille de présence", "sheets/attendance")
  await scene("attendance", async at => {
    const present = page.locator(".attendance tbody tr").filter({ hasText: "présent" })
    if (await present.count() !== 6) throw new Error("Attendance fixture differs")
    await at("En revanche, cocher une case"); await present.first().scrollIntoViewIfNeeded()
    await at(0.73) /* mid-sentence */; await page.locator(".attendance").last().scrollIntoViewIfNeeded()
  })
  // Prepare the named document before its opening claim, in the chapter transition.
  await open("Liste avec téléphones", "sheets/phones")
  await scene("contacts", async at => {
    const table = page.locator(".phones-table")
    const columns = table.locator("thead th")
    if (await columns.count() < 3) throw new Error("Expected separate columns for the event days")
    await table.locator("thead").scrollIntoViewIfNeeded()
    await at("Pour notre exemple")
    const row = table.locator("tbody tr").filter({ has: page.getByText("+41 79 000 99 99", { exact: true }) })
    if (await row.locator(".day-cell .shift-time").count() < 2) throw new Error("Expected several shifts in the day columns")
    const number = row.locator(".vol-phone")
    await number.scrollIntoViewIfNeeded(); await tap(page, number)
    // A video-only reading cue, not a new application feature or a changed document.
    await number.evaluate(el => {
      el.style.width = "fit-content"
      el.style.backgroundColor = "#dbeafe"
      el.style.fontWeight = "700"
    })
    if (!(await row.locator(".vol-email").textContent())?.includes("video.documents.000@example.org")) throw new Error("Contact email missing")
  })
}
