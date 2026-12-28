// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

/**
 * Capture of the two volunteer videos about a regular slot, on a phone and on the organisation of
 * scripts/seed-video-regular-volunteer.ts. Every action is a real one on the real public pages, and
 * the emails shown are the ones received during the take, rendered from their own HTML at phone
 * width. Every take needs a fresh seed.
 */
import type { Locator, Page } from "playwright"
import { surnameOf } from "./fixture-names"
import { regularFixture as fixture, regularSeason } from "./regular-volunteer-fixture"
import type { Cue } from "./sentence-timing"
import { chooseOwnName } from "./visibility"

type Options = {
  page: Page
  title: string
  mailbox: string
  scene: (id: string, action: (at: Cue) => Promise<void>) => Promise<void>
  tap: (page: Page, target: Locator) => Promise<void>
  fill: (page: Page, field: Locator, value: string, pauseMs?: number) => Promise<void>
}

const origin = `https://${fixture.slug}.benevol.app`

/** Public pages keep requests open: DOM, fonts, then a landmark checked by the caller. */
async function open(page: Page, url: string) {
  await page.goto(url, { waitUntil: "domcontentloaded" })
  await page.evaluate(() => document.fonts?.ready)
}

/** Brings a block under the top edge, so what is said is read in full on a phone. */
const reveal = (target: Locator, block: ScrollLogicalPosition = "start") =>
  target.evaluate((element, position) => {
    element.scrollIntoView({ block: position })
    if (position === "start") window.scrollBy(0, -16)
  }, block)

/** The one email of this take whose subject starts so, shown as received; returns its button. */
async function showEmail(page: Page, mailbox: string, to: string, subject: string, button: RegExp) {
  type Mail = { ID: string; Subject: string; To: { Address: string }[] }
  for (let attempt = 0; attempt < 60; attempt++) {
    const response = await page.request.get(`${mailbox}/api/v1/search`, { params: { query: `to:${to}` } })
    if (!response.ok()) throw new Error("Cannot read the local video mailbox")
    const found = ((await response.json()) as { messages?: Mail[] }).messages?.filter((m) => m.Subject.startsWith(subject) && m.To.some((r) => r.Address === to)) ?? []
    if (found.length > 1) throw new Error(`Expected one email « ${subject} », received ${found.length}`)
    if (found.length === 1) {
      const message = await page.request.get(`${mailbox}/api/v1/message/${encodeURIComponent(found[0].ID)}`)
      const html = ((await message.json()) as { HTML?: string }).HTML
      if (!html) throw new Error("The received email has no HTML body")
      await page.goto("about:blank")
      await page.setContent(html, { waitUntil: "domcontentloaded" })
      const link = page.getByRole("link", { name: button }).first()
      const received = new URL((await link.getAttribute("href")) ?? "")
      // The handover link takes the build's own origin: the same page, on the simulated public host.
      const href = received.origin === "http://localhost:43102" ? new URL(received.pathname, "https://www.benevol.app") : received
      if (!href.hostname.endsWith("benevol.app")) throw new Error("Unexpected link in the local email")
      // The recorded tab follows the link itself: an email button would open a new tab.
      await link.evaluate((a) => a.addEventListener("click", (event) => event.preventDefault(), { once: true }))
      return { link, href: href.href }
    }
    await page.waitForTimeout(250)
  }
  throw new Error(`No email « ${subject} » for ${to}`)
}

