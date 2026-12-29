// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { describe, expect, it } from "vitest"
import { renderConfirmation, renderRegistrationRequested } from "../templates/registration"
import { renderWaitlistConfirmation } from "../templates/waitlist"
import type { NotificationPayload } from "../types"

const absence = { held: [{ fromDay: "2026-07-10", untilDay: "2026-07-20", days: ["2026-07-14"] }], waiting: [], organizationName: "Club <b>x</b>" }
/** As an email queued before the reminder was written on delivery (#648) carries it. */
const NOTICE = "Le mardi 14 juillet 2026 tombe pendant ton absence du vendredi 10 juillet 2026 au lundi 20 juillet 2026. <b>x</b>"
const payload = (kind: string, data: object) => ({ kind, recipient: { email: "ana@example.org", name: "Ana Rossi" }, data } as unknown as NotificationPayload)
const shift = { label: "Bar", date: "14/07/2026", startTime: "10:00", endTime: "12:00" }

// #1923: the reminder of a sign-up during an absence, with a word before the colour, escaped.
describe("absence reminder in the sign-up emails", () => {
  const cases = [
    ["registration_confirmation", renderConfirmation, { volunteerName: "Ana Rossi", eventTitle: "Fête", shifts: [shift], editToken: "t", orgSlug: "o" }],
    ["registration_requested", renderRegistrationRequested, { volunteerName: "Ana Rossi", eventTitle: "Fête", shifts: [shift], editToken: "t", orgSlug: "o" }],
    ["waitlist_confirmation", renderWaitlistConfirmation, { volunteerName: "Ana Rossi", eventTitle: "Fête", shiftLabel: "Bar", shiftDate: "14 juillet", shiftStart: "10:00", shiftEnd: "12:00", waitingPosition: 1 }],
  ] as const
  for (const [kind, render, data] of cases) {
    it(`${kind}: in the text and the HTML, prefixed « Attention »`, () => {
      const out = render(payload(kind, { ...data, absence }))
      expect(out.text).toContain("Attention\u00a0: Le mardi 14 juillet 2026 tombe pendant ton absence du vendredi 10 juillet 2026 au lundi 20 juillet 2026. Si tu ne peux pas venir, retire-toi ou préviens Club <b>x</b>. Si tu reviens plus tôt")
      expect(out.html).toContain("<strong>Attention\u00a0: </strong>Le mardi 14 juillet 2026")
      expect(out.html).toContain("chez Club &lt;b&gt;x&lt;/b&gt;.")
    })
    it(`${kind}: an email queued earlier keeps its sentence`, () => {
      const out = render(payload(kind, { ...data, absenceNotice: NOTICE }))
      expect(out.text).toContain(`Attention\u00a0: ${NOTICE}`)
      expect(out.html).toContain("<strong>Attention\u00a0: </strong>Le mardi 14 juillet 2026")
      expect(out.html).toContain("&lt;b&gt;x&lt;/b&gt;")
      const without = render(payload(kind, data))
      expect(without.text).not.toContain("Attention")
      expect(without.html).not.toContain("absence")
    })
  }
})
