/**
 * @vitest-environment jsdom
 */
// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import "@testing-library/jest-dom/vitest"
import { afterEach, describe, expect, it, vi } from "vitest"
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react"
import DeclineInvite from "@/components/public/DeclineInvite"
import type { AppLocale } from "../locales"
import { textsOutsideCatalogue } from "../outside-catalogue"
import { textsIn } from "../testing"

// « Je ne suis pas disponible pour cet événement » (#558, #648), at each step.
const link = "t".repeat(16)
const show = (declined = false) => render(<DeclineInvite token={link} eventSlug="fete" initialDeclined={declined} />, { wrapper: textsIn("fr-x-pseudo" as AppLocale) })
const answer = (ok: boolean) => vi.stubGlobal("fetch", vi.fn(async () => ({ ok })))

afterEach(() => { cleanup(); vi.unstubAllGlobals() })

describe("« Je ne suis pas disponible », outside the catalogue", () => {
  it.each([true, false])("nothing at any step (request accepted: %s)", async (ok) => {
    answer(ok)
    show()
    expect(textsOutsideCatalogue([])).toEqual([])
    fireEvent.click(screen.getByRole("button"))
    expect(screen.getByRole("alertdialog")).toHaveAccessibleName("[Confirmer que tu n'es pas disponible ?]")
    expect(textsOutsideCatalogue([])).toEqual([])
    fireEvent.click(screen.getByRole("button", { name: "[Confirmer]" }))
    expect(screen.getByText("[Envoi en cours…]")).toBeInTheDocument()
    await waitFor(() => expect(screen.getByRole(ok ? "status" : "alert")).toHaveTextContent(ok ? /^\[Tu as indiqué/ : /^\[La confirmation/))
    expect(textsOutsideCatalogue([])).toEqual([])
  })
  it("nothing once declined on an earlier visit", () => {
    show(true)
    expect(textsOutsideCatalogue([])).toEqual([])
  })
})
