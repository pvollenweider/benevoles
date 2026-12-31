/**
 * @vitest-environment jsdom
 */
// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { describe, it, expect, afterEach, vi } from "vitest"
import "@testing-library/jest-dom/vitest"
import { cleanup, fireEvent, render, screen } from "@/i18n/testing-render"
import { EditMemberModal } from "@/components/admin/members/MemberFormModals"
import type { Member } from "@/lib/members-list"

const KEPT = "Vous pouvez corriger cette adresse email, mais pas la supprimer ici. Renseignez une adresse pour enregistrer."
const REFUSED = "Enregistrement impossible : l'adresse email ne peut pas rester vide."

afterEach(() => { cleanup(); vi.unstubAllGlobals() })

const member = (email: string | null) => ({
  id: "mem-1", firstName: "Nadia", lastName: "Berset", email, phone: null, tags: [], notes: null, active: true,
  availabilityPeriods: [], availabilityNote: null, deletion: { eligible: false },
}) as unknown as Member

describe("« Modifier le membre » with an emptied email (#1587)", () => {
  it("says under the field that the address cannot be removed, refuses to save, keeps the form and focuses the field", () => {
    const fetchMock = vi.fn()
    vi.stubGlobal("fetch", fetchMock)
    const onSaved = vi.fn()
    render(<EditMemberModal member={member("nadia.berset@example.ch")} onClose={() => {}} onSaved={onSaved} />)
    const email = screen.getByRole("textbox", { name: "Email" })
    fireEvent.change(screen.getByRole("textbox", { name: "Prénom" }), { target: { value: "Nadine" } })
    fireEvent.change(email, { target: { value: "" } })
    expect(screen.getAllByText(KEPT).length).toBeGreaterThan(0)

    fireEvent.click(screen.getByRole("button", { name: "Enregistrer" }))
    expect(fetchMock).not.toHaveBeenCalled()
    expect(onSaved).not.toHaveBeenCalled()
    expect(email).toHaveAttribute("aria-invalid", "true")
    expect(email).toHaveFocus()
    expect(screen.getByRole("textbox", { name: "Prénom" })).toHaveValue("Nadine")
    expect(email).toHaveAccessibleDescription(`${KEPT} ${REFUSED}`)
  })

  it("lets a member without an address be saved with the field empty", async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify({ id: "mem-1" }), { status: 200, headers: { "Content-Type": "application/json" } }))
    vi.stubGlobal("fetch", fetchMock)
    render(<EditMemberModal member={member(null)} onClose={() => {}} onSaved={() => {}} />)
    expect(screen.queryByText(KEPT)).toBeNull()
    fireEvent.click(screen.getByRole("button", { name: "Enregistrer" }))
    await vi.waitFor(() => expect(fetchMock).toHaveBeenCalled())
  })
})
