import { devices } from "@playwright/test"
import { withGuidepup } from "@guidepup/playwright"

// Trial (#1707): the public sign-up journey read by the real VoiceOver of a macOS runner, driven
// by Guidepup. Separate from playwright.config.ts on purpose: these tests need a headed browser,
// a machine set up for screen reader automation (guidepup/setup-action), and take the keyboard,
// so they never run with the ordinary suite or on a developer's own machine by accident.
const PORT = process.env.E2E_PORT ?? "3100"
const baseURL = process.env.PLAYWRIGHT_BASE_URL ?? `http://localhost:${PORT}`

export default withGuidepup({
  testDir: "./e2e-voiceover",
  reportSlowTests: null,
  timeout: 15 * 60 * 1000,
  retries: 0,
  reporter: [["list"], ["html", { open: "never" }]],
  use: { baseURL, trace: "retain-on-failure", screenshot: "only-on-failure", locale: "fr-CH", timezoneId: "Europe/Zurich" },
  // Playwright's WebKit build, not Safari itself: the closest engine Guidepup can drive.
  projects: [{ name: "webkit", use: { ...devices["Desktop Safari"] } }],
  webServer: {
    // The workflow builds in its own step (with a larger heap: the type check runs out of memory on
    // a macOS runner otherwise) and sets E2E_SERVER=prebuilt.
    command: process.env.E2E_SERVER === "prebuilt" ? `npm run start -- -p ${PORT}` : `npm run build && npm run start -- -p ${PORT}`,
    url: baseURL,
    reuseExistingServer: false,
    timeout: 900_000,
  },
})
