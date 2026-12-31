/**
 * @vitest-environment jsdom
 */
import { describe, it, expect, vi, afterEach, beforeEach } from "vitest"
import "@testing-library/jest-dom/vitest"
import { render, screen, cleanup, fireEvent, waitFor } from "@/i18n/testing-render"
import StoryView from "../admin/event-log/StoryView"
import ReplayView from "../admin/event-log/ReplayView"
import { ReplayPicker, StoryPicker } from "../admin/event-log/Pickers"
import eventLog from "../../../messages/fr/events/event-log.json"

const REPLAY_CANDIDATES_LOAD_ERROR = eventLog.replays.listFailed
const REPLAY_LOAD_ERROR = eventLog.replays.failed
const STORY_CANDIDATES_LOAD_ERROR = eventLog.stories.listFailed
const STORY_LOAD_ERROR = eventLog.stories.failed

// #1272: a refused or failed read of the event log used to end in the empty state, as if there
// were nothing to show, with the error swallowed. It is now said in the status element.
describe("event log views when the request fails", () => {
  const fetchMock = vi.fn()
  beforeEach(() => {
    fetchMock.mockReset()
    vi.stubGlobal("fetch", fetchMock)
  })
  afterEach(() => {
    cleanup()
    vi.unstubAllGlobals()
  })

  const scope = { entityType: "shift", entityId: "s1" }

  it("story: says it could not load on a refused answer, not « Rien à raconter »", async () => {
    fetchMock.mockResolvedValueOnce({ ok: false, status: 403, json: async () => ({ error: "Accès refusé" }) })
    render(<StoryView eventId="evt-1" rootId="log-1" onClear={() => {}} />)
    const status = await screen.findByText(STORY_LOAD_ERROR)
    expect(status).toHaveAttribute("role", "status")
    expect(status).toHaveClass("text-red-700")
    expect(screen.queryByText("Rien à raconter pour cette entrée.")).toBeNull()
  })

  it("story: says it could not load on a network error", async () => {
    fetchMock.mockRejectedValueOnce(new TypeError("Failed to fetch"))
    render(<StoryView eventId="evt-1" rootId="log-1" onClear={() => {}} />)
    expect(await screen.findByText(STORY_LOAD_ERROR)).toBeInTheDocument()
  })

  it("story: an empty chain still says there is nothing to tell", async () => {
    fetchMock.mockResolvedValueOnce({ ok: true, status: 200, json: async () => ({ entries: [], shiftLabels: {}, timeZone: "Europe/Zurich" }) })
    render(<StoryView eventId="evt-1" rootId="log-1" onClear={() => {}} />)
    expect(await screen.findByText("Rien à raconter pour cette entrée.")).toBeInTheDocument()
  })

  it("replay: says it could not load, in the status element, with the way to another element", async () => {
    fetchMock.mockResolvedValueOnce({ ok: false, status: 500, json: async () => { throw new SyntaxError("Unexpected token <") } })
    const onClear = vi.fn()
    render(<ReplayView eventId="evt-1" scope={scope} onClear={onClear} />)
    const status = await screen.findByText(REPLAY_LOAD_ERROR)
    expect(status).toHaveAttribute("role", "status")
    expect(screen.queryByText("Aucun historique pour cet élément.")).toBeNull()
    fireEvent.click(screen.getByRole("button", { name: "Changer d'élément" }))
    expect(onClear).toHaveBeenCalled()
  })

  it("replay: says it could not load on a network error", async () => {
    fetchMock.mockRejectedValueOnce(new TypeError("Failed to fetch"))
    render(<ReplayView eventId="evt-1" scope={scope} onClear={() => {}} />)
    expect(await screen.findByText(REPLAY_LOAD_ERROR)).toBeInTheDocument()
  })

  it("replay: no history is still the empty state", async () => {
    fetchMock.mockResolvedValueOnce({ ok: true, status: 200, json: async () => ({ entries: [], shiftLabels: {} }) })
    render(<ReplayView eventId="evt-1" scope={scope} onClear={() => {}} />)
    expect(await screen.findByText("Aucun historique pour cet élément.")).toBeInTheDocument()
  })
})

