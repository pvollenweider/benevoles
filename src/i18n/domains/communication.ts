// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import groupLinksActivity from "../../../messages/fr/activity/communication/group-links.json"
import messageAnswersActivity from "../../../messages/fr/activity/communication/message-answers.json"
import messageVariablesActivity from "../../../messages/fr/activity/communication/message-variables.json"
import remindersActivity from "../../../messages/fr/activity/communication/reminders.json"
import targetedMessageActivity from "../../../messages/fr/activity/communication/targeted-message.json"
import writeMessageActivity from "../../../messages/fr/activity/communication/write-message.json"
import emailLog from "../../../messages/fr/communication/email-log.json"
import groupLinks from "../../../messages/fr/communication/group-links.json"
import invitations from "../../../messages/fr/communication/invitations.json"
import messageAnswers from "../../../messages/fr/communication/message-answers.json"
import messageVariables from "../../../messages/fr/communication/message-variables.json"
import reminderOutcomes from "../../../messages/fr/communication/reminder-outcomes.json"
import reminders from "../../../messages/fr/communication/reminders.json"
import sendBatches from "../../../messages/fr/communication/send-batches.json"
import sentMessages from "../../../messages/fr/communication/sent-messages.json"
import targetedMessage from "../../../messages/fr/communication/targeted-message.json"
import writeMessage from "../../../messages/fr/communication/write-message.json"

/** The views of messages/fr/communication/, one file each. */
export const communicationViews = {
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

/** What differs for an « Activité »: messages/fr/activity/communication/, one file per view with such texts. */
export const communicationActivity = {
  groupLinks: groupLinksActivity,
  messageAnswers: messageAnswersActivity,
  messageVariables: messageVariablesActivity,
  reminders: remindersActivity,
  targetedMessage: targetedMessageActivity,
  writeMessage: writeMessageActivity,
}
