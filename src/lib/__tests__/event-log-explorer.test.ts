import { textsOf } from "@/i18n/testing"
import { describe, it, expect } from "vitest"
import {
  entityBadgeClass,
  entryCountByEntity,
  isBaseline,
  logQueryParams,
  replayHeading,
  tabForKey,
} from "../event-log-explorer"

const noFilters = { entityType: "", actorType: "", action: "", since: "", until: "" }

describe("logQueryParams", () => {
  it("leaves empty filters out", () => {
    expect(logQueryParams(noFilters).toString()).toBe("")
  })

  it("sets the filters, dates as ISO, and the cursor", () => {
    const params = logQueryParams({ entityType: "Shift", actorType: "admin", action: "shift", since: "2030-06-01", until: "" }, "c1")
    expect(params.get("entityType")).toBe("Shift")
    expect(params.get("actorType")).toBe("admin")
    expect(params.get("action")).toBe("shift")
    expect(params.get("since")).toBe(new Date("2030-06-01").toISOString())
    expect(params.has("until")).toBe(false)
    expect(params.get("cursor")).toBe("c1")
  })
})

describe("announcements", () => {
  it("first page and more, singular and plural", () => {
    expect(textsOf("eventLog")("found", { count: 1 })).toBe("1 entrée trouvée.")
    expect(textsOf("eventLog")("found", { count: 0 })).toBe("0 entrée trouvée.")
    expect(textsOf("eventLog")("found", { count: 3 })).toBe("3 entrées trouvées.")
    expect(textsOf("eventLog")("loadedMore", { count: 2 })).toBe("2 entrées supplémentaires chargées.")
  })

  it("initial state generation", () => {
    expect(textsOf("eventLog")("generatedCount", { count: 0 })).toBe("Rien à générer : tout est déjà suivi.")
    expect(textsOf("eventLog")("generatedCount", { count: 1 })).toBe("1 état initial généré.")
    expect(textsOf("eventLog")("generatedCount", { count: 4 })).toBe("4 états initiaux générés.")
  })
})

describe("tabForKey", () => {
  it("arrows wrap around, Home and End go to the ends", () => {
    expect(tabForKey("explore", "ArrowRight")).toBe("replay")
    expect(tabForKey("story", "ArrowRight")).toBe("explore")
    expect(tabForKey("explore", "ArrowLeft")).toBe("story")
    expect(tabForKey("replay", "Home")).toBe("explore")
    expect(tabForKey("replay", "End")).toBe("story")
  })

  it("ignores other keys", () => {
    expect(tabForKey("explore", "Enter")).toBeNull()
    expect(tabForKey("explore", "a")).toBeNull()
  })
})

describe("entries", () => {
  it("counts loaded entries per entity", () => {
    const counts = entryCountByEntity([{ entityId: "a" }, { entityId: "b" }, { entityId: "a" }])
    expect(counts.get("a")).toBe(2)
    expect(counts.get("b")).toBe(1)
    expect(counts.get("c")).toBeUndefined()
  })

  it("tells a baseline snapshot from a real action", () => {
    expect(isBaseline("shift.baseline")).toBe(true)
    expect(isBaseline("shift.updated")).toBe(false)
  })

  it("colors known entity types, grey otherwise", () => {
    expect(entityBadgeClass("Shift")).toContain("indigo")
    expect(entityBadgeClass("EventPage")).toBe("bg-gray-100 text-gray-600")
  })
})

describe("replayHeading", () => {
  it("elides « de » before a vowel", () => {
    expect(replayHeading(textsOf("eventLog"), "Registration")).toBe("Historique d'inscription")
    expect(replayHeading(textsOf("eventLog"), "Event")).toBe("Historique d'événement")
  })

  it("keeps « de » before a consonant", () => {
    expect(replayHeading(textsOf("eventLog"), "Shift")).toBe("Historique de créneau")
    expect(replayHeading(textsOf("eventLog"), "EventMilestone")).toBe("Historique de jalon")
  })

  it("falls back to the raw entity type", () => {
    expect(replayHeading(textsOf("eventLog"), "Ticket")).toBe("Historique de Ticket")
  })
})
