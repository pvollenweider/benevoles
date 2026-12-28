// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only
import type { Page } from "playwright"

/**
 * Answers the sign-up form's « Visibilité » by the person's own name, the first option, when the
 * event asks (Event.shiftRosterEnabled). For the videos that do not speak about it: without an
 * answer the browser refuses the form.
 */
export async function chooseOwnName(page: Page) {
  const byName = page.locator("#reg-visibility-name")
  if (await byName.count()) await byName.check()
}
