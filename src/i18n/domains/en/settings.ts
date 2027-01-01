// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import type { settingsViews as frenchViews } from "../settings"
import activityLog from "../../../../messages/en/settings/activity-log.json"
import assistantRights from "../../../../messages/en/settings/assistant-rights.json"
import assistants from "../../../../messages/en/settings/assistants.json"
import betaFeatures from "../../../../messages/en/settings/beta-features.json"
import charter from "../../../../messages/en/settings/charter.json"
import emailSettings from "../../../../messages/en/settings/email-settings.json"
import messageTemplates from "../../../../messages/en/settings/message-templates.json"
import orgSettings from "../../../../messages/en/settings/org-settings.json"
import settingsAnswers from "../../../../messages/en/settings/settings-answers.json"
import team from "../../../../messages/en/settings/team.json"

/** The views of messages/en/settings/, one file each. */
export const settingsViews: typeof frenchViews = {
  activityLog,
  assistantRights,
  assistants,
  betaFeatures,
  charter,
  emailSettings,
  messageTemplates,
  orgSettings,
  settingsAnswers,
  team,
}
