import { nvdaTest as test } from "@guidepup/playwright"
import { journeyHeaders, signUpJourney } from "./journey"

test.use({ nvdaStartOptions: { capture: true }, extraHTTPHeaders: journeyHeaders() })

test("public sign-up journey, as NVDA reads it", async ({ page, browser, nvda }) => {
  await signUpJourney(page, browser, nvda, "NVDA")
})
