// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only
import type { Page, Locator } from "playwright"
import { execFile } from "node:child_process"
import { promisify } from "node:util"
import { PrismaClient } from "../../src/generated/prisma/client"
import { pgAdapter } from "../../src/lib/prisma-adapter"
import { registrationToken } from "../../src/lib/token-vault"
import { ORG_EMAIL_SCOPE_SENTENCE } from "../../src/lib/org-personal-page"
import { readFile, writeFile } from "node:fs/promises"
import path from "node:path"
import type { Cue } from "./sentence-timing"
import { fullNameOf, surnameOf } from "./fixture-names"

type Scene = (id: string, action: (at: Cue) => Promise<void>) => Promise<void>
type Mail = { ID: string; To: { Address: string }[] }
export async function recordLastMinute(options: { page: Page; base: string; directory: string; title: string; scene: Scene; tap: (page: Page, locator: Locator) => Promise<void>; settle: (page: Page) => Promise<void> }) {
  const { page, base, directory, title, scene, tap, settle } = options
  if (!process.env.DATABASE_URL?.includes("benevoles_video")) throw new Error("Local video database required")
  const proof = JSON.parse(await readFile(path.join(directory, "functional-checks.json"), "utf8"))
  const mailProof = JSON.parse(await readFile(path.join(directory, "mail-checks.json"), "utf8"))
  if (!proof.priorAttendancePreserved || !proof.actualCausalJournal || !mailProof.schedulePendingExcluded) throw new Error("Actual functional and SMTP preflight required")
  const db = new PrismaClient({ adapter: pgAdapter(process.env.DATABASE_URL) })
  const flushOutbox = () => promisify(execFile)(process.execPath, ["--import", "tsx", path.join(path.dirname(process.env.TSX_TSCONFIG_PATH ?? path.resolve("tsconfig.json")), "videos/tools/flush-last-minute-outbox.ts")], { env: process.env })
  const eventId = "video-last-minute-event", url = `${base}/admin/events/${eventId}`
  const go = async (target: string) => { await page.goto(target); await settle(page) }
  const write = async (field: Locator, value: string) => {
    await tap(page, field)
    if (["time", "date"].includes(await field.getAttribute("type") ?? "")) { await field.fill(value); if (await field.inputValue() !== value) throw new Error("Actual native date/time entry differs"); return }
    await field.press("ControlOrMeta+A"); await field.pressSequentially(value, { delay: 110 })
  }
  const reg = (n: number) => db.registration.findUniqueOrThrow({ where: { id: `video-last-minute-registration-${n}` } })
  const inbox = async (): Promise<Mail[]> => (await (await page.request.get("http://localhost:48026/api/v1/messages?limit=1000")).json()).messages
  const findNewMail = async (prior: Set<string>, recipient: string, expected: string[]) => {
    // Off-screen delivery ellipse: make only this fixture’s pending rows due, then use the real cron.
    await flushOutbox()
    let found: Mail | undefined
    for (let attempt = 0; attempt < 40 && !found; attempt++) {
      for (const mail of (await inbox()).filter(mail => !prior.has(mail.ID) && mail.To.some(to => to.Address === recipient))) {
        const detail = await (await page.request.get(`http://localhost:48026/api/v1/message/${mail.ID}`)).json() as { Text: string }
        if (expected.every(text => detail.Text.includes(text))) { found = mail; break }
      }
      if (!found) await page.waitForTimeout(250)
    }
    if (!found) throw new Error("Expected newly received actual email missing")
    return found.ID
  }
  const showMail = async (id: string, expected: string) => {
    await go(`http://localhost:48026/view/${id}`)
    await page.frameLocator("iframe").getByText(expected, { exact: false }).filter({ visible: true }).first().waitFor()
  }
  const openNewMail = async (prior: Set<string>, recipient: string, expected: string[]) => {
    const id = await findNewMail(prior, recipient, expected)
    await showMail(id, expected[0])
    return id
  }
  const showOrganisationLink = async () => {
    const body = page.frameLocator("iframe")
    const link = body.getByRole("link", { name: "Mes inscriptions", exact: true })
    if (!(await link.getAttribute("href"))?.includes("/mes-inscriptions/")) throw new Error("Missing organisation link")
    const scope = body.getByText(ORG_EMAIL_SCOPE_SENTENCE("Formation — imprévus"), { exact: true })
    await scope.evaluate(element => element.scrollIntoView({ block: "center", behavior: "instant" }))
    for (const field of [link, scope]) {
      const box = await field.boundingBox()
      if (!box || box.y < 264 || box.y + box.height > 800) throw new Error("Organisation link or scope is outside the Mailpit crop")
    }
  }
  const registrations = async () => { await go(`${url}/registrations`) }
  const shifts = async () => { await go(`${url}/shifts`); await tap(page, page.getByRole("button", { name: "Liste", exact: true })) }
  const coverage = async () => { await go(`${url}/staffing`); await page.getByRole("heading", { name: "Où manque-t-il du monde ?", exact: true }).waitFor() }
  const checks: Record<string, unknown> = { audiovisualValidated: false, humanAgreement: "Demonstration assumption, not recorded consent" }
  try {
    const aline = await reg(0), nicolas = await reg(1), priorAttendance = (await reg(5)).checkedInAt
    if (aline.status !== "active" || nicolas.status !== "waiting" || !priorAttendance || await db.notificationOutbox.count({ where: { organizationId: "video-last-minute" } })) throw new Error("Fresh dedicated fixture required before capture")
    await go(url)
    await scene("welcome", async () => { await page.screencast.showChapter(title, { description: "Vérifier, prévenir, contrôler le résultat", duration: 11500 }) })
    await scene("withdrawal", async at => {
      const prior = new Set((await inbox()).map(mail => mail.ID))
      await go(`${base}/my/${registrationToken.reveal(aline)}`)
      await at("Depuis son lien personnel"); await tap(page, page.getByRole("button", { name: "Annuler le créneau Accueil du matin", exact: true }))
      const withdrawal = page.waitForResponse(response => response.url().includes("/api/public/registrations/") && response.request().method() === "DELETE")
      await at("C'est un retrait individuel"); await tap(page, page.getByRole("alertdialog").getByRole("button", { name: "Oui, annuler", exact: true }))
      if (!(await withdrawal).ok()) throw new Error("Actual public withdrawal failed")
      await at("Revenons dans les inscriptions côté"); await registrations()
      if ((await reg(0)).status !== "cancelled" || (await reg(1)).status !== "offered") throw new Error("Actual withdrawal and offer missing")
      await at("Ouvrons le vrai email reçu"); checks.offerMail = await openNewMail(prior, "video.last-minute.person.1@example.org", ["Accueil du matin"])
      const offer = page.frameLocator("iframe").getByRole("link", { name: "Confirmer ma participation", exact: true })
      const offerUrl = await offer.getAttribute("href")
      if (!offerUrl || !/^\/waitlist\/[^/]+\/confirm$/.test(new URL(offerUrl).pathname)) throw new Error("The offer must keep its own confirmation link")
    })
    await scene("offer", async at => {
      await go(`${base}/my/${registrationToken.reveal(nicolas)}`)
      const take = page.getByRole("link", { name: "Prendre la place : Accueil du matin", exact: true })
      await take.waitFor(); await at("Ouvrons son lien et acceptons"); await tap(page, take)
      // The offer page only shows the offer (#1044): its button accepts it.
      await tap(page, page.getByRole("button", { name: "Prendre la place", exact: true }))
      await page.getByRole("heading", { name: "Place confirmée !", exact: true }).waitFor()
      await at("Maintenant seulement, sa participation est"); await registrations()
      if ((await reg(1)).status !== "active") throw new Error("Offer acceptance not active")
      await page.getByRole("row").filter({ hasText: fullNameOf("Nicolas") }).scrollIntoViewIfNeeded()
      checks.offerConfirmed = true
    })
    await scene("coverage", async at => {
      await coverage()
      await page.locator('section[aria-labelledby="staffing-full"]').scrollIntoViewIfNeeded()
      await at("Lisons le poste, la date"); await page.locator('section[aria-labelledby="staffing-underfilled"]').scrollIntoViewIfNeeded()
      await page.locator('section[aria-labelledby="staffing-underfilled"]').getByRole("link", { name: /^Logistique ·/ }).waitFor()
      await at("Un total de personnes inscrites"); await page.locator('section[aria-labelledby="staffing-overview"]').scrollIntoViewIfNeeded()
    })
    await scene("share", async at => {
      const row = page.locator('section[aria-labelledby="staffing-underfilled"]').getByRole("listitem").filter({
        has: page.getByRole("link", { name: /^Logistique · Installation du matériel/ }),
      })
      await row.evaluate(shift => shift.scrollIntoView({ block: "center" }))
      await at("Depuis ce créneau, ouvrez")
      await tap(page, row.getByRole("button", { name: /^Partager ce créneau pour/ }))
      const dialog = page.getByRole("dialog", { name: "Partager ce créneau", exact: true })
      await dialog.getByText(/^https:\/\/formation-imprevus\.benevol\.app\//).waitFor()
      await at("Cliquez sur Copier le lien")
      await tap(page, dialog.getByRole("button", { name: "Copier le lien", exact: true }))
      await dialog.getByText("Lien copié.", { exact: true }).waitFor()
      await dialog.getByRole("checkbox", { name: /^Accepter une inscription même si/ }).waitFor()
      checks.tomorrowShiftLinkCopied = true
    })
    await tap(page, page.getByRole("dialog", { name: "Partager ce créneau", exact: true }).getByRole("button", { name: "Fermer", exact: true }))
    await scene("availability", async at => {
      await go(`${base}/admin/members`)
      await write(page.getByPlaceholder("Rechercher (nom, email, téléphone)…"), "Zoé")
      await at("Ce renseignement aide à lui"); await page.getByRole("row").filter({ hasText: fullNameOf("Zoé") }).scrollIntoViewIfNeeded()
      await at("il ne l'inscrit pas automatiquement"); await tap(page, page.getByRole("button", { name: `Modifier ${fullNameOf("Zoé")}`, exact: true }))
      const note = page.getByLabel(/Sauf \/ à savoir/)
      await note.scrollIntoViewIfNeeded()
      if (await note.inputValue() !== "Peut aussi aider en début d'après-midi après confirmation.") throw new Error("Actual availability note missing")
      if (!await page.getByRole("checkbox", { name: "Matin", exact: true }).isChecked()) throw new Error("Actual morning availability missing")
      await at("Regardons aussi ses inscriptions pour"); await tap(page, page.getByRole("dialog").getByRole("button", { name: "Annuler", exact: true }))
      await at("Si la mission demande un"); await go(`${base}/admin/members/video-last-minute-person-2`)
      await page.getByRole("heading", { name: `Activité de ${fullNameOf("Zoé")}`, exact: true }).waitFor()
      await page.getByText("Accueil du soir", { exact: false }).first().scrollIntoViewIfNeeded()
      // Generate the real offer off screen, then open only its volunteer-facing link.
      const prior = new Set((await inbox()).map(mail => mail.ID))
      const offered = await page.request.post(`${url.replace("/admin/events/", "/api/admin/events/")}/open-shifts`, { data: { shiftIds: ["video-last-minute-shift-1"], volunteerIds: ["video-last-minute-person-4"], note: "Une place pour aider au matériel.", includeDeclined: false, registeredToday: false, push: false, dryRun: false } })
      if (!offered.ok()) throw new Error("Actual open-shift email request failed")
      await flushOutbox()
      let declineLink: string | undefined
      for (let attempt = 0; attempt < 40 && !declineLink; attempt++) {
        for (const mail of (await inbox()).filter(mail => !prior.has(mail.ID) && mail.To.some(to => to.Address === "video.last-minute.person.4@example.org"))) {
          const detail = await (await page.request.get(`http://localhost:48026/api/v1/message/${mail.ID}`)).json() as { Text: string }
          declineLink = detail.Text.match(/https?:\/\/[^\s<>]+\/ne-peux-pas\/[^\s<>]+/)?.[0]
        }
        if (!declineLink) await page.waitForTimeout(250)
      }
      if (!declineLink) throw new Error("Actual shift refusal link missing from email")
      await at("Depuis le lien de l'email On cherche encore du monde")
      await go(declineLink)
      await tap(page, page.getByRole("button", { name: "Confirmer que je ne peux pas", exact: true }))
      await page.getByRole("status").filter({ hasText: "C'est noté" }).waitFor()
      await at("Dans Chercher des bénévoles")
      await go(`${url}/staffing/search?shift=video-last-minute-shift-1`)
      const sarah = page.getByRole("listitem").filter({ has: page.getByRole("checkbox", { name: fullNameOf("Sarah"), exact: true }) })
      await sarah.getByText(/^A répondu non le/).scrollIntoViewIfNeeded()
      checks.shiftDeclineVisibleWithoutRemoval = true
    })
    await scene("message", async at => {
      const prior = new Set((await inbox()).map(mail => mail.ID))
      await go(`${url}/message`)
      await tap(page, page.getByRole("radio", { name: "Les bénévoles d'un créneau", exact: true }))
      await page.getByLabel("Créneau", { exact: true }).selectOption("video-last-minute-shift-1")
      await write(page.getByLabel(/^Objet(?: \*)?$/), "Un coup de main pour la logistique ?")
      await write(page.getByLabel(/^Message(?: \*)?$/), "Il reste une place de 12h à 14h. Connais-tu quelqu'un qui pourrait aider ? Merci !")
      await at("Ouvrons l'aperçu"); await tap(page, page.getByRole("button", { name: "Voir l'aperçu et envoyer", exact: true }))
      await at("Passons à la confirmation")
      await tap(page, page.getByRole("dialog").getByRole("button", { name: /^Envoyer à/ }))
      await at("Confirmons l'envoi")
      await tap(page, page.getByRole("dialog").getByRole("button", { name: "Confirmer l'envoi", exact: true }))
      const targetedMail = await findNewMail(prior, "video.last-minute.person.3@example.org", ["Connais-tu quelqu'un"])
      await at("Ouvrons le vrai email reçu."); await showMail(targetedMail, "Connais-tu quelqu'un")
      await at("Le bouton Mes inscriptions rassemble"); await showOrganisationLink()
      checks.targetedMail = targetedMail
      await at("Ce message ne crée aucune")
      await at("Ouvrons l'ajout manuel"); await registrations()
      await tap(page, page.getByRole("button", { name: "+ Ajouter manuellement", exact: true }))
      await at("Saisissons le prénom et le nom")
      await write(page.getByLabel(/^Prénom(?: \*)?$/), "Zoé")
      await write(page.getByLabel(/^Nom(?: \*)?$/), surnameOf("Zoé"))
      await at("Entrez ensuite l'adresse email")
      const email = page.getByLabel("Email", { exact: true })
      await tap(page, email)
      await email.fill("video.last-minute.person.2@example.org")
      await at("Choisissons le créneau de logistique"); await tap(page, page.getByRole("combobox", { name: "Créneau", exact: true }))
      await tap(page, page.getByRole("option", { name: /12h–14h, Logistique/ }))
      const addition = page.waitForResponse(response => response.url().endsWith("/api/admin/registrations") && response.request().method() === "POST")
      await tap(page, page.getByRole("button", { name: "Ajouter", exact: true }))
      if (!(await addition).ok()) throw new Error("Actual manual add request failed")
      if (await db.registration.count({ where: { shiftId: "video-last-minute-shift-1", status: "active" } }) !== 2) throw new Error("Actual manual add failed")
      await at("Enfin, revenons à la couverture"); await coverage(); checks.logisticsFilled = true
    })
    await scene("need", async at => {
      await at("Sur la page Jour J")
      await go(`${url}/day-of`)
      await tap(page, page.getByRole("button", { name: "Ajouter un besoin", exact: true }))
      await at("Indiquons le poste Renfort matériel")
      await write(page.getByLabel(/^Poste/).first(), "Renfort matériel")
      // Keep the real form's proposed window, including its supported midnight
      // crossing; never fabricate the clock or reject an otherwise valid hour.
      const startClock = await page.getByLabel(/^Début/).inputValue()
      const endClock = await page.getByLabel(/^Fin/).inputValue()
      if (!/^\d{2}:\d{2}$/.test(startClock) || !/^\d{2}:\d{2}$/.test(endClock) || startClock === endClock) throw new Error("Actual need form must propose a valid nonzero window")
      await write(page.getByLabel(/^Début/), startClock)
      await write(page.getByLabel(/^Fin/), endClock)
      await write(page.getByLabel(/^Places/), "1")
      await at("Ajouter le créneau enregistre d'abord le besoin")
      await tap(page, page.getByRole("button", { name: "Ajouter le créneau", exact: true }))
      await page.getByRole("heading", { name: "Étape 2 sur 2 : prévenir", exact: true }).waitFor()
      await at("Inscrits aujourd'hui est déjà coché")
      if (!await page.getByRole("checkbox", { name: "Inscrits aujourd'hui", exact: true }).isChecked() || !await page.getByRole("checkbox", { name: "Envoyer aussi une notification sur le téléphone", exact: true }).isChecked()) throw new Error("Day-of defaults differ")
      await page.waitForTimeout(1400) // Mid-sentence: show the phone option on « comme la notification ».
      await page.getByRole("checkbox", { name: "Envoyer aussi une notification sur le téléphone", exact: true }).scrollIntoViewIfNeeded()
      await at("Sélectionnons une personne proposée")
      await tap(page, page.getByRole("checkbox", { name: fullNameOf("Emma"), exact: true }))
      await tap(page, page.getByRole("button", { name: "Voir l'aperçu et envoyer", exact: true }))
      const preview = page.getByRole("dialog", { name: "Aperçu de l'email", exact: true })
      await preview.waitFor()
      await page.waitForTimeout(2300) // Leave time to read while the narration says « vérifions l'aperçu ».
      await tap(page, preview.getByRole("button", { name: /^Envoyer à/ }))
      await page.getByRole("heading", { name: "Email envoyé à 1 personne", exact: true }).waitFor()
      await at("L'email propose le créneau")
      const need = await db.shift.findFirstOrThrow({ where: { eventId, roleName: "Renfort matériel" } })
      if (await db.registration.count({ where: { shiftId: need.id } })) throw new Error("Offering the need created an unexpected registration")
      checks.dayOfNeed = { shiftId: need.id, createdBeforeSend: true, registeredToday: true, pushRequested: true, actualProposedStart: startClock, actualProposedEnd: endClock }
    })
    await scene("schedule", async at => {
      const prior = new Set((await inbox()).map(mail => mail.ID))
      await shifts()
      await at("Ouvrons le créneau concerné et")
      await tap(page, page.getByRole("row").filter({ hasText: "Réception du matériel" }).getByRole("button", { name: /^Modifier le créneau / }))
      await at("Décalons les deux heures, puis")
      await write(page.getByLabel(/^Début(?: \*)?$/), "14:30")
      await write(page.getByLabel(/^Fin(?: \*)?$/), "16:30")
      await at("L'application prévient les personnes déjà"); await tap(page, page.getByRole("button", { name: "Enregistrer", exact: true }))
      await page.getByRole("row").filter({ hasText: "Réception du matériel" }).getByText("14:30–16:30", { exact: true }).waitFor()
      const changedMail = await findNewMail(prior, "video.last-minute.person.4@example.org", ["14:00–16:00", "14:30–16:30"])
      await at("Lisons l'ancien et le nouvel"); await showMail(changedMail, "14:00–16:00")
      await at("Le bouton Mes inscriptions ouvre"); await showOrganisationLink()
      checks.changedMail = changedMail
      await at("Revenons au planning"); await shifts()
      await page.getByRole("row").filter({ hasText: "Réception du matériel" }).scrollIntoViewIfNeeded()
    })
    await scene("cancel", async at => {
      const prior = new Set((await inbox()).map(mail => mail.ID))
      await at("Ouvrons la confirmation et prenons")
      await tap(page, page.getByRole("row").filter({ hasText: "Caisse de la petite scène" }).getByRole("button", { name: /^Supprimer le créneau / }))
      if ((await reg(5)).status !== "active" || (await reg(6)).status !== "requested") throw new Error("Actual confirmed and requested registrations required for the explanatory caption")
      await page.evaluate(() => {
        const caption = document.createElement("div")
        caption.id = "video-cancellation-explanation"
        caption.textContent = "1 inscription confirmée + 1 demande à valider : toutes deux seront annulées."
        caption.style.cssText = "position:fixed;bottom:18px;left:10%;width:80%;padding:14px 20px;box-sizing:border-box;background:#172033;color:white;border-radius:10px;text-align:center;font:18px/1.4 Arial,sans-serif;z-index:2147483647;pointer-events:none"
        document.body.append(caption)
      })
      const cancellation = page.waitForResponse(response => response.url().endsWith("/shifts/video-last-minute-shift-3") && response.request().method() === "DELETE")
      await at(0.37) /* mid-sentence */; await page.evaluate(() => document.getElementById("video-cancellation-explanation")?.remove())
      await tap(page, page.getByRole("alertdialog").getByRole("button", { name: /^Supprimer/ }))
      if (!(await cancellation).ok()) throw new Error("Actual cancellation request failed")
      if ((await reg(5)).status !== "cancelled" || (await reg(6)).status !== "cancelled" || (await reg(5)).checkedInAt?.getTime() !== priorAttendance.getTime()) throw new Error("Actual cancellation did not retain attendance")
      await at("Une demande en attente de"); await go(`${url}/log`)
      await page.locator("#panel-explore > div > div").filter({ hasText: "Caisse" }).first().scrollIntoViewIfNeeded()
      const cancelledMail = await findNewMail(prior, "video.last-minute.person.5@example.org", ["Caisse de la petite scène"])
      await at("Ouvrons le courrier d'annulation"); await showMail(cancelledMail, "Caisse de la petite scène")
      await page.frameLocator("iframe").getByRole("link", { name: "Voir les créneaux disponibles", exact: true }).waitFor()
      checks.cancelledMail = cancelledMail
      await at("Annuler n'est pas simplement fermer"); await registrations()
      checks.cancelledActiveAndRequested = true; checks.priorAttendancePreserved = true; checks.confirmedAndRequestedCaption = true
    })
    await scene("journal", async at => {
      await go(`${url}/log`)
      await page.locator("#panel-explore > div > div").first().waitFor()
      await at("Le mode Récit peut montrer"); await page.locator("#panel-explore > div > div").last().scrollIntoViewIfNeeded()
      await at("Deux lignes proches dans le"); await tap(page, page.getByRole("tab", { name: "Récit", exact: true }))
      const root = await db.eventLog.findFirstOrThrow({ where: { eventId, action: "registration.cancelled", entityId: aline.id }, orderBy: { createdAt: "asc" } })
      const response = await page.request.get(`${url.replace("/admin/events/", "/api/admin/events/")}/log/candidates?kind=story`)
      const candidate = (await response.json()).candidates.find((item: { logId: string }) => item.logId === root.id) as { label: string } | undefined
      if (!candidate) throw new Error("Actual withdrawal story candidate missing")
      await at("Le journal aide l'équipe à"); await tap(page, page.locator("#panel-story").getByRole("button", { name: candidate.label, exact: true }))
      checks.actualCausalStory = true
    })
    await scene("result", async at => {
      await coverage()
      if (await page.locator('section[aria-labelledby="staffing-underfilled"]').getByRole("link", { name: /Logistique|Caisse/ }).count()) throw new Error("Filled or cancelled mission still shown as missing")
      await registrations()
      await at("Nicolas a accepté sa place")
      await page.getByRole("row").filter({ hasText: fullNameOf("Nicolas") }).scrollIntoViewIfNeeded()
      await at(0.22) /* mid-sentence */; await page.getByRole("row").filter({ hasText: fullNameOf("Zoé") }).first().scrollIntoViewIfNeeded()
      await at("Nous avons vérifié les résultats"); await shifts()
      await page.getByRole("row").filter({ hasText: "Réception du matériel" }).getByText("14:30–16:30", { exact: true }).waitFor()
      if (await page.getByRole("row").filter({ hasText: "Caisse de la petite scène" }).count()) throw new Error("Cancelled shift remains in the current list")
      await at("En cas d'imprévu "); await coverage()
    })
    await writeFile(path.join(directory, "capture-checks.json"), JSON.stringify({ checkedAt: new Date().toISOString(), ...checks }, null, 2))
  } finally { await db.$disconnect() }
}
