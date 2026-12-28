// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import type { FrameLocator, Page } from "@playwright/test"

/**
 * Answers « Visibilité » on the sign-up form by « Bénévole anonyme ». An event created by the
 * organiser's API shows who signed up by default, so its form requires the answer; one that does
 * not has no such field, and there is nothing to do (the form is already on screen here).
 */
export async function chooseAnonymous(form: Page | FrameLocator) {
  const anonymous = form.getByRole("radio", { name: "Bénévole anonyme" })
  if (await anonymous.count()) await anonymous.check()
}
