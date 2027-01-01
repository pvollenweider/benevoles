// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import type { EventKind } from "@/lib/event-kind"
import { accountViews } from "./domains/account"
import { communicationActivity, communicationViews } from "./domains/communication"
import { emailsActivity, emailsViews } from "./domains/emails"
import { eventsActivity, eventsViews } from "./domains/events"
import { membersViews } from "./domains/members"
import { operatorViews } from "./domains/operator"
import { personalActivity, personalViews } from "./domains/personal"
import { planningActivity, planningViews } from "./domains/planning"
import { publicActivity, publicViews } from "./domains/public"
import { registrationsActivity, registrationsViews } from "./domains/registrations"
import { settingsViews } from "./domains/settings"
import { sharedActivity, sharedViews } from "./domains/shared"
import { signupActivity, signupViews } from "./domains/signup"
import { workspaceViews } from "./domains/workspace"
import { siteViews } from "./domains/site"
import { withChanges, type Changes } from "./changes"
import * as english from "./english"
import { ENGLISH, PSEUDO_LOCALE, type AppLocale } from "./locales"
import { pseudoMessages } from "./pseudo"

/** The organisers' and the operator's screens: one file per view, in a folder per domain, with one index per domain. */
export const organiserViews = { ...accountViews, ...communicationViews, ...eventsViews, ...membersViews, ...operatorViews, ...planningViews, ...registrationsViews, ...settingsViews, ...workspaceViews }

/** What the people who sign up read, pages and emails, filed the same way. */
const volunteerViews = { ...emailsViews, ...personalViews, ...publicViews, ...sharedViews, ...signupViews }

/**
 * The catalogue (#648): one folder per language, one file per view in a folder per domain. French is
 * the reference: its keys are the type every other language must have.
 */
const fr = { ...volunteerViews, ...organiserViews, ...siteViews }
export type Messages = typeof fr

/** An « Activité » (#2049): messages/fr/activity/ holds only what differs from « Bénévolat ». */
export const activityChanges: Changes<Messages> = { ...communicationActivity, ...emailsActivity, ...eventsActivity, ...personalActivity, ...planningActivity, ...publicActivity, ...registrationsActivity, ...sharedActivity, ...signupActivity }
const frenchTexts: Record<EventKind, Messages> = { benevolat: fr, activite: withChanges(fr, activityChanges) }

const englishTexts: Record<EventKind, Messages> = { benevolat: english.texts, activite: withChanges(english.texts, english.activityChanges) }

/** The texts of a page or an email, in its language and for the kind of its event. */
export const messagesFor = (locale: AppLocale, kind: EventKind = "benevolat"): Messages =>
  locale === ENGLISH ? englishTexts[kind] : locale === PSEUDO_LOCALE ? pseudoMessages(frenchTexts[kind]) : frenchTexts[kind]
