// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { NextResponse } from "next/server"
import { readerTexts } from "@/i18n/current"
import frReplies from "../../messages/fr/shared/replies.json"
import enReplies from "../../messages/en/shared/replies.json"

/**
 * What a route answers to a volunteer's page in words (#1981): the code of a sentence of
 * messages/fr/shared/replies.json, for a page that says it itself (src/i18n/reply.ts), and
 * the sentence in the reader's language, for a page loaded before a deployment. A
 * sentence here takes no variable: a refusal that depends on values has its own code and data.
 */
export type ReplyCode = keyof typeof frReplies

/** The sentence of a reply, in the reader's language. */
export const replySentence = (code: ReplyCode): string => readerTexts({ fr: frReplies, en: enReplies })[code]

/** The body of a refusal, with what else the page reads. */
export const refused = <T extends object>(reply: ReplyCode, more?: T) => ({ error: replySentence(reply), reply, ...more })

/** The body of a request that went through, with a sentence to show. */
export const accepted = (reply: ReplyCode) => ({ ok: true, message: replySentence(reply), reply })

export const refusedResponse = (reply: ReplyCode, status: number) => NextResponse.json(refused(reply), { status })
