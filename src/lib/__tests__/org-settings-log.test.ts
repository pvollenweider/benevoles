// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { describe, expect, it } from "vitest"
import { organizationSettingsChanges } from "../org-settings-log"

describe("organizationSettingsChanges", () => {
  it("keeps each changed field from and to, and only those", () => {
    expect(organizationSettingsChanges(
      { name: "Fête", slug: "fete", timeZone: "Europe/Zurich", hasOrgInsurance: true },
      { slug: "fete-2027", timeZone: "Europe/Paris", hasOrgInsurance: true },
    )).toEqual({ slug: { from: "fete", to: "fete-2027" }, timeZone: { from: "Europe/Zurich", to: "Europe/Paris" } })
  })

  it("compares only what the save touched: a field not sent is never logged", () => {
    expect(organizationSettingsChanges({ name: "Fête", slug: "fete" }, { name: "Fête" })).toBeNull()
  })

  it("keeps only the charter's length, written, rewritten or cleared", () => {
    expect(organizationSettingsChanges({ volunteerCharter: null }, { volunteerCharter: "Je m'engage." })).toEqual({ volunteerCharter: { from: null, to: { length: 12 } } })
    expect(organizationSettingsChanges({ volunteerCharter: "Ancienne" }, { volunteerCharter: null })).toEqual({ volunteerCharter: { from: { length: 8 }, to: null } })
    expect(organizationSettingsChanges({ volunteerCharter: "Ancienne" }, { volunteerCharter: "Nouvelle" })).toEqual({ volunteerCharter: { from: { length: 8 }, to: { length: 8 } } })
  })

  it("treats a missing value as null and compares structured values by content", () => {
    expect(organizationSettingsChanges({}, { publicTitle: null })).toBeNull()
    expect(organizationSettingsChanges({ workloadPolicyDefault: { maxHours: 8 } }, { workloadPolicyDefault: { maxHours: 8 } })).toBeNull()
    expect(organizationSettingsChanges({ workloadPolicyDefault: { maxHours: 8 } }, { workloadPolicyDefault: { maxHours: 6 } })).toEqual({ workloadPolicyDefault: { from: { maxHours: 8 }, to: { maxHours: 6 } } })
  })

  it("leaves out bookkeeping fields", () => {
    expect(organizationSettingsChanges({}, { onboardingDismissedAt: new Date(), volunteerHourRateSetAt: new Date() } as never)).toBeNull()
  })
})
