import { textsOf } from "@/i18n/testing"
import { describe, it, expect } from "vitest"
import entries from "../../../messages/fr/events/event-log-entries.json"
import { logValueLabel } from "../log-value-labels"
import { reminderRulesChange } from "../reminder-rules-log"
import type { EventKind } from "../event-kind"
import type { SwapEndReason } from "../shift-swaps"
import { EVENT_PUBLIC_STATUSES, REGISTRATION_SOURCES, REGISTRATION_STATUSES, SHIFT_STATUSES } from "../statuses"

describe("logValueLabel (#929)", () => {
  it("has a label for every stored status, source and publication status", () => {
    const { values } = entries
    expect(Object.keys(values.registrationStatus).sort()).toEqual([...REGISTRATION_STATUSES].sort())
    expect(Object.keys(values.shiftStatus).sort()).toEqual([...SHIFT_STATUSES].sort())
    expect(Object.keys(values.source).sort()).toEqual([...REGISTRATION_SOURCES].sort())
    expect(Object.keys(values.publicStatus).sort()).toEqual([...EVENT_PUBLIC_STATUSES].sort())
    // A kind or a reason added to the code and not to the catalogue is a type error here.
    expect(values.kind satisfies Record<EventKind, string>).toBeTruthy()
    expect(values.swapReason satisfies Record<SwapEndReason, string>).toBeTruthy()
  })

  it("reads a registration status with the admin UI's wording", () => {
    expect(logValueLabel(textsOf("eventLogEntries"), "status", "waiting", "Registration")).toBe("liste d'attente")
    expect(logValueLabel(textsOf("eventLogEntries"), "status", "offered", "Registration")).toBe("place proposée")
    expect(logValueLabel(textsOf("eventLogEntries"), "status", "requested", "Registration")).toBe("demande à traiter")
    expect(logValueLabel(textsOf("eventLogEntries"), "status", "refused", "Registration")).toBe("refusée")
  })

  it("picks the shift or registration list from the entity type", () => {
    expect(logValueLabel(textsOf("eventLogEntries"), "status", "cancelled", "Shift")).toBe("annulé")
    expect(logValueLabel(textsOf("eventLogEntries"), "status", "cancelled", "Registration")).toBe("annulée")
    expect(logValueLabel(textsOf("eventLogEntries"), "status", "open", "Registration")).toBeUndefined()
  })

  it("falls back on both lists without an entity type", () => {
    expect(logValueLabel(textsOf("eventLogEntries"), "status", "full")).toBe("complet")
    expect(logValueLabel(textsOf("eventLogEntries"), "status", "waiting")).toBe("liste d'attente")
  })

  it("names the change of the reminders' times, not its codes", () => {
    for (const field of Object.keys(reminderRulesChange({ mode: "default", rules: [] }, { mode: "custom", rules: [{ unit: "days", value: 3, enabled: true }] }))) {
      expect(Object.keys(entries.fields)).toContain(field)
    }
    expect(logValueLabel(textsOf("eventLogEntries"), "reminderRulesMode", "default")).toBe("habituels")
    expect(logValueLabel(textsOf("eventLogEntries"), "reminderRulesMode", "custom")).toBe("propres à l'événement")
  })

  it("labels the source and the publication status", () => {
    expect(logValueLabel(textsOf("eventLogEntries"), "source", "public_form")).toBe("formulaire")
    expect(logValueLabel(textsOf("eventLogEntries"), "source", "admin_manual")).toBe("manuel")
    expect(logValueLabel(textsOf("eventLogEntries"), "publicStatus", "archived")).toBe("archivé")
  })

  it("returns undefined for an unknown value, an unknown field or a non-string", () => {
    expect(logValueLabel(textsOf("eventLogEntries"), "status", "mystery", "Shift")).toBeUndefined()
    expect(logValueLabel(textsOf("eventLogEntries"), "title", "draft")).toBeUndefined()
    expect(logValueLabel(textsOf("eventLogEntries"), "status", 3)).toBeUndefined()
    expect(logValueLabel(textsOf("eventLogEntries"), "status", null)).toBeUndefined()
    expect(logValueLabel(textsOf("eventLogEntries"), "status", "toString")).toBeUndefined()
  })
})
