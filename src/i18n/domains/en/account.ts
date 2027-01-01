// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import type { accountViews as frenchViews } from "../account"
import accountAnswers from "../../../../messages/en/account/account-answers.json"
import accountEmails from "../../../../messages/en/account/account-emails.json"
import account from "../../../../messages/en/account/account.json"
import assistantConsent from "../../../../messages/en/account/assistant-consent.json"
import keepSpace from "../../../../messages/en/account/keep-space.json"
import passwordRules from "../../../../messages/en/account/password-rules.json"
import signIn from "../../../../messages/en/account/sign-in.json"
import teamCalendar from "../../../../messages/en/account/team-calendar.json"
import twoFactor from "../../../../messages/en/account/two-factor.json"

/** The views of messages/en/account/, one file each. */
export const accountViews: typeof frenchViews = {
  accountAnswers,
  accountEmails,
  account,
  assistantConsent,
  keepSpace,
  passwordRules,
  signIn,
  teamCalendar,
  twoFactor,
}
