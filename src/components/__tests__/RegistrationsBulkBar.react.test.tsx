/**
 * @vitest-environment jsdom
 */
import { describe, it, expect, vi, afterEach } from "vitest"
import "@testing-library/jest-dom/vitest"
import { render, screen, fireEvent, cleanup } from "@testing-library/react"
import BulkActionsBar from "../admin/registrations/BulkActionsBar"

// The toolbar of the actions on the selected registrations, on its own.
const base = {
  selectedCount: 2, toCheckInCount: 2, toUndoCount: 0, toMarkAbsentCount: 2, toUndoAbsentCount: 0, toMarkLeftEarlyCount: 0, toUndoLeftEarlyCount: 0, toMarkOutsideCount: 0, toUnmarkOutsideCount: 0, activeCount: 2, noneWithEmail: false, noActiveWithEmail: false, busy: false,
  onPresence: () => {}, onAbsence: () => {}, onDeparture: () => {}, onOutsideVolunteering: () => {}, onMakeResponsible: () => {}, onResendLink: () => {}, onCancelRegistrations: () => {}, onClearSelection: () => {},
}

describe("BulkActionsBar", () => {
  afterEach(cleanup)

  it("counts the selection and runs each action", () => {
    const onPresence = vi.fn(), onMakeResponsible = vi.fn(), onResendLink = vi.fn(), onCancelRegistrations = vi.fn(), onClearSelection = vi.fn()
    render(<BulkActionsBar {...base} toUndoCount={1} onPresence={onPresence} onMakeResponsible={onMakeResponsible} onResendLink={onResendLink} onCancelRegistrations={onCancelRegistrations} onClearSelection={onClearSelection} />)
    expect(screen.getByText("2 sélectionnées")).toBeInTheDocument()
    fireEvent.click(screen.getByRole("button", { name: "Marquer présents (2)" }))
    expect(onPresence).toHaveBeenLastCalledWith(true)
    fireEvent.click(screen.getByRole("button", { name: "Annuler la présence (1)" }))
    expect(onPresence).toHaveBeenLastCalledWith(false)
    fireEvent.click(screen.getByRole("button", { name: "Rendre responsable" }))
    fireEvent.click(screen.getByRole("button", { name: "Renvoyer le lien" }))
    fireEvent.click(screen.getByRole("button", { name: "Retirer de leur créneau (2)" }))
    fireEvent.click(screen.getByRole("button", { name: "Désélectionner" }))
    expect(onMakeResponsible).toHaveBeenCalledTimes(1)
    expect(onResendLink).toHaveBeenCalledTimes(1)
    expect(onCancelRegistrations).toHaveBeenCalledTimes(1)
    expect(onClearSelection).toHaveBeenCalledTimes(1)
  })

  it("offers each outside-volunteering action for its own part of a mixed selection (#1929)", () => {
    const onOutsideVolunteering = vi.fn()
    const { rerender } = render(<BulkActionsBar {...base} toMarkOutsideCount={2} toUnmarkOutsideCount={1} onOutsideVolunteering={onOutsideVolunteering} />)
    fireEvent.click(screen.getByRole("button", { name: "Marquer hors bénévolat (2)" }))
    expect(onOutsideVolunteering).toHaveBeenLastCalledWith(true)
    fireEvent.click(screen.getByRole("button", { name: "Compter comme bénévolat (1)" }))
    expect(onOutsideVolunteering).toHaveBeenLastCalledWith(false)
    rerender(<BulkActionsBar {...base} toMarkOutsideCount={2} onOutsideVolunteering={onOutsideVolunteering} busy />)
    const mark = screen.getByRole("button", { name: "Marquer hors bénévolat (2)" })
    fireEvent.click(mark)
    expect(mark).toHaveAttribute("aria-disabled", "true")
    expect(onOutsideVolunteering).toHaveBeenCalledTimes(2)
    expect(screen.queryByRole("button", { name: /Compter comme bénévolat/ })).toBeNull()
  })

  it("keeps « Marquer présent » focusable but inert when nobody is left to mark", () => {
    const onPresence = vi.fn()
    render(<BulkActionsBar {...base} selectedCount={1} toCheckInCount={0} onPresence={onPresence} />)
    const mark = screen.getByRole("button", { name: "Marquer présent (0)" })
    expect(mark).toHaveAttribute("aria-disabled", "true")
    expect(mark).toBeEnabled()
    fireEvent.click(mark)
    expect(onPresence).not.toHaveBeenCalled()
    expect(screen.queryByRole("button", { name: /Annuler la présence/ })).toBeNull()
  })

  it("is a group named for the selection", () => {
    render(<BulkActionsBar {...base} />)
    expect(screen.getByRole("group", { name: "Actions sur la sélection" })).toContainElement(screen.getByRole("button", { name: "Désélectionner" }))
  })

  // #555: a disabled button under the focus dropped it to the page; they stay focusable and inert.
  it("keeps the actions focusable but inert while a request runs", () => {
    const onPresence = vi.fn(), onMakeResponsible = vi.fn(), onResendLink = vi.fn(), onCancelRegistrations = vi.fn()
    const handlers = { onPresence, onMakeResponsible, onResendLink, onCancelRegistrations }
    const { rerender } = render(<BulkActionsBar {...base} {...handlers} toUndoCount={1} />)
    const undo = screen.getByRole("button", { name: "Annuler la présence (1)" })
    undo.focus()
    rerender(<BulkActionsBar {...base} {...handlers} toUndoCount={1} busy />)
    expect(undo).toHaveFocus()
    const inert = [undo, screen.getByRole("button", { name: "Rendre responsable" }), screen.getByRole("button", { name: "Renvoyer le lien" }), screen.getByRole("button", { name: /^Retirer de leur créneau/ })]
    expect(inert).toHaveLength(4)
    for (const b of inert) {
      expect(b).toBeEnabled()
      expect(b).toHaveAttribute("aria-disabled", "true")
      fireEvent.click(b)
    }
    expect(onPresence).not.toHaveBeenCalled()
    expect(onMakeResponsible).not.toHaveBeenCalled()
    expect(onResendLink).not.toHaveBeenCalled()
    expect(onCancelRegistrations).not.toHaveBeenCalled()
  })

  it("keeps the actions inert when nobody qualifies", () => {
    const onMakeResponsible = vi.fn(), onResendLink = vi.fn(), onCancelRegistrations = vi.fn()
    render(<BulkActionsBar {...base} activeCount={0} noneWithEmail noActiveWithEmail onMakeResponsible={onMakeResponsible} onResendLink={onResendLink} onCancelRegistrations={onCancelRegistrations} />)
    for (const name of ["Rendre responsable", "Renvoyer le lien", "Retirer de leur créneau (0)"]) {
      const b = screen.getByRole("button", { name })
      expect(b).toHaveAttribute("aria-disabled", "true")
      fireEvent.click(b)
    }
    expect(onMakeResponsible).not.toHaveBeenCalled()
    expect(onResendLink).not.toHaveBeenCalled()
    expect(onCancelRegistrations).not.toHaveBeenCalled()
  })

  // The « absent » state (#1141).
  it("offers to mark the expected people absent, and to undo an absence only when there is one", () => {
    const onAbsence = vi.fn()
    const { rerender } = render(<BulkActionsBar {...base} onAbsence={onAbsence} />)
    // The count is in the label; no undo while nobody selected is absent.
    expect(screen.queryByRole("button", { name: /Annuler l'absence/ })).toBeNull()
    fireEvent.click(screen.getByRole("button", { name: "Marquer absents (2)" }))
    expect(onAbsence).toHaveBeenLastCalledWith(true)
    rerender(<BulkActionsBar {...base} toMarkAbsentCount={1} toUndoAbsentCount={2} onAbsence={onAbsence} />)
    expect(screen.getByRole("button", { name: "Marquer absent (1)" })).toBeInTheDocument()
    fireEvent.click(screen.getByRole("button", { name: "Annuler l'absence (2)" }))
    expect(onAbsence).toHaveBeenLastCalledWith(false)
  })

  it("keeps « Marquer absent » focusable but inert when nobody is expected, and both inert while a request runs", () => {
    const onAbsence = vi.fn()
    const { rerender } = render(<BulkActionsBar {...base} toMarkAbsentCount={0} toUndoAbsentCount={1} onAbsence={onAbsence} />)
    const mark = screen.getByRole("button", { name: "Marquer absent (0)" })
    expect(mark).toHaveAttribute("aria-disabled", "true")
    expect(mark).toBeEnabled()
    fireEvent.click(mark)
    const undo = screen.getByRole("button", { name: "Annuler l'absence (1)" })
    undo.focus()
    rerender(<BulkActionsBar {...base} toMarkAbsentCount={2} toUndoAbsentCount={1} onAbsence={onAbsence} busy />)
    expect(undo).toHaveFocus()
    for (const b of [undo, screen.getByRole("button", { name: "Marquer absents (2)" })]) {
      expect(b).toBeEnabled()
      expect(b).toHaveAttribute("aria-disabled", "true")
      fireEvent.click(b)
    }
    expect(onAbsence).not.toHaveBeenCalled()
  })

  it("the absence buttons are not red: an absence is a fact, not an error", () => {
    render(<BulkActionsBar {...base} toUndoAbsentCount={1} />)
    for (const name of ["Marquer absents (2)", "Annuler l'absence (1)"]) {
      expect(screen.getByRole("button", { name }).className).not.toMatch(/red-/)
    }
  })

  // The left-early state (#1141): its pair stays adjacent, after the absence pair.
  it("offers the departure pair only when it applies, after the absence pair and before the other actions", () => {
    const onDeparture = vi.fn()
    const { rerender } = render(<BulkActionsBar {...base} toMarkAbsentCount={0} toMarkLeftEarlyCount={0} toUndoLeftEarlyCount={0} onDeparture={onDeparture} />)
    expect(screen.queryByRole("button", { name: /avant la fin/ })).toBeNull()
    expect(screen.queryByRole("button", { name: /Annuler le départ/ })).toBeNull()
    rerender(<BulkActionsBar {...base} toMarkAbsentCount={0} toMarkLeftEarlyCount={2} toUndoLeftEarlyCount={1} onDeparture={onDeparture} />)
    const mark = screen.getByRole("button", { name: "Marquer partis avant la fin (2)" })
    const undo = screen.getByRole("button", { name: "Annuler le départ (1)" })
    expect(mark.compareDocumentPosition(undo) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(screen.getByRole("button", { name: "Marquer absent (0)" }).compareDocumentPosition(mark) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(undo.compareDocumentPosition(screen.getByRole("button", { name: "Rendre responsable" })) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    fireEvent.click(mark)
    expect(onDeparture).toHaveBeenLastCalledWith(true)
    fireEvent.click(undo)
    expect(onDeparture).toHaveBeenLastCalledWith(false)
    // One person: singular, like the other actions.
    rerender(<BulkActionsBar {...base} toMarkAbsentCount={0} toMarkLeftEarlyCount={1} onDeparture={onDeparture} />)
    expect(screen.getByRole("button", { name: "Marquer parti avant la fin (1)" })).toBeInTheDocument()
  })

  it("keeps the departure buttons focusable but inert while a request runs", () => {
    const onDeparture = vi.fn()
    const { rerender } = render(<BulkActionsBar {...base} toMarkLeftEarlyCount={2} toUndoLeftEarlyCount={1} onDeparture={onDeparture} />)
    const undo = screen.getByRole("button", { name: "Annuler le départ (1)" })
    undo.focus()
    rerender(<BulkActionsBar {...base} toMarkLeftEarlyCount={2} toUndoLeftEarlyCount={1} onDeparture={onDeparture} busy />)
    expect(undo).toHaveFocus()
    for (const b of [undo, screen.getByRole("button", { name: "Marquer partis avant la fin (2)" })]) {
      expect(b).toBeEnabled()
      expect(b).toHaveAttribute("aria-disabled", "true")
      fireEvent.click(b)
    }
    expect(onDeparture).not.toHaveBeenCalled()
  })
})