export async function recordRegularSignup({ page, title, mailbox, scene, tap, fill }: Options) {
  const { lea } = fixture.people
  const seriesCard = page.getByRole("article", { name: new RegExp(`2e jeudi du mois · ${fixture.role}`) })
  await open(page, `${origin}/${fixture.eventSlug}`)

  await scene("hook", async () => {
    await page.screencast.showChapter(title, { description: "Une inscription pour toutes les dates", duration: 2_800 })
  })

  await scene("choose", async at => {
    await page.getByRole("heading", { level: 1, name: fixture.eventTitle }).waitFor()
    const first = page.getByRole("button", { name: new RegExp(`· ${fixture.role}`) }).filter({ visible: true }).first()
    await at("Sur la page d’inscription")
    await reveal(first, "center")
    await page.waitForTimeout(600)
    await tap(page, first)
    await at("Puis elle continue")
    await tap(page, page.getByRole("button", { name: /^Continuer/ }).filter({ visible: true }).first())
    await page.getByRole("heading", { name: "Tes informations" }).waitFor()
  })

  await scene("option", async at => {
    await fill(page, page.getByRole("textbox", { name: "Prénom", exact: true }), lea.firstName, 60)
    await page.getByRole("textbox", { name: "Nom", exact: true }).fill(surnameOf(lea.firstName))
    await page.getByRole("textbox", { name: "Email", exact: true }).fill(lea.email)
    await at("Ensuite, elle coche")
    const box = page.getByRole("checkbox", { name: new RegExp(`^Venir ${fixture.rhythm}`) })
    await reveal(box, "center")
    await tap(page, box)
    await at("Elle confirme son inscription")
    const consent = page.getByRole("checkbox", { name: /^J'accepte que l'association qui organise cet événement/ })
    await tap(page, consent)
    await chooseOwnName(page)
    await tap(page, page.getByRole("button", { name: "Confirmer mon inscription" }))
    await page.waitForURL(/\/success/, { timeout: 20_000 })
  })

  let link = ""
  await scene("email", async at => {
    await reveal(page.getByText(/Ta série n'est pas encore en place/).first(), "center")
    await at("Léa reçoit un email")
    const mail = await showEmail(page, mailbox, lea.email, `Confirme : venir ${fixture.rhythm}`, /^Confirmer : venir/)
    link = mail.href
    await at("Elle touche le bouton")
    await tap(page, mail.link)
  })

  await scene("panel", async at => {
    await open(page, link)
    const panel = page.getByRole("region", { name: `Venir ${fixture.rhythm}` })
    await panel.getByText(/6 dates|5 dates/).first().waitFor()
    await reveal(panel)
    await at("Il ne reste qu’un geste")
    await at(0.86) /* once the button's name has been said */
    await tap(page, panel.getByRole("button", { name: `M'inscrire ${fixture.rhythm}` }))
    await seriesCard.waitFor()
  })

  await scene("dates", async at => {
    await reveal(seriesCard)
    await at("Léa ouvre la liste")
    await tap(page, seriesCard.getByText("Les 6 dates à venir", { exact: true }))
    await at("En février")
    const february = seriesCard.getByRole("listitem").filter({ hasText: /février/ })
    await tap(page, february.getByRole("button", { name: /^Annuler/ }).first())
    const confirm = february.getByRole("alertdialog")
    await reveal(confirm, "center")
    await page.waitForTimeout(900)
    await tap(page, confirm.getByRole("button", { name: "Oui, annuler", exact: true }))
    await february.getByText("Annulée", { exact: true }).waitFor()
    await at("Les autres ne changent pas")
    await reveal(seriesCard)
  })

  await scene("reminders", async at => {
    const choice = seriesCard.getByRole("group", { name: /^Rappels avant tes dates/ })
    await reveal(choice, "center")
    await at("Elle peut n’en recevoir")
    await at(0.55) /* « un récapitulatif chaque mois », inside the sentence */
    await tap(page, choice.getByRole("radio", { name: /^Un récapitulatif chaque mois/ }))
    await seriesCard.getByRole("status").filter({ hasText: /^Récapitulatif mensuel activé/ }).first().waitFor({ state: "attached" })
  })

  await scene("outro", async () => {
    await reveal(seriesCard.getByRole("button", { name: new RegExp(`^Ne plus venir ${fixture.rhythm}`) }), "center")
  })
}

export async function recordRegularLeave({ page, title, mailbox, scene, tap, fill }: Options) {
  const { nicolas, sarah } = fixture.people
  const season = regularSeason(new Date())
  const absence = page.getByRole("region", { name: "Tes absences" })
  await open(page, `${origin}/mes-inscriptions/${fixture.leaOrgToken}`)

  await scene("hook", async () => {
    await page.screencast.showChapter(title, { description: "Une absence, ou une passation", duration: 2_800 })
  })

  await scene("situation", async at => {
    await page.getByRole("heading", { level: 1, name: "Toutes mes inscriptions" }).waitFor()
    await at("À partir d’avril")
    const list = page.getByRole("region", { name: "Tous tes créneaux à venir" })
    await reveal(list)
    await at("Elle descend jusqu’à")
    await tap(page, list.getByRole("link", { name: "Indiquer une absence", exact: true }))
    await reveal(absence, "center")
  })

  await scene("range", async at => {
    await tap(page, absence.getByRole("button", { name: "Indiquer une absence", exact: true }))
    await at("Elle met le premier avril")
    await tap(page, absence.getByLabel("Du", { exact: true }))
    await absence.getByLabel("Du", { exact: true }).fill(season.absenceFrom)
    await page.waitForTimeout(700)
    await absence.getByLabel("Au", { exact: true }).fill(season.until)
    await at("Aucun motif")
    await reveal(absence, "center")
  })

  await scene("preview", async at => {
    await tap(page, absence.getByRole("button", { name: "Voir ce qui sera annulé", exact: true }))
    await absence.getByRole("heading", { name: "Inscriptions qui seront annulées (3)" }).waitFor()
    await reveal(absence)
    await at("Elle confirme l’absence")
    await tap(page, absence.getByRole("button", { name: "Confirmer l'absence", exact: true }))
    await absence.getByText(/3 dates annulées, l'organisation est prévenue/).waitFor()
  })

  await scene("result", async at => {
    await reveal(absence, "center")
    await at("Léa garde ses dates")
    const list = page.getByRole("region", { name: "Tous tes créneaux à venir" })
    if (await list.getByRole("list").first().locator(":scope > li").count() !== 3) throw new Error("Léa must keep her three dates")
    await reveal(list)
  })

  await scene("relay", async at => {
    await open(page, `${origin}/my/${fixture.nicolasToken}`)
    const card = page.getByRole("article", { name: new RegExp(`2e jeudi du mois · ${fixture.role}`) })
    await card.waitFor()
    await reveal(card)
    await at("Sur la carte de sa permanence")
    await tap(page, card.getByRole("button", { name: /^Passer la série à quelqu'un d'autre/ }))
    await at("Il écrit l’adresse")
    await fill(page, card.getByLabel("Adresse email de la personne"), sarah.email, 60)
    await tap(page, card.getByRole("button", { name: "Envoyer la proposition", exact: true }))
    const pending = card.getByText(/^Proposition envoyée\./)
    await pending.waitFor()
    await at("Tant qu’elle n’a pas accepté")
    await reveal(pending, "center")
  })

  let proposal = ""
  await scene("offer", async at => {
    const mail = await showEmail(page, mailbox, sarah.email, `${nicolas.firstName} ${surnameOf(nicolas.firstName)} te propose`, /^Voir la proposition$/)
    proposal = mail.href
    await at("Elle ouvre la proposition")
    await tap(page, mail.link)
    await open(page, proposal)
    await page.getByRole("heading", { level: 1, name: /te propose de reprendre son créneau$/ }).waitFor()
    await at("Elle voit toutes les dates")
    await reveal(page.getByRole("region", { name: "Les 6 dates qui passeraient à toi" }), "center")
  })

  await scene("accept", async at => {
    await fill(page, page.getByLabel("Prénom", { exact: true }), sarah.firstName, 60)
    await page.getByLabel("Nom", { exact: true }).fill(surnameOf(sarah.firstName))
    await tap(page, page.getByRole("button", { name: "Voir ce qui se passera", exact: true }))
    const outcome = page.getByRole("group", { name: "Ce qui se passera" })
    await outcome.waitFor()
    await reveal(outcome, "center")
    await at("Tout lui convient")
    await tap(page, outcome.getByRole("button", { name: "Accepter", exact: true }))
    await page.getByRole("heading", { level: 1, name: /^C'est fait/ }).waitFor()
  })

  await scene("done", async () => {
    await page.getByText(/^Toutes les dates du créneau sont à toi\./).waitFor()
  })

  await scene("outro", async () => {
    await page.screencast.showChapter("Absence ou passation", { description: "Libérer ses dates, ou les confier", duration: 6_000 })
  })
}
