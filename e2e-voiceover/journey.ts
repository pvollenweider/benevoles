import fs from "node:fs"
import path from "node:path"
import { expect, type Browser, type Locator, type Page } from "@playwright/test"
import { createPublicEvent, randomIp } from "../e2e/helpers/public-signup"

// Trial (#1707): what a screen reader says along the public sign-up journey. This records, it does
// not judge: the only assertions are that the journey itself completes. The transcript goes to
// <name>-results/ for a person to read. Shared by the VoiceOver (macOS) and NVDA (Windows) specs:
// Guidepup gives both the same commands.
//
// How each step is driven is written in the transcript (`by`):
// - "screen reader": the screen reader cursor was moved with its own commands, or the control was
//   activated with its activate command, or the text was typed through it;
// - "script": Playwright moved keyboard focus to the control (the screen reader follows keyboard
//   focus) or clicked it, because the screen reader action did not have the expected effect.

type Entry = { step: string; by: "screen reader" | "script"; action: string; spoken: string; item: string; note?: string }

/** The Guidepup commands the journey uses; VoiceOver and NVDA both have them. */
export type Reader = {
  next(): Promise<void>
  act(options?: { timeout?: number }): Promise<void>
  type(text: string, options?: { timeout?: number }): Promise<void>
  lastSpokenPhrase(): Promise<string>
  itemText(): Promise<string>
  spokenPhraseLog(): Promise<string[]>
  navigateToWebContent(): Promise<void>
}

export const journeyHeaders = () => ({ "x-forwarded-for": randomIp() })

