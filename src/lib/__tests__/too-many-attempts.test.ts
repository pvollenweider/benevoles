import { describe, it, expect } from "vitest"
import { messagesFor } from "@/i18n/messages"

describe("« Réessaie dans une heure » copy", () => {
  it("names no link, event, organisation or address", () => {
    const text = Object.values(messagesFor("fr").common.tooManyAttempts).join(" ")
    expect(text).toContain("Réessaie dans une heure")
    expect(text).not.toMatch(/https?:|\/my\/|@/)
  })
})
