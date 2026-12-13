import { devices } from "@playwright/test"

// Trial (#1707): the public sign-up journey read by the real VoiceOver of a macOS runner, driven
// by Guidepup. Separate from playwright.config.ts on purpose: these tests need a headed browser,
// a machine set up for screen reader automation (guidepup/setup-action), and take the keyboard,
// so they never run with the ordinary suite or on a developer's own machine by accident.
const PORT = process.env.E2E_PORT ?? "3100"
const baseURL = process.env.PLAYWRIGHT_BASE_URL ?? `http://localhost:${PORT}`
// SCREEN_READER=nvda on a Windows runner (NVDA with Chromium); VoiceOver with WebKit otherwise.
const nvda = process.env.SCREEN_READER === "nvda"
// SCREEN_READER=local-voiceover: the VoiceOver already running on this Mac, without Guidepup.
const local = process.env.SCREEN_READER === "local-voiceover"
// Guidepup is installed by the workflow only: loaded when a Guidepup run asks for it.
// eslint-disable-next-line @typescript-eslint/no-require-imports
const withGuidepup: <T>(config: T) => T = local ? (config) => config : require("@guidepup/playwright").withGuidepup

export default withGuidepup({
  testDir: "./e2e-voiceover",
  testMatch: nvda ? "**/*.nvda.spec.ts" : local ? "**/*.local-voiceover.spec.ts" : "**/signup.voiceover.spec.ts",
  reportSlowTests: null,
  timeout: 10 * 60 * 1000,
  retries: 0,
  workers: 1,
  reporter: [["list"], ["html", { open: "never" }]],
  use: { baseURL, ...(local ? { headless: false } : {}), trace: "retain-on-failure", screenshot: "only-on-failure", locale: "fr-CH", timezoneId: "Europe/Zurich" },
  // VoiceOver: Playwright's WebKit build, not Safari itself, the closest engine Guidepup can drive.
  projects: nvda ? [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }] : [{ name: "webkit", use: { ...devices["Desktop Safari"] } }],
  webServer: {
    // The workflow builds in its own step (with a larger heap: the type check runs out of memory on
    // a macOS runner otherwise) and sets E2E_SERVER=prebuilt.
    command: process.env.E2E_SERVER === "prebuilt" ? `npm run start -- -p ${PORT}` : `npm run build && npm run start -- -p ${PORT}`,
    url: baseURL,
    reuseExistingServer: false,
    timeout: 900_000,
  },
})
