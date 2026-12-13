import fs from "node:fs"
import path from "node:path"
import { voiceOverTest as test } from "@guidepup/playwright"
import { expect, type Locator } from "@playwright/test"
import { createPublicEvent, randomIp } from "../e2e/helpers/public-signup"

// Trial (#1707): what VoiceOver says along the public sign-up journey. This spec records, it does
// not judge: the only assertions are that the journey itself completes. The transcript goes to
// voiceover-results/ for a person to read.
//
// How each step is driven is written in the transcript (`by`):
// - "voiceover": the VoiceOver cursor was moved with VO commands, or the control was activated
//   with VO-Space, or the text was typed through VoiceOver;
// - "script": Playwright moved keyboard focus to the control (VoiceOver follows keyboard focus)
//   or clicked it, because the VoiceOver action did not have the expected effect.

const OUT = path.join(process.cwd(), "voiceover-results")

type Entry = { step: string; by: "voiceover" | "script"; action: string; spoken: string; item: string; note?: string }
const transcript: Entry[] = []

test.use({ voiceOverStartOptions: { capture: true }, extraHTTPHeaders: { "x-forwarded-for": randomIp() } })

test("public sign-up journey, as VoiceOver reads it", async ({ page, browser, voiceOver }) => {
  fs.mkdirSync(OUT, { recursive: true })
  const save = () => fs.writeFileSync(path.join(OUT, "transcript.json"), JSON.stringify(transcript, null, 1))
  const pause = (ms: number) => page.waitForTimeout(ms)

  const heard = async (step: string, by: Entry["by"], action: string, note?: string) => {
    const entry: Entry = { step, by, action, spoken: await voiceOver.lastSpokenPhrase(), item: await voiceOver.itemText(), ...(note ? { note } : {}) }
    transcript.push(entry)
    save()
    return entry
  }

  /** Reads forward with VO-Right until the same item comes back three times (end of content) or `max` moves. */
  const readThrough = async (step: string, max: number) => {
    let same = 0
    let last = ""
    for (let i = 0; i < max && same < 3; i++) {
      await voiceOver.next()
      const e = await heard(step, "voiceover", "next")
      same = e.spoken === last ? same + 1 : 0
      last = e.spoken
    }
  }

  /** Moves keyboard focus to a control (VoiceOver follows it) and records what is announced. */
  const focusAndHear = async (step: string, target: Locator, what: string) => {
    await target.scrollIntoViewIfNeeded()
    await target.focus()
    await pause(900)
    return heard(step, "script", `focus ${what}`)
  }

  /** Activates the focused control with VO-Space; falls back to a click when `done` stays false. */
  const activate = async (step: string, target: Locator, what: string, done: () => Promise<boolean>) => {
    await focusAndHear(step, target, what)
    await voiceOver.act({ timeout: 20_000 }).catch(() => undefined)
    await pause(1200)
    if (await done()) { await heard(step, "voiceover", `activate ${what}`); return }
    await target.click()
    await pause(1200)
    await heard(step, "script", `click ${what}`, "VO-Space had no effect: clicked by the script instead")
    expect(await done(), `${what} activated`).toBe(true)
  }

  const event = await createPublicEvent(browser, `Fête du village ${Date.now()}`, [
    { label: "Montage", startTime: "08:00", endTime: "10:00", capacity: 2 },
    { label: "Buvette", startTime: "10:00", endTime: "12:00" },
    { label: "Accueil et billetterie des spectacles", startTime: "12:00", endTime: "15:30" },
  ])

  // 1. Event page, read from the top.
  await page.goto(`/${event.slug}?org=default`, { waitUntil: "load" })
  await page.getByRole("heading", { level: 1 }).waitFor()
  await voiceOver.navigateToWebContent()
  await heard("1-event-page", "voiceover", "navigate to web content")
  await readThrough("1-event-page", 70)

  // 2. Choose a shift, then « Continuer ».
  const bar = page.getByRole("button", { name: /Buvette[^:]* : sélectionner/ }).first()
  await activate("2-choose-shift", bar, "the « Buvette » shift", async () => (await page.getByRole("button", { name: /Buvette/, pressed: true }).count()) > 0)
  const next = page.getByRole("button", { name: /^Continuer/ }).filter({ visible: true }).first()
  const firstName = page.getByLabel(/^Prénom/)
  await activate("2-choose-shift", next, "« Continuer »", () => firstName.isVisible())

  // 3. The form: where VoiceOver lands, then every field in order.
  await pause(1000)
  await heard("3-form", "voiceover", "after « Continuer », without moving")
  await readThrough("3-form", 60)

  // 4. Send it empty: what is said about the error.
  const submit = page.getByRole("button", { name: "Confirmer mon inscription" })
  // Clicked by the script: on the first trial run VoiceOver stopped answering after VO-Space on
  // this button with the form empty (the browser's own validation bubble opens then).
  await submit.scrollIntoViewIfNeeded()
  await submit.click()
  await pause(2000)
  await heard("4-empty-form", "script", "click « Confirmer mon inscription » with the form empty")

  // 5. Fill it in, typing through VoiceOver.
  const stamp = `${Date.now()}`
  const fill = async (field: Locator, what: string, text: string) => {
    await focusAndHear("5-fill", field, what)
    await voiceOver.type(text, { timeout: 30_000 }).catch(() => undefined)
    await pause(500)
    if ((await field.inputValue()) !== text) {
      await field.fill(text)
      await heard("5-fill", "script", `fill ${what}`, "typing through VoiceOver did not give the expected value: filled by the script instead")
    } else {
      await heard("5-fill", "voiceover", `type in ${what}`)
    }
  }
  await fill(firstName, "« Prénom »", "Aline")
  await fill(page.getByLabel(/^Nom/), "« Nom »", `Dubois${stamp}`)
  await fill(page.getByLabel(/^Email/), "« Email »", `aline.dubois.${stamp}@example.org`)

  const charter = page.getByRole("checkbox", { name: /convention des bénévoles/ })
  const consent = page.getByRole("checkbox", { name: /utilise mes données/ })
  await activate("5-fill", charter, "the convention checkbox", () => charter.isChecked())
  await activate("5-fill", consent, "the consent checkbox", () => consent.isChecked())

  // 6. Confirm, and what is announced on arrival.
  await focusAndHear("6-confirm", submit, "« Confirmer mon inscription »")
  await voiceOver.act({ timeout: 20_000 }).catch(() => undefined)
  const done = page.getByRole("heading", { name: /Demande d'inscription reçue|Inscription/ }).first()
  try {
    await done.waitFor({ timeout: 15_000 })
    await pause(1500)
    await heard("6-confirm", "voiceover", "activate « Confirmer mon inscription »")
  } catch {
    await submit.click()
    await done.waitFor({ timeout: 30_000 })
    await pause(1500)
    await heard("6-confirm", "script", "click « Confirmer mon inscription »", "VO-Space had no effect: clicked by the script instead")
  }
  await readThrough("7-confirmation", 25)

  // Everything VoiceOver said, in order, hints included.
  fs.writeFileSync(path.join(OUT, "spoken-phrase-log.json"), JSON.stringify(await voiceOver.spokenPhraseLog(), null, 1))
  const lines = ["# VoiceOver, public sign-up journey", "", "| Step | Driven by | Action | Spoken | Note |", "| --- | --- | --- | --- | --- |",
    ...transcript.map((e) => `| ${e.step} | ${e.by} | ${e.action} | ${e.spoken.replace(/\|/g, "/").replace(/\s+/g, " ")} | ${e.note ?? ""} |`)]
  fs.writeFileSync(path.join(OUT, "transcript.md"), lines.join("\n") + "\n")
})
