/**
 * @vitest-environment jsdom
 */
// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import "@testing-library/jest-dom/vitest"
import { afterEach, describe, expect, it, vi } from "vitest"
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react"
import OrgPersonalPage from "@/components/public/OrgPersonalPage"
import { buildOrgPageData } from "@/lib/org-personal-page"
import { ORG_LINK_RENEWED_RESPONSE } from "@/lib/personal-link"
import type { AppLocale } from "../locales"
import { textsOutsideCatalogue } from "../outside-catalogue"
import { textsIn, textsOf } from "../testing"

// The page of all the registrations of an organisation (#1429, #648): the states, the scope of the
// link and the answer to its renewal were sentences of the server.
const link = "t".repeat(16)
const data = buildOrgPageData({
  volunteer: { firstName: "Chloé", lastName: "Roy", email: "chloe@example.org" },
  organization: { name: "Les Amis", slug: "amis", timeZone: "Europe/Zurich" },
  now: new Date("2031-01-01T08:00:00Z"), timeZone: "Europe/Zurich", orgHomeUrl: "https://amis.example",
  registrations: ([["active", null], ["waiting", 3], ["waiting", null], ["offered", null], ["requested", null]] as const).map(([status, waitingPosition], i) => ({
    id: `r${i}`, status, waitingPosition, waitingExpiresAt: status === "offered" ? "2031-05-01T10:00:00Z" : null, outsideVolunteering: i === 0,
    shift: { id: `s${i}`, roleName: "Bar", label: "Bar", date: `2031-05-0${i + 3}T00:00:00.000Z`, startTime: "10:00", endTime: "12:00" },
    event: { id: "e1", title: "Fête", slug: "fete", publicStatus: "published", cancelDeadlineDays: null, cancelDeadlineHours: null },
  })),
})
const known = ["Chloé", "Roy", "Les Amis", "Fête", "Bar", "benevol.app v", "Jeudi", "jeudi", "Samedi", "samedi", "Dimanche", "dimanche", "Lundi", "lundi", "Mardi", "mardi", "Mercredi", "mercredi", "1er mai", "mai", "10h–12h", "10h", "12h"]
const show = (locale: string) => render(<OrgPersonalPage token={link} data={data} />, { wrapper: textsIn(locale as AppLocale) }).container
const answer = (status: number, body: unknown) => vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify(body), { status })))
const renew = (c: HTMLElement) => fireEvent.click([...c.querySelectorAll("#org-renew-title ~ button")][0])
const result = (c: HTMLElement) => c.querySelector("#org-renew-title ~ [role=status]")!

afterEach(() => { cleanup(); vi.unstubAllGlobals() })

describe("the page of all the registrations, outside the catalogue", () => {
  it.each([200, 500])("nothing, before and after a renewal (answer %i)", async (status) => {
    answer(status, {})
    const c = show("fr-x-pseudo")
    expect(textsOutsideCatalogue(known)).toEqual([])
    renew(c)
    await waitFor(() => expect(result(c)).toHaveTextContent(status === 200 ? /^\[Ton lien a été renouvelé/ : /^\[Le renouvellement/))
    expect(textsOutsideCatalogue(known)).toEqual([])
  })
})

it("says the server's sentence on a renewal: a page opened before an update shows the server's own", () => {
  expect(textsOf("orgPage")("link.renewed")).toBe(ORG_LINK_RENEWED_RESPONSE)
})

it("in another language, marks what the association wrote and the server's refusal", async () => {
  answer(404, { error: "Ce lien ne fonctionne plus." })
  const c = show("de")
  for (const text of ["Les Amis", "Fête", "Bar"]) expect(screen.getAllByText(text)[0]).toHaveAttribute("lang", "fr")
  renew(c)
  await waitFor(() => expect(result(c)).toHaveTextContent("Ce lien ne fonctionne plus."))
  expect(result(c)).toHaveAttribute("lang", "fr")
})
