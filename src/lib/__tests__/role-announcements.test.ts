// SPDX-FileCopyrightText: 2026 Les contributeurs de benevol.app
// SPDX-License-Identifier: AGPL-3.0-only

import { textsOf } from "@/i18n/testing"
import { describe, it, expect } from "vitest"
import { accessAnnouncement, overlapAnnouncement, sectorAnnouncement } from "../role-announcements"

const t = textsOf("posteSettings")

describe("role announcements", () => {
  describe("accessAnnouncement", () => {
    it("should return the assigned only message", () => {
      const result = accessAnnouncement(t, "admin", true, [], 0)
      expect(result).toBe("Poste « admin » : attribué par l\'organisation uniquement.")
    })

    it("should return the condition message", () => {
      const result = accessAnnouncement(t, 
        "admin",
        false,
        [],
        0,
        { label: "email", answers: ["work@email.com"] }
      )
      expect(result).toBe(
        "Poste « admin » : réservé aux personnes qui répondent work@email.com à « email »."
      )
    })

    it("should return the open to all message", () => {
      const result = accessAnnouncement(t, "admin", false, [], 0)
      expect(result).toBe("Poste « admin » : ouvert à tous.")
    })

    it("should return the tag message", () => {
      const result = accessAnnouncement(t, "admin", false, ["tag1", "tag2"], 0)
      expect(result).toBe(
        "Poste « admin » : réservé aux membres avec l\'étiquette tag1 ou tag2."
      )
    })

    it("should return 'ouvert à tous' when no tags (dropped count not shown when empty)", () => {
      const result = accessAnnouncement(t, "admin", false, [], 5)
      expect(result).toBe("Poste « admin » : ouvert à tous.")
    })

    it("should show 1 dropped tag", () => {
      const result = accessAnnouncement(t, "admin", false, ["tag1", "tag2"], 1)
      expect(result).toBe(
        "Poste « admin » : réservé aux membres avec l\'étiquette tag1 ou tag2. 1 étiquette ignorée (doublons, ou 10 au maximum)."
      )
    })

    it("should show 2 dropped tags", () => {
      const result = accessAnnouncement(t, "admin", false, ["tag1", "tag2"], 2)
      expect(result).toBe(
        "Poste « admin » : réservé aux membres avec l\'étiquette tag1 ou tag2. 2 étiquettes ignorées (doublons, ou 10 au maximum)."
      )
    })
  })

  describe("overlapAnnouncement", () => {
    it("should return cumulable message when allowed", () => {
      const result = overlapAnnouncement(t, "role", true)
      expect(result).toBe("Poste « role » : cumulable avec un autre créneau.")
    })

    it("should return non-cumulable message when not allowed", () => {
      const result = overlapAnnouncement(t, "role", false)
      expect(result).toBe("Poste « role » : ne se cumule plus avec un autre créneau.")
    })
  })

  describe("sectorAnnouncement", () => {
    it("should announce move within a sector", () => {
      const result = sectorAnnouncement(t, "admin", "Éducation", { index: 0, total: 3 })
      expect(result).toBe("Poste « admin » déplacé dans le secteur « Éducation », en première position (1 sur 3).")
    })

    it("should announce move without sector", () => {
      const result = sectorAnnouncement(t, "admin", null, { index: 1, total: 2 })
      expect(result).toBe("Poste « admin » déplacé dans « Autres postes », sans secteur, en dernière position (2 sur 2).")
    })

    it("should announce move to last position", () => {
      const result = sectorAnnouncement(t, "admin", "Finance", { index: 2, total: 3 })
      expect(result).toBe("Poste « admin » déplacé dans le secteur « Finance », en dernière position (3 sur 3).")
    })

    it("should not show position when place is missing", () => {
      const result = sectorAnnouncement(t, "admin", "Éducation")
      expect(result).toBe("Poste « admin » déplacé dans le secteur « Éducation ».")
    })

    it("should not show position when total is 1", () => {
      const result = sectorAnnouncement(t, "admin", "Éducation", { index: 0, total: 1 })
      expect(result).toBe("Poste « admin » déplacé dans le secteur « Éducation ».")
    })
  })
})
