// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { describe, expect, it } from "vitest"
import { EMAIL_REMOVAL_REFUSED, emailRemovalRefused } from "../member-email-removal"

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
    expect(EMAIL_REMOVAL_REFUSED).toContain("pas la supprimer ici")
    expect(EMAIL_REMOVAL_REFUSED).toContain("Renseignez une adresse")
  })
})
