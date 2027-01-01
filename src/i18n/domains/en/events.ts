// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import type { Changes } from "../../changes"
import type { eventsViews as frenchViews } from "../events"
import assistantAnswersActivity from "../../../../messages/en/activity/events/assistant-answers.json"
import assistantProposalActivity from "../../../../messages/en/activity/events/assistant-proposal.json"
import assistantReviewActivity from "../../../../messages/en/activity/events/assistant-review.json"
import attendanceExportActivity from "../../../../messages/en/activity/events/attendance-export.json"
import documentsActivity from "../../../../messages/en/activity/events/documents.json"
import duplicateEventActivity from "../../../../messages/en/activity/events/duplicate-event.json"
import eventAnswersActivity from "../../../../messages/en/activity/events/event-answers.json"
import eventAvailabilityActivity from "../../../../messages/en/activity/events/event-availability.json"
import eventConfirmationsActivity from "../../../../messages/en/activity/events/event-confirmations.json"
import eventExportActivity from "../../../../messages/en/activity/events/event-export.json"
import eventFormActivity from "../../../../messages/en/activity/events/event-form.json"
import eventHeaderActivity from "../../../../messages/en/activity/events/event-header.json"
import eventHomeActivity from "../../../../messages/en/activity/events/event-home.json"
import eventListActivity from "../../../../messages/en/activity/events/event-list.json"
import eventLogEntriesActivity from "../../../../messages/en/activity/events/event-log-entries.json"
import eventLogActivity from "../../../../messages/en/activity/events/event-log.json"
import eventPreviewActivity from "../../../../messages/en/activity/events/event-preview.json"
import eventReviewActivity from "../../../../messages/en/activity/events/event-review.json"
import eventSettingsActivity from "../../../../messages/en/activity/events/event-settings.json"
import eventStepsActivity from "../../../../messages/en/activity/events/event-steps.json"
import eventWizardActivity from "../../../../messages/en/activity/events/event-wizard.json"
import infoPagesActivity from "../../../../messages/en/activity/events/info-pages.json"
import logNamesActivity from "../../../../messages/en/activity/events/log-names.json"
import logValuesActivity from "../../../../messages/en/activity/events/log-values.json"
import newEventActivity from "../../../../messages/en/activity/events/new-event.json"
import printBadgesActivity from "../../../../messages/en/activity/events/print-badges.json"
import printSheetsActivity from "../../../../messages/en/activity/events/print-sheets.json"
import questionsActivity from "../../../../messages/en/activity/events/questions.json"
import weekGridActivity from "../../../../messages/en/activity/events/week-grid.json"
import workloadProtectionActivity from "../../../../messages/en/activity/events/workload-protection.json"
import assistantAnswers from "../../../../messages/en/events/assistant-answers.json"
import assistantProposal from "../../../../messages/en/events/assistant-proposal.json"
import assistantReview from "../../../../messages/en/events/assistant-review.json"
import attendanceExport from "../../../../messages/en/events/attendance-export.json"
import availabilityCollection from "../../../../messages/en/events/availability-collection.json"
import documents from "../../../../messages/en/events/documents.json"
import duplicateEvent from "../../../../messages/en/events/duplicate-event.json"
import eventActions from "../../../../messages/en/events/event-actions.json"
import eventAnswers from "../../../../messages/en/events/event-answers.json"
import eventAvailability from "../../../../messages/en/events/event-availability.json"
import eventConfirmations from "../../../../messages/en/events/event-confirmations.json"
import eventExport from "../../../../messages/en/events/event-export.json"
import eventForm from "../../../../messages/en/events/event-form.json"
import eventHeader from "../../../../messages/en/events/event-header.json"
import eventHome from "../../../../messages/en/events/event-home.json"
import eventList from "../../../../messages/en/events/event-list.json"
import eventLog from "../../../../messages/en/events/event-log.json"
import eventLogEntries from "../../../../messages/en/events/event-log-entries.json"
import eventPreview from "../../../../messages/en/events/event-preview.json"
import eventReview from "../../../../messages/en/events/event-review.json"
import eventSettings from "../../../../messages/en/events/event-settings.json"
import eventSteps from "../../../../messages/en/events/event-steps.json"
import eventWizard from "../../../../messages/en/events/event-wizard.json"
import infoPages from "../../../../messages/en/events/info-pages.json"
import logNames from "../../../../messages/en/events/log-names.json"
import logValues from "../../../../messages/en/events/log-values.json"
import mapPosition from "../../../../messages/en/events/map-position.json"
import newEvent from "../../../../messages/en/events/new-event.json"
import printBadges from "../../../../messages/en/events/print-badges.json"
import printSheets from "../../../../messages/en/events/print-sheets.json"
import questions from "../../../../messages/en/events/questions.json"
import weekGrid from "../../../../messages/en/events/week-grid.json"
import workloadProtection from "../../../../messages/en/events/workload-protection.json"

/** The views of messages/en/events/, one file each. */
export const eventsViews: typeof frenchViews = {
  assistantAnswers,
  assistantProposal,
  assistantReview,
  attendanceExport,
  availabilityCollection,
  documents,
  duplicateEvent,
  eventActions,
  eventAnswers,
  eventAvailability,
  eventConfirmations,
  eventExport,
  eventForm,
  eventHeader,
  eventHome,
  eventList,
  eventLog,
  eventLogEntries,
  eventPreview,
  eventReview,
  eventSettings,
  eventSteps,
  eventWizard,
  infoPages,
  logNames,
  logValues,
  mapPosition,
  newEvent,
  printBadges,
  printSheets,
  questions,
  weekGrid,
  workloadProtection,
}

/** What differs for an « Activité »: messages/en/activity/events/. English has more of them than French: a class has « sessions », not « shifts ». */
export const eventsActivity: Changes<typeof frenchViews> = {
  assistantAnswers: assistantAnswersActivity,
  assistantProposal: assistantProposalActivity,
  assistantReview: assistantReviewActivity,
  attendanceExport: attendanceExportActivity,
  documents: documentsActivity,
  duplicateEvent: duplicateEventActivity,
  eventAnswers: eventAnswersActivity,
  eventAvailability: eventAvailabilityActivity,
  eventConfirmations: eventConfirmationsActivity,
  eventExport: eventExportActivity,
  eventForm: eventFormActivity,
  eventHeader: eventHeaderActivity,
  eventHome: eventHomeActivity,
  eventList: eventListActivity,
  eventLogEntries: eventLogEntriesActivity,
  eventLog: eventLogActivity,
  eventPreview: eventPreviewActivity,
  eventReview: eventReviewActivity,
  eventSettings: eventSettingsActivity,
  eventSteps: eventStepsActivity,
  eventWizard: eventWizardActivity,
  infoPages: infoPagesActivity,
  logNames: logNamesActivity,
  logValues: logValuesActivity,
  newEvent: newEventActivity,
  printBadges: printBadgesActivity,
  printSheets: printSheetsActivity,
  questions: questionsActivity,
  weekGrid: weekGridActivity,
  workloadProtection: workloadProtectionActivity,
}
