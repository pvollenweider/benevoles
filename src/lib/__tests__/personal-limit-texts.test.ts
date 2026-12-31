// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { textsOf } from "@/i18n/testing"
import { describe, expect, it } from "vitest"
import { createTranslator } from "next-intl"
import { messagesFor } from "@/i18n/messages"
import { limitProblemText } from "../personal-limit-texts"
import { checkPersonalLimits } from "../workload-personal"
import { PERSONAL_FIELDS } from "../workload-policy"
import { problemText } from "../workload-policy-texts"

const tOrganiser = textsOf("workloadProtection")

const t = createTranslator({ locale: "fr", messages: messagesFor("fr"), namespace: "myPage.limits" }) as unknown as Parameters<typeof limitProblemText>[1]
const EVENT = { maxContinuousMinutes: 360, minBreakMinutes: 30, maxDailyMinutes: 600, minRestMinutes: 600, maxEventMinutes: 2400 }

// #648: the volunteer's page says each problem itself, in the server's words (which speak to an organiser, « vous »).
describe("limitProblemText", () => {
  it("reads as the server's sentence for every problem of a typed limit", () => {
    const typed: Record<string, unknown>[] = [{}, { reason: "x" }, { maxContinuousMinutes: 300, maxDailyMinutes: 240 }]
    for (const f of PERSONAL_FIELDS) for (const v of ["invalide", -1, 99999, f.startsWith("min") ? EVENT[f] - 5 : EVENT[f] + 5]) typed.push({ [f]: v })
    const codes = new Set<string>()
    for (const value of typed) {
      const checked = checkPersonalLimits(value, EVENT)
      if (checked.ok) throw new Error(`accepted: ${JSON.stringify(value)}`)
      for (const p of checked.problems) {
        codes.add(p.reason!.code)
        expect(limitProblemText(p.reason, t)).toBe(p.reason!.code === "none" ? problemText(tOrganiser, p.say).replace("Indiquez", "Indique") : problemText(tOrganiser, p.say))
      }
    }
    expect([...codes].sort()).toEqual(["continuousOverDaily", "looser", "none", "range", "unknown"])
  })

  it("leaves an absent or unknown reason to the server's sentence", () => {
    expect(limitProblemText(undefined, t)).toBeNull()
    expect(limitProblemText({ code: "later" } as never, t)).toBeNull()
  })
})
