// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import eventPageActivity from "../../../messages/fr/activity/public/event-page.json"
import eventScheduleActivity from "../../../messages/fr/activity/public/event-schedule.json"
import footerActivity from "../../../messages/fr/activity/public/footer.json"
import eventPage from "../../../messages/fr/public/event-page.json"
import eventSchedule from "../../../messages/fr/public/event-schedule.json"
import footer from "../../../messages/fr/public/footer.json"
import linkRequest from "../../../messages/fr/public/link-request.json"
import orgPage from "../../../messages/fr/public/org-page.json"
import orgUnavailable from "../../../messages/fr/public/org-unavailable.json"

/** The views of messages/fr/public/, one file each: the pages anyone opens: an event, the association, what their frame says. */
export const publicViews = {
  eventPage,
  eventSchedule,
  footer,
  linkRequest,
  orgPage,
  orgUnavailable,
}

/** What differs for an « Activité »: messages/fr/activity/public/, one file per view with such texts. */
export const publicActivity = {
  eventPage: eventPageActivity,
  eventSchedule: eventScheduleActivity,
  footer: footerActivity,
}
