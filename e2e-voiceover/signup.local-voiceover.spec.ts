import { execFile } from "node:child_process"
import { test, type Page } from "@playwright/test"
import { journeyHeaders, signUpJourney, type Reader } from "./journey"

// Local run (#1707): the VoiceOver of this Mac, already started by its user, with « Allow VoiceOver
// to be controlled with AppleScript » ticked by them. Driven with VoiceOver's own AppleScript
// commands only: nothing is installed, no VoiceOver preference is touched, and VoiceOver is left
// running at the end. Run with SCREEN_READER=local-voiceover.

const vo = (line: string, timeout = 10_000) =>
  new Promise<string>((resolve, reject) => {
    execFile("/usr/bin/osascript", ["-e", `tell application "VoiceOver"\nwith transaction\n${line}\nend transaction\nend tell`], { timeout }, (err, out) =>
      err ? reject(err) : resolve(out.trim()))
  })

function localVoiceOver(page: Page): Reader & { stop(): void } {
  const log: string[] = []
  // Everything said, in order: the last phrase is read four times a second and kept when it changes.
  const timer = setInterval(() => {
    vo("return content of last phrase", 2_000).then((p) => { if (p && p !== log[log.length - 1]) log.push(p) }).catch(() => undefined)
  }, 250)
  return {
    next: async () => { await vo("tell vo cursor to move right") },
    act: async () => { await vo("tell vo cursor to perform action") },
    // Not typed through VoiceOver here (that needs a second system permission): the journey then
    // fills the field by script and says so in the transcript.
    type: async () => { throw new Error("typing through VoiceOver is not available in the local run") },
    lastSpokenPhrase: () => vo("return content of last phrase"),
    itemText: () => vo("return text under cursor of vo cursor"),
    spokenPhraseLog: async () => log,
    navigateToWebContent: async () => {
      // VoiceOver follows keyboard focus: a focusable marker at the very top brings its cursor into
      // the page, before the first real item.
      await page.bringToFront()
      // VoiceOver reads the frontmost application: the browser window must be it, not the terminal.
      await new Promise<void>((resolve) => execFile("/usr/bin/osascript", ["-e", 'tell application id "org.webkit.Playwright" to activate'], { timeout: 15_000 }, () => resolve()))
      await page.waitForTimeout(1500)
      await page.evaluate(() => {
        const m = document.createElement("span")
        m.id = "__vo_marker__"; m.tabIndex = -1; m.textContent = "Début de la page"
        m.style.cssText = "position:absolute;left:0;top:0;width:1px;height:1px;overflow:hidden"
        document.body.prepend(m); m.focus()
      })
      await page.waitForTimeout(1500)
      await vo("tell vo cursor to move right")
      await page.evaluate(() => document.getElementById("__vo_marker__")?.remove())
    },
    stop: () => clearInterval(timer),
  }
}

test.use({ extraHTTPHeaders: journeyHeaders() })

test("public sign-up journey, as the local VoiceOver reads it", async ({ page, browser }) => {
  const reader = localVoiceOver(page)
  try {
    await signUpJourney(page, browser, reader, "VoiceOver")
  } finally {
    reader.stop()
  }
})
