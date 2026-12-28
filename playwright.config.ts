import { defineConfig, devices } from "@playwright/test"

const PORT = process.env.E2E_PORT ?? "3100"
const baseURL = process.env.PLAYWRIGHT_BASE_URL ?? `http://localhost:${PORT}`

export default defineConfig({
  testDir: "./e2e",
  fullyParallel: false, // shared Postgres + Mailpit inbox — keep specs sequential
  workers: 1,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [["github"], ["html", { open: "never" }]] : "list",

  use: {
    baseURL,
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
  },

  // Two projects:
  // - "chromium": the whole suite, desktop Chrome. It skips e2e/mobile/, whose specs use touch
  //   (tap()) and need a touch-enabled mobile context.
  // - "webkit-iphone": only e2e/mobile/, on Playwright's WebKit build with iPhone 15 emulation
  //   (viewport, user agent, touch, isMobile). It catches Safari-engine behaviour that Chromium
  //   does not have, e.g. a tapped button not taking focus (#589). Limited to its folder so the
  //   suite does not run twice. Headless WebKit on Linux/macOS, not iOS Safari on a device.
  projects: [
    { name: "chromium", use: { ...devices["Desktop Chrome"] }, testIgnore: "mobile/**" },
    { name: "webkit-iphone", use: { ...devices["iPhone 15"] }, testMatch: "mobile/**/*.spec.ts" },
  ],

  // The e2e stack (postgres + mailpit) is started separately via
  // `make e2e-up` / `docker-compose.e2e.yml` — migrated and seeded via
  // `make e2e-setup`. This only owns the Next.js server itself.
  // E2E_SERVER=production runs the suite against `next build` + `next start` (#592), as in
  // production: no on-demand compilation under load, and build-time behaviour (prerendering,
  // static params) is exercised. Locally `next dev` stays the default.
  // E2E_SERVER=prebuilt (CI) only runs `next start` on the build the CI build job made and
  // checked (scripts/ci-build-artifact.mjs): without a build, `next start` fails instead of
  // silently testing a fresh one.
  webServer: {
    command: process.env.E2E_SERVER === "production"
      ? `npm run build && npm run start -- -p ${PORT}`
      : process.env.E2E_SERVER === "prebuilt"
        ? `npm run start -- -p ${PORT}`
        : `npm run dev -- -p ${PORT}`,
    url: baseURL,
    // The pseudo-language that shows the texts left out of the catalogue (#648).
    env: { I18N_PSEUDO: "true" },
    reuseExistingServer: !process.env.CI,
    timeout: process.env.E2E_SERVER === "production" ? 600_000 : 120_000,
  },
})
