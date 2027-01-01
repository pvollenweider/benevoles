// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

/** What the message routes accept, sent right away or on a date. Apart from targeted-message.ts, which the form loads. */
import { serverTexts } from "@/i18n/answers"
import { z } from "zod"
import { audienceSchema, MESSAGE_BODY_MAX, MESSAGE_SUBJECT_MAX } from "./targeted-message"

const say = serverTexts("messageAnswers")

export const messageSchema = z.object({
  audience: audienceSchema,
  subject: z.string().trim().min(1, { error: () => say("form.subject") }).max(MESSAGE_SUBJECT_MAX),
  message: z.string().trim().min(1, { error: () => say("form.message") }).max(MESSAGE_BODY_MAX),
  /** Count and preview only, nothing sent. */
  dryRun: z.boolean().optional(),
  /** Also a push notification to the recipients' subscribed devices (#468); the email always goes. */
  push: z.boolean().optional(),
  /** The assistant's draft this message was opened from (#1742, lot 4): consumed when it goes. */
  draftId: z.string().min(1).max(64).optional(),
})

export type MessageInput = z.infer<typeof messageSchema>

export const scheduleSchema = messageSchema.omit({ dryRun: true }).extend({
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, { error: () => say("form.date") }),
  time: z.string().regex(/^\d{2}:\d{2}$/, { error: () => say("form.time") }),
})

export type ScheduleInput = z.infer<typeof scheduleSchema>
