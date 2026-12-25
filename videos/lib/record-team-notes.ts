// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

/**
 * Capture of TEAM_NOTES on a phone, on the organisation of scripts/seed-video-team-notes.ts: the
 * organiser turns the setting on, Sarah leaves a note during her shift, Lucas reads it before his,
 * then the organiser deletes an old one in « Jour J ». Every action is a real one on the real
 * pages. record.ts signs in as the organiser before the screencast. Every take needs a fresh seed.
 */
import type { Locator, Page } from "playwright"
import type { Cue } from "./sentence-timing"
import { notesFixture as fixture } from "./team-notes-fixture"

type Options = {
  page: Page
  base: string
  title: string
  scene: (id: string, action: (at: Cue) => Promise<void>) => Promise<void>
  tap: (page: Page, target: Locator) => Promise<void>
  settle: (page: Page) => Promise<void>
}

export const NOTES_OWNER_EMAIL = fixture.owner.email
const volunteerOrigin = `https://${fixture.slug}.benevol.app`

/** Brings a block under the top edge, so what is said is read in full on a phone. */
const reveal = (target: Locator, block: ScrollLogicalPosition = "start") =>
  target.evaluate((element, position) => {
    element.scrollIntoView({ block: position, behavior: "smooth" })
  }, block)

export async function recordTeamNotes({ page, base, title, scene, tap, settle }: Options) {
  const editPath = `${base}/admin/events/${fixture.eventId}/edit`
  const card = page.getByRole("region", { name: "Les mots de l'équipe" })
  const panel = page.getByRole("region", { name: "Mots entre équipes" })
  const personal = async (token: string) => {
    await page.goto(`${volunteerOrigin}/my/${token}`, { waitUntil: "domcontentloaded" })
    await page.evaluate(() => document.fonts?.ready)
    await card.waitFor()
  }
  await page.goto(editPath)
  await settle(page)

  await scene("hook", async () => {
    await page.screencast.showChapter(title, { description: "Les Mots entre équipes", duration: 2_800 })
  })

  await scene("enable", async at => {
    await at("C’est à vous")
    const box = page.getByRole("checkbox", { name: "Mots entre équipes", exact: true })
    if (await box.isChecked()) throw new Error("The setting must start off")
    await reveal(box, "center")
    await at(0.66) /* « cochez la case », inside the sentence */
    await tap(page, box)
    await at("Le choix s’enregistre")
    const saved = page.getByText(/^Modifications enregistrées à/).first()
    await saved.waitFor()
    await reveal(saved, "center")
  })

  await scene("write-hook", async () => {
    await personal(fixture.sarahToken)
    await page.screencast.showChapter("Plus de lait !", { description: "Sarah, au bar", duration: 1_500 })
  })

  await scene("write", async at => {
    await at("Sur sa page Mes inscriptions")
    await reveal(card)
    await at("Elle écrit ce qui manque")
    const field = card.getByLabel("Laisser un mot à l'équipe")
    await tap(page, field)
    await field.pressSequentially(fixture.newNote, { delay: 45 })
  })

  await scene("post", async at => {
    await reveal(card.getByText("N'écris rien de personnel ou de sensible sur quelqu'un."), "center")
    await at("Son mot sera signé")
    await at(0.7) /* once « signé de son prénom » is said: the note must be seen in the list before the cut */
    await tap(page, card.getByRole("button", { name: /^Laisser ce mot/ }))
    await page.getByText("Ton mot est enregistré.", { exact: true }).waitFor()
    await reveal(card)
  })

  await scene("read-hook", async () => {
    await personal(fixture.lucasToken)
    await page.screencast.showChapter("L’équipe suivante", { description: "Lucas, le lendemain", duration: 1_200 })
  })

  await scene("read", async at => {
    await at("Avant de venir")
    await page.waitForTimeout(700)
    const note = card.getByRole("listitem").filter({ hasText: fixture.newNote })
    await note.waitFor()
    await reveal(card)
  })

  await scene("who", async at => {
    await reveal(card.getByRole("heading", { name: "Les mots de l'équipe" }), "center")
    await at("Aucun email n’est envoyé")
    await reveal(card, "end")
  })

  await scene("organiser-hook", async () => {
    await page.goto(`${base}/admin/events/${fixture.eventId}/day-of`)
    await page.getByRole("heading", { level: 1 }).first().waitFor()
    await panel.waitFor()
  })

  await scene("organiser", async at => {
    await reveal(panel)
    await at("Un mot n’est plus utile")
    const old = panel.getByRole("listitem").filter({ hasText: fixture.oldNote })
    await tap(page, old.getByRole("button", { name: /^Supprimer/ }))
    await at("Supprimez-le")
    await tap(page, old.getByRole("button", { name: "Oui, supprimer", exact: true }))
    await panel.getByText("Mot supprimé.", { exact: true }).waitFor()
  })

  await scene("outro", async at => {
    await at("Et la prochaine équipe")
    await page.screencast.showChapter("Mots entre équipes", { description: "Paramètres, puis Informations", duration: 2_600 })
  })
}
