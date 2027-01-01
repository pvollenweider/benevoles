// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import type { workspaceViews as frenchViews } from "../workspace"
import adminNavigation from "../../../../messages/en/workspace/admin-navigation.json"
import adminSearch from "../../../../messages/en/workspace/admin-search.json"
import adminShell from "../../../../messages/en/workspace/admin-shell.json"
import attention from "../../../../messages/en/workspace/attention.json"
import commonAnswers from "../../../../messages/en/workspace/common-answers.json"
import dashboard from "../../../../messages/en/workspace/dashboard.json"
import organiserCommon from "../../../../messages/en/workspace/organiser-common.json"
import requestErrors from "../../../../messages/en/workspace/request-errors.json"
import requestRefusals from "../../../../messages/en/workspace/request-refusals.json"
import statusBadge from "../../../../messages/en/workspace/status-badge.json"
import teamCalendarFeed from "../../../../messages/en/workspace/team-calendar-feed.json"

/** The views of messages/en/workspace/, one file each. */
export const workspaceViews: typeof frenchViews = {
  adminNavigation,
  adminSearch,
  adminShell,
  attention,
  commonAnswers,
  dashboard,
  organiserCommon,
  requestErrors,
  requestRefusals,
  statusBadge,
  teamCalendarFeed,
}
