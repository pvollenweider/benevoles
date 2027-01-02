/**
 * @vitest-environment jsdom
 */
// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import "@testing-library/jest-dom/vitest"
import { afterEach, expect, it, vi } from "vitest"
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react"
import HandoverLayout, { generateMetadata } from "@/app/passation/[token]/layout"
import HandoverPage from "@/app/passation/[token]/page"
import type { AppLocale } from "../locales"
import { textsOutsideCatalogue } from "../outside-catalogue"
import { textsIn } from "../testing"

vi.mock("next/navigation", () => ({ useParams: () => ({ token: "t".repeat(24) }) }))
vi.mock("@/components/PublicFooter", () => ({ default: ({ texts }: { texts?: object }) => <footer>{texts ? "" : "Pied"}</footer> }))
vi.mock("@/lib/event-kind-server", () => ({ kindOfHandoverLink: async () => "benevolat" }))
vi.mock("next-intl/server", async () => (await import("../testing")).frenchServer)

// The page of a handover link (#1923) in the catalogue (#1981).
const days = { transfer: ["2099-03-03", "2099-03-10"], kept: ["2099-02-24"], dropped: ["2099-03-17", "2099-03-24"] }
const needs = { name: true, phone: true, birthDate: [{ roleName: "Bar", minAge: 18 }], questions: [{ id: "q1", label: "Taille", type: "text", options: [], required: true }], convention: true }
const offer = { kind: "offer", holderName: "Thomas Weber", eventTitle: "Fête", organizationName: "Les Amis", roleName: "Bar", startTime: "18:00", endTime: "22:00", days, expiresDay: "2099-02-20", needs, convention: "Nos règles", approval: true }
const known = ["Thomas Weber", "Thomas", "Fête", "Les Amis", "Bar", "Taille", "Nos règles", "18:00", "22:00", ...["mardi 3 mars", "mardi 10 mars", "mardi 24 février", "mardi 17 mars", "mardi 24 mars", "vendredi 20 février"].flatMap((d) => [`${d} 2099`, `${d[0].toUpperCase()}${d.slice(1)} 2099`])]

function serve(get: unknown, posts: [number, unknown][] = [], status = 200) {
  vi.stubGlobal("fetch", vi.fn(async (_url: string, init?: RequestInit) => {
    const [s, body] = init?.method === "POST" ? posts.shift()! : [status, get]
    return new Response(JSON.stringify(body), { status: s })
  }))
}
const show = (locale = "fr-x-pseudo") => render(<HandoverPage />, { wrapper: textsIn(locale as AppLocale) }).container
const clean = () => expect(textsOutsideCatalogue(known)).toEqual([])
afterEach(() => { cleanup(); vi.unstubAllGlobals() })

it.each([["waiting", 200], ["applied", 200], ["gone", 404], ["too_many", 429], ["offline", 500]])("the state « %s »: nothing outside the catalogue", async (kind, status) => {
  serve({ kind }, [], status)
  show()
  expect(await screen.findByRole("heading", { level: 1 })).toHaveTextContent(/^\[/)
  clean()
  expect(document.title).toMatch(/^\[/)
})

it("the offer, its convention, what to correct, the outcome, the refusals: nothing outside the catalogue", async () => {
  serve(offer, [
    [200, { kind: "needs_profile", needs, errors: [{ field: "phone", code: "phone", max: 100, message: "x" }, { field: "convention", code: "convention", max: 100, message: "x" }, { questionId: "q1", question: "Taille", problem: { code: "required" }, message: "x" }] }],
    [200, { kind: "refused", reason: "overlap" }],
    [200, { kind: "preview", days, termsHash: "h", needsApproval: true }],
    [200, { kind: "new_terms", days: { ...days, transfer: ["2099-03-10"] }, termsHash: "h2" }],
    [500, {}],
  ])
  const c = show()
  await screen.findByRole("heading", { level: 1 })
  clean()
  fireEvent.click(screen.getByRole("button", { name: "convention des bénévoles" }))
  expect(await screen.findByRole("dialog")).toBeInTheDocument()
  clean()
  fireEvent.click(screen.getByRole("button", { name: "[J'ai lu et j'accepte]" }))
  const check = () => fireEvent.submit(c.querySelector("form")!)
  check()
  expect(await screen.findByRole("heading", { name: "[À corriger]" })).toBeInTheDocument()
  clean()
  check()
  await waitFor(() => expect(screen.getAllByRole("alert")[0]).toHaveTextContent("[Une des dates chevauche"))
  clean()
  check()
  fireEvent.click(await screen.findByRole("button", { name: "[Accepter]" }))
  await waitFor(() => expect(c.querySelector("#ho-preview-changed")).toBeInTheDocument())
  clean()
  fireEvent.click(screen.getByRole("button", { name: "[Refuser la proposition]" }))
  fireEvent.click(screen.getByRole("button", { name: "[Oui, refuser]" }))
  await waitFor(() => expect(screen.getAllByRole("alert").at(-1)).toHaveTextContent("[La demande n'a pas abouti"))
  clean()
})

it("says a sentence only the server has, already in the page's language, in the field and the summary", async () => {
  serve(offer, [[200, { kind: "needs_profile", needs, errors: [{ field: "phone", message: "Phrase du serveur." }] }]])
  const c = show("el")
  await screen.findByRole("heading", { level: 1 })
  fireEvent.submit(c.querySelector("form")!)
  await waitFor(() => expect(screen.getAllByText("Phrase du serveur.")).toHaveLength(2))
  for (const e of screen.getAllByText("Phrase du serveur.")) expect(e).not.toHaveAttribute("lang")
})

it("the layout gives the page its texts and its title", async () => {
  serve({ kind: "gone" }, [], 404)
  const { container } = render(await HandoverLayout({ params: Promise.resolve({ token: "t".repeat(24) }), children: <HandoverPage /> }))
  expect(await screen.findByRole("heading", { level: 1, name: "Cette proposition est terminée" })).toBeInTheDocument()
  expect(container.innerHTML).not.toMatch(/handover\.|footer\./)
  expect(await generateMetadata()).toEqual({ title: "Proposition de reprise", robots: { index: false } })
})
