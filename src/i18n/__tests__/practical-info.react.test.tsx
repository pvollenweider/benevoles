/**
 * @vitest-environment jsdom
 */
// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import "@testing-library/jest-dom/vitest"
import { afterEach, describe, expect, it, vi } from "vitest"
import { cleanup, render, screen } from "@testing-library/react"
import MyRegistrationsLayout from "@/app/my/[token]/layout"
import ShiftInfoList from "@/components/ShiftInfoList"
import MissionBriefCard from "@/components/public/MissionBriefCard"
import { TeamNameProvider } from "@/components/public/TeamNameContext"
import type { ShiftInfo } from "@/lib/shift-info"
import type { AppLocale } from "../locales"
import { textsOutsideCatalogue } from "../outside-catalogue"
import { textsIn } from "../testing"

vi.mock("@/lib/event-kind-server", () => ({ kindOfPersonalLink: async () => "benevolat" }))
vi.mock("next-intl/server", async () => (await import("../testing")).frenchServer)

// « Avant ta mission » and the practical info of a shift (#648).
const full: ShiftInfo = {
  locationDetails: "Entrée B", latitude: 46.2, longitude: 6.1, dayContactName: "Coordination", dayContactPhone: "079 111 11 11",
  sectorLeaderNames: ["Paul", "Anne"], instructions: "Gilet fourni", mealOnTheGo: true, readBefore: [{ title: "Tenir la caisse", url: "https://asso.example/caisse" }],
}
const known = ["Entrée B", "Coordination", "079 111 11 11", "Paul, Anne", "Paul", "Gilet fourni", "Tenir la caisse", "Accès", "Bar", "Asso", "vendredi 6 juin", "18:00–20:00", "18:00", "20:00"]
const brief = (info: ShiftInfo) => (
  <TeamNameProvider value="Asso">
    <MissionBriefCard shift={{ label: "Bar", date: "2031-06-06T00:00:00.000Z", startTime: "18:00", endTime: "20:00", ...info }} event={{ pages: [{ title: "Accès", url: "https://asso.example/acces" }] }} eventTitle="Fête" contactEmail="org@x.ch" />
  </TeamNameProvider>
)
const inLanguage = (ui: React.ReactElement, locale: string) => render(ui, { wrapper: textsIn(locale as AppLocale) }).container
const french = (c: HTMLElement) => [...c.querySelectorAll('[lang="fr"]')].map((e) => e.textContent)

afterEach(cleanup)

describe("the practical info of a shift", () => {
  it.each<[string, ShiftInfo]>([["everything", full], ["a meeting point, one leader, the shift's own contact", { latitude: 46.2, longitude: 6.1, contactPhone: "079 111 11 11", sectorLeaderNames: ["Paul"] }]])("%s: no text outside the catalogue", (_name, info) => {
    inLanguage(<ShiftInfoList info={info} />, "fr-x-pseudo")
    expect(textsOutsideCatalogue(known)).toEqual([])
    cleanup()
    inLanguage(brief(info), "fr-x-pseudo")
    expect(textsOutsideCatalogue(known)).toEqual([])
  })

  it("marks what the association wrote as French in another language, never the page's « Point de rendez-vous »", () => {
    expect(french(inLanguage(<ShiftInfoList info={full} />, "de"))).toEqual(["Entrée B", "Gilet fourni"])
    cleanup()
    expect(french(inLanguage(brief(full), "de"))).toEqual(["Bar", "Entrée B", "Gilet fourni", "Accès"])
    cleanup()
    expect(french(inLanguage(<ShiftInfoList info={{ latitude: 46.2, longitude: 6.1 }} />, "de"))).toEqual([])
    cleanup()
    expect(inLanguage(brief(full), "fr").querySelector("[lang]")).toBeNull()
  })

  it("the personal page's layout gives their texts", async () => {
    render(await MyRegistrationsLayout({ params: Promise.resolve({ token: "t".repeat(16) }), children: brief(full) }))
    expect(screen.getByRole("heading", { name: "Avant ta mission" })).toBeInTheDocument()
    expect(screen.getByRole("link", { name: "079 111 11 11, appeler Coordination" })).toBeInTheDocument()
    expect(screen.getByRole("link", { name: /^Voir sur la carte ?, Entrée B \(OpenStreetMap, ouvre dans un nouvel onglet\)$/ })).toBeInTheDocument()
  })
})
