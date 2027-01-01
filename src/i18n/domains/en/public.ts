// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import type { Changes } from "../../changes"
import type { publicViews as frenchViews } from "../public"
import eventPageActivity from "../../../../messages/en/activity/public/event-page.json"
import eventScheduleActivity from "../../../../messages/en/activity/public/event-schedule.json"
import footerActivity from "../../../../messages/en/activity/public/footer.json"
import maintenanceActivity from "../../../../messages/en/activity/public/maintenance.json"
import orgPageActivity from "../../../../messages/en/activity/public/org-page.json"
import sharePreviewActivity from "../../../../messages/en/activity/public/share-preview.json"
import eventPage from "../../../../messages/en/public/event-page.json"
import eventSchedule from "../../../../messages/en/public/event-schedule.json"
import footer from "../../../../messages/en/public/footer.json"
import linkRequest from "../../../../messages/en/public/link-request.json"
import maintenance from "../../../../messages/en/public/maintenance.json"
import notFound from "../../../../messages/en/public/not-found.json"
import orgPage from "../../../../messages/en/public/org-page.json"
import orgUnavailable from "../../../../messages/en/public/org-unavailable.json"
import sharePreview from "../../../../messages/en/public/share-preview.json"

/** The views of messages/en/public/, one file each: the pages anyone opens: an event, the association, what their frame says. */
export const publicViews: typeof frenchViews = {
  eventPage,
  eventSchedule,
  footer,
  linkRequest,
  maintenance,
  notFound,
  orgPage,
  orgUnavailable,
  sharePreview,
}

/** What differs for an « Activité »: messages/en/activity/public/. English has more of them than French: a class has « sessions », not « shifts ». */
export const publicActivity: Changes<typeof frenchViews> = {
  eventPage: eventPageActivity,
  eventSchedule: eventScheduleActivity,
  footer: footerActivity,
  maintenance: maintenanceActivity,
  orgPage: orgPageActivity,
  sharePreview: sharePreviewActivity,
}
