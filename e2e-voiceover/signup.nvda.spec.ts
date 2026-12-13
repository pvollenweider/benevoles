import { nvdaTest as test } from "@guidepup/playwright"
import { journeyHeaders, signUpJourney, type Reader } from "./journey"

test.use({ nvdaStartOptions: { capture: true }, extraHTTPHeaders: journeyHeaders() })

test("public sign-up journey, as NVDA reads it", async ({ page, browser, nvda }) => {
  await // NVDA's act() takes no time limit: the journey's own limit is ignored there.
  await signUpJourney(page, browser, nvda as unknown as Reader, "NVDA")
})
