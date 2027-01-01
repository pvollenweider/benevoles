// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import type { Changes } from "./changes"
import { accountViews } from "./domains/en/account"
import { communicationActivity, communicationViews } from "./domains/en/communication"
import { emailsActivity, emailsViews } from "./domains/en/emails"
import { eventsActivity, eventsViews } from "./domains/en/events"
import { membersViews } from "./domains/en/members"
import { operatorViews } from "./domains/operator"
import { personalActivity, personalViews } from "./domains/en/personal"
import { planningActivity, planningViews } from "./domains/en/planning"
import { publicActivity, publicViews } from "./domains/en/public"
import { registrationsActivity, registrationsViews } from "./domains/en/registrations"
import { settingsViews } from "./domains/en/settings"
import { sharedActivity, sharedViews } from "./domains/en/shared"
import { signupActivity, signupViews } from "./domains/en/signup"
import { siteViews } from "./domains/en/site"
import { workspaceViews } from "./domains/en/workspace"
import type { Messages } from "./messages"

/** The whole catalogue in English, key for key. The operator's own screens (/super-admin) stay in French. */
export const texts: Messages = { ...accountViews, ...communicationViews, ...emailsViews, ...eventsViews, ...membersViews, ...operatorViews, ...personalViews, ...planningViews, ...publicViews, ...registrationsViews, ...settingsViews, ...sharedViews, ...signupViews, ...siteViews, ...workspaceViews }

/** What differs for an « Activité » (#2049), in English. */
export const activityChanges: Changes<Messages> = { ...communicationActivity, ...emailsActivity, ...eventsActivity, ...personalActivity, ...planningActivity, ...publicActivity, ...registrationsActivity, ...sharedActivity, ...signupActivity }