export async function signUpJourney(page: Page, browser: Browser, reader: Reader, name: "VoiceOver" | "NVDA") {
  const OUT = path.join(process.cwd(), `${name.toLowerCase()}-results`)
  const transcript: Entry[] = []
  fs.mkdirSync(OUT, { recursive: true })
  const writeMarkdown = () => {
    const lines = [`# ${name}, public sign-up journey`, "", "| Step | Driven by | Action | Spoken | Note |", "| --- | --- | --- | --- | --- |",
      ...transcript.map((e) => `| ${e.step} | ${e.by} | ${e.action} | ${e.spoken.replace(/\|/g, "/").replace(/\s+/g, " ")} | ${e.note ?? ""} |`)]
    fs.writeFileSync(path.join(OUT, "transcript.md"), lines.join("\n") + "\n")
  }
  try {
  const save = () => fs.writeFileSync(path.join(OUT, "transcript.json"), JSON.stringify(transcript, null, 1))
  const pause = (ms: number) => page.waitForTimeout(ms)

  /** A screen reader that stopped answering must not hang the run: its answer is then recorded as such. */
  const answer = (p: Promise<string>) => Promise.race([p, new Promise<string>((r) => setTimeout(() => r("(no answer from the screen reader)"), 15_000))]).catch(() => "(no answer from the screen reader)")

  const heard = async (step: string, by: Entry["by"], action: string, note?: string) => {
    const entry: Entry = { step, by, action, spoken: await answer(reader.lastSpokenPhrase()), item: await answer(reader.itemText()), ...(note ? { note } : {}) }
    transcript.push(entry)
    save()
    return entry
  }

  /** Reads forward item by item until the same item comes back three times (end of content) or `max` moves. */
  const readThrough = async (step: string, max: number) => {
    let same = 0
    let last = ""
    for (let i = 0; i < max && same < 3; i++) {
      await Promise.race([reader.next(), new Promise((r) => setTimeout(r, 20_000))]).catch(() => undefined)
      const e = await heard(step, "screen reader", "next")
      same = e.spoken === last ? same + 1 : 0
      last = e.spoken
    }
  }

  /** Moves keyboard focus to a control (the screen reader follows it) and records what is announced. */
  const focusAndHear = async (step: string, target: Locator, what: string) => {
    await target.scrollIntoViewIfNeeded()
    await target.focus()
    await pause(900)
    return heard(step, "script", `focus ${what}`)
  }

  /** Activates the focused control with the screen reader; falls back to a click when `done` stays false. */
  const activate = async (step: string, target: Locator, what: string, done: () => Promise<boolean>) => {
    await focusAndHear(step, target, what)
    await reader.act({ timeout: 20_000 }).catch(() => undefined)
    await pause(1200)
    if (await done()) { await heard(step, "screen reader", `activate ${what}`); return }
    await target.click()
    await pause(1200)
    await heard(step, "script", `click ${what}`, "the activate command had no effect: clicked by the script instead")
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
  await reader.navigateToWebContent()
  await heard("1-event-page", "screen reader", "navigate to web content")
  await readThrough("1-event-page", 70)

  // 2. Choose a shift, then « Continuer ».
  const bar = page.getByRole("button", { name: /Buvette[^:]* : sélectionner/ }).first()
  await activate("2-choose-shift", bar, "the « Buvette » shift", async () => (await page.getByRole("button", { name: /Buvette/, pressed: true }).count()) > 0)
  const next = page.getByRole("button", { name: /^Continuer/ }).filter({ visible: true }).first()
  const firstName = page.getByLabel(/^Prénom/)
  await activate("2-choose-shift", next, "« Continuer »", () => firstName.isVisible())

  // 3. The form: where the screen reader lands, then every field in order.
  await pause(1000)
  await heard("3-form", "screen reader", "after « Continuer », without moving")
  await readThrough("3-form", 60)

  // 4. Send it empty: what is said about the error.
  const submit = page.getByRole("button", { name: "Confirmer mon inscription" })
  // Clicked by the script: on the first trial run VoiceOver stopped answering after VO-Space on
  // this button with the form empty (the browser's own validation bubble opens then).
  await submit.scrollIntoViewIfNeeded()
  await submit.click()
  await pause(2000)
  await heard("4-empty-form", "script", "click « Confirmer mon inscription » with the form empty")

  // 5. Fill it in, typing through the screen reader.
  const stamp = `${Date.now()}`
  const fill = async (field: Locator, what: string, text: string) => {
    await focusAndHear("5-fill", field, what)
    await reader.type(text, { timeout: 30_000 }).catch(() => undefined)
    await pause(500)
    if ((await field.inputValue()) !== text) {
      await field.fill(text)
      await heard("5-fill", "script", `fill ${what}`, "typing through the screen reader did not give the expected value: filled by the script instead")
    } else {
      await heard("5-fill", "screen reader", `type in ${what}`)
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
  await reader.act({ timeout: 20_000 }).catch(() => undefined)
  const done = page.getByRole("heading", { name: /Demande d'inscription reçue|Inscription/ }).first()
  try {
    await done.waitFor({ timeout: 15_000 })
    await pause(1500)
    await heard("6-confirm", "screen reader", "activate « Confirmer mon inscription »")
  } catch {
    await submit.click()
    await done.waitFor({ timeout: 30_000 })
    await pause(1500)
    await heard("6-confirm", "script", "click « Confirmer mon inscription »", "the activate command had no effect: clicked by the script instead")
  }
  // A new page: what was said on arrival is above. The cursor is then brought back into the page
  // (as after the first load) to read it from the top.
  await heard("7-confirmation", "script", `arrival, page title « ${await page.title()} », focus on ${await page.evaluate(() => document.activeElement?.tagName ?? "nothing")}`)
  await reader.navigateToWebContent()
  await heard("7-confirmation", "screen reader", "navigate to web content")
  await readThrough("7-confirmation", 60)

  } finally {
    // Written even when the journey stops half-way: a partial transcript is still worth reading.
    writeMarkdown()
    // Everything the screen reader said, in order, hints included.
    const log = await Promise.race([reader.spokenPhraseLog(), new Promise<string[]>((r) => setTimeout(() => r([]), 10_000))]).catch(() => [])
    fs.writeFileSync(path.join(OUT, "spoken-phrase-log.json"), JSON.stringify(log, null, 1))
  }
}
