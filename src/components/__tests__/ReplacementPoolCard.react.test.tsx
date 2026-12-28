// @vitest-environment jsdom
// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { afterEach, describe, expect, it, vi } from "vitest"
import "@testing-library/jest-dom/vitest"
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react"
import ReplacementPoolCard from "@/components/public/ReplacementPoolCard"

/** « Je peux dépanner » (#1927): unchecked by default, saved at once, back to the saved choice on a failure. */

const LINK = "t".repeat(16)
const json = (body: unknown, status = 200) => ({ ok: status < 300, status, json: async () => body })

afterEach(() => { cleanup(); vi.unstubAllGlobals() })

function show(first: { body: unknown; status?: number }, change: () => Promise<unknown> = async () => json({})) {
  const f = vi.fn(async (_url: string, init?: RequestInit) => (init?.method ? change() : json(first.body, first.status)))
  vi.stubGlobal("fetch", f)
  render(<ReplacementPoolCard token={LINK} />)
  return f
}
const no = { body: { available: true, joined: false } }

describe("ReplacementPoolCard", () => {
  it.each([["the event doesn't offer it", { body: { available: false } }], ["the choice can't be read", { body: {}, status: 500 }]])("shows nothing when %s", async (_n, first) => {
    const f = show(first)
    await waitFor(() => expect(f).toHaveBeenCalled())
    expect(screen.queryByRole("checkbox")).not.toBeInTheDocument()
  })

  it("starts unchecked, with the approved words as name and description", async () => {
    show(no)
    const box = await screen.findByRole("checkbox", { name: "Je peux dépanner : je veux bien recevoir un email quand une place se libère." })
    expect(box).not.toBeChecked()
    expect(box).toHaveAccessibleDescription("Je peux changer d'avis à tout moment.")
    expect(screen.getByRole("heading", { level: 2, name: "Dépanner l'équipe" })).toBeInTheDocument()
  })

  it("agrees, then takes it back, each said once saved, focus kept", async () => {
    const f = show(no)
    const box = await screen.findByRole("checkbox")
    box.focus()
    fireEvent.click(box)
    await waitFor(() => expect(screen.getByRole("status")).toHaveTextContent("tu pourras recevoir un email"))
    fireEvent.click(box)
    await waitFor(() => expect(screen.getByRole("status")).toHaveTextContent("tu ne recevras plus d'email pour dépanner"))
    expect(f.mock.calls.slice(1).map((c) => c[1]?.method)).toEqual(["PUT", "DELETE"])
    expect(box).not.toBeChecked()
    expect(box).toHaveFocus()
  })

  it.each([
    ["an expired link", async () => json({}, 404), /nouveau lien/],
    ["no connection", async () => { throw new Error("offline") }, /Connexion impossible/],
  ])("unticks and says why on %s", async (_n, change, text) => {
    show(no, change)
    const box = await screen.findByRole("checkbox")
    fireEvent.click(box)
    await waitFor(() => expect(screen.getByRole("alert")).toHaveTextContent(text))
    expect(box).not.toBeChecked()
    expect(box).toHaveAccessibleDescription(text)
  })
})