// #1557: the two pickers read `data.candidates` without checking the answer. A refused answer
// left the list undefined and the tab crashed on `candidates.length`; a network error showed the
// empty state. Both now say the list could not be loaded, with a way to try again.
describe("event log pickers when the list cannot be loaded", () => {
  const fetchMock = vi.fn()
  beforeEach(() => {
    fetchMock.mockReset()
    vi.stubGlobal("fetch", fetchMock)
  })
  afterEach(() => {
    cleanup()
    vi.unstubAllGlobals()
  })

  const REPLAY_EMPTY = /^Rien à rejouer pour l'instant/
  const STORY_EMPTY = /^Aucun enchaînement à raconter pour l'instant/
  const refused = { ok: false, status: 401, json: async () => ({ error: "Non autorisé" }) }

  it("replay picker: a refused answer says the list could not be loaded, without crashing", async () => {
    fetchMock.mockResolvedValueOnce(refused)
    render(<ReplayPicker eventId="evt-1" onPick={() => {}} />)
    const status = await screen.findByText(REPLAY_CANDIDATES_LOAD_ERROR)
    expect(status).toHaveAttribute("role", "status")
    expect(screen.queryByText(REPLAY_EMPTY)).toBeNull()
    expect(screen.getByRole("button", { name: "Réessayer" })).toBeInTheDocument()
  })

  it("replay picker: the failure is said in the status element that said « Chargement… », so it is announced", async () => {
    let fail: (e: Error) => void = () => {}
    fetchMock.mockReturnValueOnce(new Promise((_resolve, reject) => { fail = reject }))
    render(<ReplayPicker eventId="evt-1" onPick={() => {}} />)
    const status = screen.getByRole("status")
    expect(status).toHaveTextContent("Chargement…")
    fail(new TypeError("Failed to fetch"))
    expect(await screen.findByText(REPLAY_CANDIDATES_LOAD_ERROR)).toBe(status)
  })

  it("replay picker: a retry that fails again keeps the button, its focus and the sentence", async () => {
    fetchMock.mockRejectedValue(new TypeError("Failed to fetch"))
    render(<ReplayPicker eventId="evt-1" onPick={() => {}} />)
    const retry = await screen.findByRole("button", { name: "Réessayer" })
    retry.focus()
    fireEvent.click(retry)
    expect(retry).toHaveAttribute("aria-disabled", "true")
    await waitFor(() => expect(retry).not.toHaveAttribute("aria-disabled"))
    expect(fetchMock).toHaveBeenCalledTimes(2)
    expect(retry).toHaveFocus()
    expect(screen.getByText(REPLAY_CANDIDATES_LOAD_ERROR)).toBeInTheDocument()
  })

  it("replay picker: an answer without a list is a failed load too", async () => {
    fetchMock.mockResolvedValueOnce({ ok: true, status: 200, json: async () => ({}) })
    render(<ReplayPicker eventId="evt-1" onPick={() => {}} />)
    expect(await screen.findByText(REPLAY_CANDIDATES_LOAD_ERROR)).toBeInTheDocument()
  })

  it("replay picker: a network error is not « Rien à rejouer »", async () => {
    fetchMock.mockRejectedValueOnce(new TypeError("Failed to fetch"))
    render(<ReplayPicker eventId="evt-1" onPick={() => {}} />)
    expect(await screen.findByText(REPLAY_CANDIDATES_LOAD_ERROR)).toBeInTheDocument()
    expect(screen.queryByText(REPLAY_EMPTY)).toBeNull()
  })

  it("replay picker: an empty list is still the empty state", async () => {
    fetchMock.mockResolvedValueOnce({ ok: true, status: 200, json: async () => ({ candidates: [] }) })
    render(<ReplayPicker eventId="evt-1" onPick={() => {}} />)
    expect(await screen.findByText(REPLAY_EMPTY)).toBeInTheDocument()
    expect(screen.queryByRole("button", { name: "Réessayer" })).toBeNull()
  })

  it("replay picker: « Réessayer » loads again, shows the list and moves the focus to it", async () => {
    fetchMock
      .mockRejectedValueOnce(new TypeError("Failed to fetch"))
      .mockResolvedValueOnce({ ok: true, status: 200, json: async () => ({ candidates: [{ entityType: "shift", entityId: "s1", label: "Bar, samedi 10 h", count: 3 }] }) })
    const onPick = vi.fn()
    render(<ReplayPicker eventId="evt-1" onPick={onPick} />)
    const retry = await screen.findByRole("button", { name: "Réessayer" })
    retry.focus()
    fireEvent.click(retry)

    const row = await screen.findByRole("button", { name: /Bar, samedi 10 h/ })
    expect(fetchMock).toHaveBeenCalledTimes(2)
    expect(screen.queryByText(REPLAY_CANDIDATES_LOAD_ERROR)).toBeNull()
    // The focus moves in an effect, which may run just after the list is on the page.
    await waitFor(() => expect(screen.getByText("Choisissez un élément à rejouer pas à pas :")).toHaveFocus())
    fireEvent.click(row)
    expect(onPick).toHaveBeenCalledWith(expect.objectContaining({ entityId: "s1" }))
  })

  it("story picker: a refused answer says the list could not be loaded, without crashing", async () => {
    fetchMock.mockResolvedValueOnce(refused)
    render(<StoryPicker eventId="evt-1" onPick={() => {}} />)
    const status = await screen.findByText(STORY_CANDIDATES_LOAD_ERROR)
    expect(status).toHaveAttribute("role", "status")
    expect(screen.queryByText(STORY_EMPTY)).toBeNull()
  })

  it("story picker: a network error is not « Aucun enchaînement »", async () => {
    fetchMock.mockRejectedValueOnce(new TypeError("Failed to fetch"))
    render(<StoryPicker eventId="evt-1" onPick={() => {}} />)
    expect(await screen.findByText(STORY_CANDIDATES_LOAD_ERROR)).toBeInTheDocument()
    expect(screen.queryByText(STORY_EMPTY)).toBeNull()
  })

  it("story picker: an empty list is still the empty state", async () => {
    fetchMock.mockResolvedValueOnce({ ok: true, status: 200, json: async () => ({ candidates: [] }) })
    render(<StoryPicker eventId="evt-1" onPick={() => {}} />)
    expect(await screen.findByText(STORY_EMPTY)).toBeInTheDocument()
  })
})
