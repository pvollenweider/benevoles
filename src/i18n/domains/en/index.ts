// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import type { Changes } from "../../changes"
import { accountViews } from "./account"
import { communicationActivity, communicationViews } from "./communication"
import { emailsActivity, emailsViews } from "./emails"
import { eventsActivity, eventsViews } from "./events"
import { membersViews } from "./members"
import { operatorViews } from "../operator"
import { personalActivity, personalViews } from "./personal"
import { planningActivity, planningViews } from "./planning"
import { publicActivity, publicViews } from "./public"
import { registrationsActivity, registrationsViews } from "./registrations"
import { settingsViews } from "./settings"
import { sharedActivity, sharedViews } from "./shared"
import { signupActivity, signupViews } from "./signup"
import { siteViews } from "./site"
import { workspaceViews } from "./workspace"
import type { Messages } from "../../messages"

/** The whole catalogue in English, key for key. The operator's own screens (/super-admin) stay in French. */
export const texts: Messages = { ...accountViews, ...communicationViews, ...emailsViews, ...eventsViews, ...membersViews, ...operatorViews, ...personalViews, ...planningViews, ...publicViews, ...registrationsViews, ...settingsViews, ...sharedViews, ...signupViews, ...siteViews, ...workspaceViews }

/** What differs for an « Activité » (#2049), in English. */
export const activityChanges: Changes<Messages> = { ...communicationActivity, ...emailsActivity, ...eventsActivity, ...personalActivity, ...planningActivity, ...publicActivity, ...registrationsActivity, ...sharedActivity, ...signupActivity }
