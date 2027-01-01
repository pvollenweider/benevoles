/**
 * @vitest-environment jsdom
 */
// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import "@testing-library/jest-dom/vitest"
import { afterEach, describe, expect, it, vi } from "vitest"
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react"
import MyAnswersCard from "@/components/public/MyAnswersCard"
import { TeamNameProvider } from "@/components/public/TeamNameContext"
import { answersClosedText } from "@/lib/answer-changes"
import type { MyAnswerRow } from "@/lib/my-answers"
import type { AppLocale } from "../locales"
import { textsOutsideCatalogue } from "../outside-catalogue"
import { textsIn, textsOf } from "../testing"

// « Mes réponses » (#648), in the pseudo-language and, to see where `lang` is set, in German.
const rows: MyAnswerRow[] = [
  { id: "size", label: "Taille ?", answer: "M", type: "single", options: ["S", "M"], required: true, values: ["M"] },
  { id: "note", label: "Remarque ?", answer: null, type: "text", options: [], required: false, values: [] },
]
const own = ["Taille ?", "Remarque ?", "Ancienne ?", "Asso", "M", "S", "L"]
const show = (props: Partial<Parameters<typeof MyAnswersCard>[0]> = {}, locale = "fr-x-pseudo") =>
  render(<TeamNameProvider value="Asso"><MyAnswersCard rows={rows} edit={{ allowed: true }} token="tok" contactEmail="org@x.ch" eventTitle="Fête" {...props} /></TeamNameProvider>, { wrapper: textsIn(locale as AppLocale) })
const answer = (status: number, body: unknown) => vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify(body), { status })))
const save = () => {
  fireEvent.click(document.getElementById("my-answers-edit")!)
  fireEvent.submit(screen.getByRole("form"))
}

afterEach(() => { cleanup(); vi.unstubAllGlobals() })

describe("« Mes réponses », outside the catalogue", () => {
  it.each<[string, Partial<Parameters<typeof MyAnswersCard>[0]>]>([
    ["at rest", {}],
    ["with answers kept", { kept: [{ id: "k", label: "Ancienne ?", answer: "L" }] }],
    ["with only answers kept", { rows: [], kept: [{ id: "k", label: "Ancienne ?", answer: "L" }] }],
    ["after the deadline", { edit: { allowed: false, reason: "deadline" } }],
    ["once started", { edit: { allowed: false, reason: "started" } }],
    ["once ended", { edit: { allowed: false, reason: "ended" } }],
  ])("%s: nothing", (_name, props) => {
    show(props)
    expect(textsOutsideCatalogue(own)).toEqual([])
  })

  it.each<[string, number, unknown, string]>([
    ["saved", 200, { answers: rows, changed: 1 }, "status"],
    ["unchanged", 200, { answers: rows, changed: 0 }, "status"],
    ["failed", 500, {}, "alert"],
  ])("%s: nothing", async (_name, status, body, role) => {
    answer(status, body)
    show()
    save()
    expect(textsOutsideCatalogue(own)).toEqual([])
    await waitFor(() => expect(screen.getByRole(role)).toHaveTextContent(/^\[/))
    expect(textsOutsideCatalogue(own)).toEqual([])
  })

  it("an answer refused by the page, then by the server: the page's own sentence", async () => {
    show({ rows: [{ ...rows[0], answer: null, values: [] }, rows[1]] })
    save()
    expect(screen.getByText("[« Taille ? » est obligatoire.]")).toBeInTheDocument()
    cleanup()
    answer(400, { questionErrors: [{ questionId: "note", message: "En français." }], refusal: { code: "answers", answers: [{ question: "Remarque ?", problem: { code: "tooLong", max: 200 } }] } })
    show()
    save()
    expect(await screen.findByText("[« Remarque ? » : 200 caractères au plus.]")).toBeInTheDocument()
    expect(textsOutsideCatalogue(own)).toEqual([])
  })
})

describe("« Mes réponses » in another language", () => {
  const french = (c: HTMLElement) => [...c.querySelectorAll('[lang="fr"]')].map((e) => e.textContent)

  it("marks the questions and the choices the association wrote, not what the person typed", () => {
    expect(french(show({ rows: [rows[0], { ...rows[1], answer: "Végane", values: ["Végane"] }] }, "de").container)).toEqual(["Taille ?", "M", "Remarque ?"])
    cleanup()
    expect(show({}, "fr").container.querySelector("[lang]")).toBeNull()
  })

  it("marks neither the server's « Trop de tentatives » nor its own sentence", async () => {
    answer(429, { error: "Trop de tentatives." })
    show({}, "de")
    save()
    await waitFor(() => expect(screen.getByRole("alert")).toHaveTextContent("Trop de tentatives."))
    expect(screen.getByRole("alert")).not.toHaveAttribute("lang")
    answer(500, {})
    fireEvent.submit(screen.getByRole("form"))
    await waitFor(() => expect(screen.getByRole("alert")).toHaveTextContent("Enregistrement impossible."))
    expect(screen.getByRole("alert")).not.toHaveAttribute("lang")
  })
})

it("says why the answers are closed as the server does", () => {
  for (const reason of ["deadline", "started", "ended"] as const) expect(textsOf("myAnswers")(`closed.${reason}`)).toBe(answersClosedText(reason))
})
