import { test, expect } from "@playwright/test"
import { getMessageText, waitForMessage } from "./helpers/mailpit"
import { textsOutsideCatalogue, showInPseudoLocale } from "./helpers/pseudo-locale"

/**
 * The short pages opened from an email, in the pseudo-language (#648): every text comes from the
 * catalogue, on the page as the server builds it. Every state of these pages is covered without a
 * browser by src/i18n/__tests__/email-pages.react.test.tsx.
 */

const ORG_ADMIN_EMAIL = process.env.ORG_ADMIN_EMAIL ?? "org-admin@localhost"
const ORG_ADMIN_PASSWORD = process.env.ORG_ADMIN_PASSWORD ?? "e2e-org-admin-password"
const address = (net: number) => `10.${net}.${Math.floor(Math.random() * 250)}.${Math.floor(Math.random() * 250)}`

test("a link that no longer works: heading, tab title and footer from the catalogue", async ({ page, context }) => {
  // Unknown links are counted per connection: an address of its own.
  await context.setExtraHTTPHeaders({ "x-forwarded-for": address(85) })
  const stamp = Date.now()
  for (const path of [`/confirmation/e2e${stamp}`, `/disponibilites/e2e${stamp}`, `/ne-peux-pas/invitation/e2e${stamp}/e2eshift`, `/remplacement/e2e${stamp}`]) {
    await context.clearCookies({ name: "locale" })
    await page.goto(path)
    await expect(page.locator("html"), path).toHaveAttribute("lang", "fr")
    await expect(page.getByRole("heading", { level: 1, name: "Ce lien ne fonctionne plus", exact: true }), path).toBeVisible()

    await showInPseudoLocale(page, page.url())
    await page.reload()
    await expect(page.locator("html"), path).toHaveAttribute("lang", "fr-x-pseudo")
    await expect(page.getByRole("heading", { level: 1, name: "[Ce lien ne fonctionne plus]" }), path).toBeVisible()
    expect(await textsOutsideCatalogue(page, ["benevol.app v", "benevol.app", "Bénévoles"]), path).toEqual([])
  }
})

test("the sign-up confirmation, before and after the button", async ({ page }) => {
  await page.goto("/admin/login")
  await page.getByLabel("Email").fill(ORG_ADMIN_EMAIL)
  await page.getByLabel("Mot de passe").fill(ORG_ADMIN_PASSWORD)
  await page.getByRole("button", { name: "Se connecter" }).click()
  await expect(page).toHaveURL(/\/admin\/dashboard/)

  const stamp = Date.now()
  const title = `E2E Confirmation ${stamp}`
  const event: { id: string } = await (await page.request.post("/api/admin/events", { data: { title, startDate: "2030-11-02", endDate: "2030-11-02" } })).json()
  const shift: { id: string } = await (await page.request.post("/api/admin/shifts", {
    data: { eventId: event.id, roleName: "Buvette", label: "Buvette", date: "2030-11-02", startTime: "22:00", endTime: "02:00", capacity: 2 },
  })).json()
  expect((await page.request.patch(`/api/admin/events/${event.id}`, { data: { publicStatus: "published", requireEmailConfirmation: true } })).ok()).toBeTruthy()
  const email = `e2e-confirm-${stamp}@example.com`
  expect((await page.request.post("/api/public/registrations", {
    headers: { "x-forwarded-for": address(86) },
    data: { eventId: event.id, shiftIds: [shift.id], firstName: "Nadia", lastName: `Test${stamp}`, email, consent: true, charterAccepted: true },
  })).ok()).toBeTruthy()
  const path = (await getMessageText((await waitForMessage(`to:"${email}"`)).ID)).match(/\/confirmation\/[\w-]+/)?.[0] ?? ""
  expect(path, "the email carries the confirmation link").toBeTruthy()

  await page.goto(path)
  await expect(page.getByText("de 22h à 2h, jusqu'au lendemain", { exact: true })).toBeVisible()
  const organization = (await page.getByText(/est bien arrivée chez/).textContent())?.match(/arrivée chez (.+)\. Plus/)?.[1] ?? ""
  expect(organization).not.toBe("")

  await showInPseudoLocale(page, page.url())
  await page.reload()
  await expect(page.getByRole("heading", { level: 1, name: "[Confirme ton inscription]" })).toBeVisible()
  const own = [title, "Buvette", "Samedi 2 novembre"]
  expect(await textsOutsideCatalogue(page, own)).toEqual([])
  await page.getByRole("button", { name: "[Confirmer mon inscription]" }).click()
  await expect(page.getByRole("heading", { level: 1, name: "[Inscription confirmée]" })).toBeFocused()
  await expect(page.getByText("[1 place confirmée.]")).toBeVisible()
  expect(await textsOutsideCatalogue(page, own)).toEqual([])
})
