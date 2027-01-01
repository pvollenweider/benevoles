// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import type { Changes } from "../../changes"
import type { communicationViews as frenchViews } from "../communication"
import emailLogActivity from "../../../../messages/en/activity/communication/email-log.json"
import groupLinksActivity from "../../../../messages/en/activity/communication/group-links.json"
import invitationsActivity from "../../../../messages/en/activity/communication/invitations.json"
import messageAnswersActivity from "../../../../messages/en/activity/communication/message-answers.json"
import messageVariablesActivity from "../../../../messages/en/activity/communication/message-variables.json"
import reminderOutcomesActivity from "../../../../messages/en/activity/communication/reminder-outcomes.json"
import remindersActivity from "../../../../messages/en/activity/communication/reminders.json"
import sendBatchesActivity from "../../../../messages/en/activity/communication/send-batches.json"
import targetedMessageActivity from "../../../../messages/en/activity/communication/targeted-message.json"
import writeMessageActivity from "../../../../messages/en/activity/communication/write-message.json"
import emailLog from "../../../../messages/en/communication/email-log.json"
import groupLinks from "../../../../messages/en/communication/group-links.json"
import invitations from "../../../../messages/en/communication/invitations.json"
import messageAnswers from "../../../../messages/en/communication/message-answers.json"
import messageVariables from "../../../../messages/en/communication/message-variables.json"
import reminderOutcomes from "../../../../messages/en/communication/reminder-outcomes.json"
import reminders from "../../../../messages/en/communication/reminders.json"
import sendBatches from "../../../../messages/en/communication/send-batches.json"
import sentMessages from "../../../../messages/en/communication/sent-messages.json"
import targetedMessage from "../../../../messages/en/communication/targeted-message.json"
import writeMessage from "../../../../messages/en/communication/write-message.json"

/** The views of messages/en/communication/, one file each. */
export const communicationViews: typeof frenchViews = {
  emailLog,
  groupLinks,
  invitations,
  messageAnswers,
  messageVariables,
  reminderOutcomes,
  reminders,
  sendBatches,
  sentMessages,
  targetedMessage,
  writeMessage,
}

/** What differs for an « Activité »: messages/en/activity/communication/. English has more of them than French: a class has « sessions », not « shifts ». */
export const communicationActivity: Changes<typeof frenchViews> = {
  emailLog: emailLogActivity,
  groupLinks: groupLinksActivity,
  invitations: invitationsActivity,
  messageAnswers: messageAnswersActivity,
  messageVariables: messageVariablesActivity,
  reminderOutcomes: reminderOutcomesActivity,
  reminders: remindersActivity,
  sendBatches: sendBatchesActivity,
  targetedMessage: targetedMessageActivity,
  writeMessage: writeMessageActivity,
}
