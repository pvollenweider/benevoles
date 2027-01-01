// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { z } from "zod"
import { serverTexts } from "@/i18n/answers"
import { TEMPLATE_NAME_MAX } from "./message-template"
import { OTHER_CATEGORY, TEMPLATE_CATEGORIES } from "./message-template-category"

const say = serverTexts("settingsAnswers")

/** What the routes accept of a message template; on the server only. */
export const templateSchema = z.object({
  name: z.string().trim().min(1, { error: () => say("template.name") }).max(TEMPLATE_NAME_MAX),
  subject: z.string().trim().min(1, { error: () => say("template.subject") }).max(120),
  body: z.string().trim().min(1, { error: () => say("template.body") }).max(2000),
  /**
   * Library category (#1414): one of the known categories, « Autres » for a template written by
   * hand or a client that omits it. Older rows may still hold another value; writes are restricted.
   */
  category: z.enum(TEMPLATE_CATEGORIES, { error: () => say("template.category") }).default(OTHER_CATEGORY),
})

