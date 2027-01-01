// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import assistantProposalActivity from "../../../messages/fr/activity/events/assistant-proposal.json"
import assistantReviewActivity from "../../../messages/fr/activity/events/assistant-review.json"
import attendanceExportActivity from "../../../messages/fr/activity/events/attendance-export.json"
import documentsActivity from "../../../messages/fr/activity/events/documents.json"
import duplicateEventActivity from "../../../messages/fr/activity/events/duplicate-event.json"
import eventAnswersActivity from "../../../messages/fr/activity/events/event-answers.json"
import eventAvailabilityActivity from "../../../messages/fr/activity/events/event-availability.json"
import eventConfirmationsActivity from "../../../messages/fr/activity/events/event-confirmations.json"
import eventExportActivity from "../../../messages/fr/activity/events/event-export.json"
import eventFormActivity from "../../../messages/fr/activity/events/event-form.json"
import eventHeaderActivity from "../../../messages/fr/activity/events/event-header.json"
import eventHomeActivity from "../../../messages/fr/activity/events/event-home.json"
import eventLogActivity from "../../../messages/fr/activity/events/event-log.json"
import eventLogEntriesActivity from "../../../messages/fr/activity/events/event-log-entries.json"
import eventPreviewActivity from "../../../messages/fr/activity/events/event-preview.json"
import eventReviewActivity from "../../../messages/fr/activity/events/event-review.json"
import eventSettingsActivity from "../../../messages/fr/activity/events/event-settings.json"
import eventStepsActivity from "../../../messages/fr/activity/events/event-steps.json"
import eventWizardActivity from "../../../messages/fr/activity/events/event-wizard.json"
import infoPagesActivity from "../../../messages/fr/activity/events/info-pages.json"
import printBadgesActivity from "../../../messages/fr/activity/events/print-badges.json"
import printSheetsActivity from "../../../messages/fr/activity/events/print-sheets.json"
import questionsActivity from "../../../messages/fr/activity/events/questions.json"
import weekGridActivity from "../../../messages/fr/activity/events/week-grid.json"
import assistantAnswers from "../../../messages/fr/events/assistant-answers.json"
import assistantProposal from "../../../messages/fr/events/assistant-proposal.json"
import assistantReview from "../../../messages/fr/events/assistant-review.json"
import attendanceExport from "../../../messages/fr/events/attendance-export.json"
import availabilityCollection from "../../../messages/fr/events/availability-collection.json"
import documents from "../../../messages/fr/events/documents.json"
import duplicateEvent from "../../../messages/fr/events/duplicate-event.json"
import eventActions from "../../../messages/fr/events/event-actions.json"
import eventAnswers from "../../../messages/fr/events/event-answers.json"
import eventAvailability from "../../../messages/fr/events/event-availability.json"
import eventConfirmations from "../../../messages/fr/events/event-confirmations.json"
import eventExport from "../../../messages/fr/events/event-export.json"
import eventForm from "../../../messages/fr/events/event-form.json"
import eventHeader from "../../../messages/fr/events/event-header.json"
import eventHome from "../../../messages/fr/events/event-home.json"
import eventList from "../../../messages/fr/events/event-list.json"
import eventLog from "../../../messages/fr/events/event-log.json"
import eventLogEntries from "../../../messages/fr/events/event-log-entries.json"
import eventPreview from "../../../messages/fr/events/event-preview.json"
import eventReview from "../../../messages/fr/events/event-review.json"
import eventSettings from "../../../messages/fr/events/event-settings.json"
import eventSteps from "../../../messages/fr/events/event-steps.json"
import eventWizard from "../../../messages/fr/events/event-wizard.json"
import infoPages from "../../../messages/fr/events/info-pages.json"
import logNames from "../../../messages/fr/events/log-names.json"
import logValues from "../../../messages/fr/events/log-values.json"
import mapPosition from "../../../messages/fr/events/map-position.json"
import newEvent from "../../../messages/fr/events/new-event.json"
import printBadges from "../../../messages/fr/events/print-badges.json"
import printSheets from "../../../messages/fr/events/print-sheets.json"
import questions from "../../../messages/fr/events/questions.json"
import weekGrid from "../../../messages/fr/events/week-grid.json"
import workloadProtection from "../../../messages/fr/events/workload-protection.json"

/** The views of messages/fr/events/, one file each. */
export const eventsViews = {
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

/** What differs for an « Activité »: messages/fr/activity/events/, one file per view with such texts. */
export const eventsActivity = {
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
  eventLog: eventLogActivity,
  eventLogEntries: eventLogEntriesActivity,
  eventPreview: eventPreviewActivity,
  eventReview: eventReviewActivity,
  eventSettings: eventSettingsActivity,
  eventSteps: eventStepsActivity,
  eventWizard: eventWizardActivity,
  infoPages: infoPagesActivity,
  printBadges: printBadgesActivity,
  printSheets: printSheetsActivity,
  questions: questionsActivity,
  weekGrid: weekGridActivity,
}
