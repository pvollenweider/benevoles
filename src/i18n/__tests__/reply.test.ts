// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { describe, expect, it } from "vitest"
import { replyText } from "../reply"
import { textsOf } from "../testing"
import { accepted, refused, refusedResponse, replySentence, type ReplyCode } from "@/lib/route-replies"
import frReplies from "../../../messages/fr/shared/replies.json"

const fr = textsOf("replies")
const pseudo = textsOf("replies", "fr-x-pseudo" as "fr")

describe("what a route answers in words", () => {
  it.each(Object.keys(frReplies) as ReplyCode[])("%s: the page says the route's sentence, from its own catalogue", (code) => {
    expect(replyText(refused(code), fr)).toEqual({ text: replySentence(code), french: false })
    expect(replyText(refused(code), pseudo)!.text).toMatch(/^\[.*\]$/)
  })

  it("keeps the French sentence and the other fields for a page loaded before", async () => {
    expect(refused("notFound", { stoppable: [] })).toEqual({ error: "Inscription introuvable ou déjà annulée.", reply: "notFound", stoppable: [] })
    expect(accepted("linkSent")).toEqual({ ok: true, message: replySentence("linkSent"), reply: "linkSent" })
    const res = refusedResponse("tooManyHour", 429)
    expect(res.status).toBe(429)
    expect(await res.json()).toEqual({ error: "Trop de tentatives. Réessaie dans une heure.", reply: "tooManyHour" })
  })

  it("shows the server's sentence, marked as French, for a code the page does not know", () => {
    expect(replyText({ error: "Phrase du serveur.", reply: "later" }, pseudo)).toEqual({ text: "Phrase du serveur.", french: true })
    expect(replyText({ error: "Phrase du serveur." }, pseudo)).toEqual({ text: "Phrase du serveur.", french: true })
  })

  it("says nothing for an answer without words", () => {
    for (const data of [null, undefined, {}, { error: 1 }, { error: "" }]) expect(replyText(data, fr)).toBeNull()
  })
})
