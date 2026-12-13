import { voiceOverTest as test } from "@guidepup/playwright"
import { journeyHeaders, signUpJourney } from "./journey"

test.use({ voiceOverStartOptions: { capture: true }, extraHTTPHeaders: journeyHeaders() })

test("public sign-up journey, as VoiceOver reads it", async ({ page, browser, voiceOver }) => {
  await signUpJourney(page, browser, voiceOver, "VoiceOver")
})
