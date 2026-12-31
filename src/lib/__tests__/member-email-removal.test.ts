// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { describe, expect, it } from "vitest"
import { textsOf } from "@/i18n/testing"
import { frenchAnswers } from "@/i18n/answers"
import { emailRemovalRefused } from "../member-email-removal"

describe("emailRemovalRefused (#1587)", () => {
  it("refuses emptying a saved address", () => {
    expect(emailRemovalRefused("nadia.berset@example.ch", "")).toBe(true)
    expect(emailRemovalRefused("nadia.berset@example.ch", "   ")).toBe(true)
    expect(emailRemovalRefused("nadia.berset@example.ch", null)).toBe(true)
  })

  it("allows correcting a saved address", () => {
    expect(emailRemovalRefused("nadia.berset@example.ch", "n.berset@example.org")).toBe(false)
  })

  it("leaves a member without an address editable", () => {
    expect(emailRemovalRefused(null, "")).toBe(false)
    expect(emailRemovalRefused("", "")).toBe(false)
    expect(emailRemovalRefused(undefined, undefined)).toBe(false)
  })

  it("tells the organiser what to do", () => {
    const sentence = "Vous pouvez corriger cette adresse email, mais pas la supprimer ici. Renseignez une adresse pour enregistrer."
    expect(textsOf("memberForm")("emailKept")).toBe(sentence)
    expect(frenchAnswers("memberAnswers")("emailRemoval")).toBe(sentence)
  })
})
