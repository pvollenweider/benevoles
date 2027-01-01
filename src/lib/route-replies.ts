// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { NextResponse } from "next/server"
import frReplies from "../../messages/fr/shared/replies.json"

/**
 * What a route answers to a volunteer's page in words (#1981): the code of a sentence of
 * messages/fr/shared/replies.json, for a page that says it in its own language (src/i18n/reply.ts), and
 * the French sentence itself, for a page loaded before a deployment or not converted yet. A
 * sentence here takes no variable: a refusal that depends on values has its own code and data.
 */
export type ReplyCode = keyof typeof frReplies

/** The French sentence of a reply. */
export const replySentence = (code: ReplyCode): string => frReplies[code]

/** The body of a refusal, with what else the page reads. */
export const refused = <T extends object>(reply: ReplyCode, more?: T) => ({ error: frReplies[reply], reply, ...more })

/** The body of a request that went through, with a sentence to show. */
export const accepted = (reply: ReplyCode) => ({ ok: true, message: frReplies[reply], reply })

export const refusedResponse = (reply: ReplyCode, status: number) => NextResponse.json(refused(reply), { status })
