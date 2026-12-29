import { test, expect } from "@playwright/test"
import { waitForHydration } from "./helpers/hydration"

/**
 * A dialog that ends with an email preview: Tab reaches the preview, so it can be scrolled without
 * a mouse, and leaving it stays in the dialog. Keys pressed inside a frame never reach the page,
 * hence a real browser.
 */
test("the email preview at the end of a dialog is reached with Tab, and left without leaving the dialog", async ({ page }) => {
  await page.goto("/admin/login")
  await page.getByLabel("Email").fill(process.env.ORG_ADMIN_EMAIL ?? "org-admin@localhost")
  await page.getByLabel("Mot de passe").fill(process.env.ORG_ADMIN_PASSWORD ?? "e2e-org-admin-password")
  await page.getByRole("button", { name: "Se connecter" }).click()
  await expect(page).toHaveURL(/\/admin\/dashboard$/)

  await page.goto("/admin/settings/message-templates")
  const open = page.getByRole("button", { name: "Ajouter des modèles" })
  await waitForHydration(open)
  await open.click()
  const dialog = page.getByRole("dialog", { name: "Ajouter des modèles" })
  const preview = dialog.getByRole("button", { name: /^Aperçu/ }).last()
  await preview.click()
  await expect(dialog.locator("iframe")).toBeVisible()
  await expect(preview).toBeFocused()

  const inFrame = () => page.evaluate(() => document.activeElement?.tagName === "IFRAME")
  await page.keyboard.press("Tab")
  expect(await inFrame(), "Tab reaches the preview").toBe(true)

  // The frame may hold links of its own, and the browser's own bar comes after the last element of
  // the page: a few more Tabs, then the first element focused in the page is in the dialog.
  const where = () => page.evaluate(() => {
    const active = document.activeElement
    if (!document.hasFocus() || !active || active.tagName === "IFRAME" || active === document.body) return "between"
    return active.closest('[role="dialog"]') ? "dialog" : "behind"
  })
  for (let i = 0; i < 6 && await where() === "between"; i++) await page.keyboard.press("Tab")
  expect(await where(), "focus comes back to the dialog").toBe("dialog")

  await page.keyboard.press("Shift+Tab")
  expect(await inFrame(), "Shift+Tab from the start goes back to the preview").toBe(true)
})
