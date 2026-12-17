/**
 * @vitest-environment jsdom
 */
import { describe, it, expect, vi, afterEach, beforeEach } from "vitest"
import "@testing-library/jest-dom/vitest"
import { render, screen, fireEvent, cleanup, waitFor } from "@testing-library/react"

import AddNeedPanel from "../admin/AddNeedPanel"
import DayOfBoard from "../admin/DayOfBoard"
import type { DayOfBoard as Board } from "@/lib/day-of"

// « Ajouter un besoin » on Jour J (#1304): creation and notification are two separate actions.

vi.mock("@/components/admin/OpenShiftsFinder", () => ({
  default: (props: {
    shifts: { id: string }[]
    registeredTodayDefault?: boolean
    pushDefaultOn?: boolean
    lockedShift?: boolean
    onSent?: (s: { sent: number; pushRequested?: boolean; pushDevices?: number }) => void
  }) => (
    <div data-testid="finder">
      <span>finder:{props.shifts.map((s) => s.id).join(",")}</span>
      <span>today:{String(props.registeredTodayDefault)}</span>
      <span>push:{String(props.pushDefaultOn)}</span>
      <span>locked:{String(props.lockedShift)}</span>
      <button type="button" onClick={() => props.onSent?.({ sent: 2, pushRequested: true, pushDevices: 3 })}>Simuler l&apos;envoi</button>
    </div>
  ),
}))

const shift = {
  id: "s-new", roleName: "Buvette", label: "Buvette", date: "2026-07-04", startTime: "14:00", endTime: "16:00",
  capacity: 2, status: "open", placesLeft: 2, reservedTags: [], minAge: null, assignedOnly: false, overlapAllowed: false,
}

const json = (body: unknown, status = 200) => ({ ok: status < 400, status, json: async () => body })
const emptyBoard: Board = { inProgress: [], upcoming: [], earlier: [], laterCount: 0 }

const renderPanel = (over: { registrationsOpen?: boolean; assignedOnly?: boolean } = {}) => {
  const onCreated = vi.fn(() => "Nouveau créneau : Buvette, de 14h à 16h. Il manque 2 personnes. Il est affiché sur le tableau.")
  const announce = vi.fn()
  const utils = render(
    <AddNeedPanel
      eventId="evt-1"
      today="2026-07-04"
      timeZone="Europe/Zurich"
      event={{ publicStatus: "published", registrationsOpen: over.registrationsOpen ?? true }}
      roles={["Buvette"]}
      board={emptyBoard}
      reloadBoard={vi.fn()}
      onCreated={onCreated}
      announce={announce}
    />,
  )
  return { ...utils, onCreated, announce }
}

function submitOnBoard({ sector, startTime, endTime }: { sector?: string; startTime?: string; endTime?: string } = {}) {
  render(
    <DayOfBoard
      eventId="evt-1"
      board={emptyBoard}
      today={shift.date}
      refreshedAt="14h00"
      timeZone="Europe/Zurich"
      sector={sector}
      registrationWindow={{ publicStatus: "published", registrationsOpen: true }}
      roles={["Buvette"]}
    />,
  )
  fireEvent.click(screen.getByRole("button", { name: "Ajouter un besoin" }))
  fireEvent.change(screen.getByLabelText(/^Poste/), { target: { value: "Buvette" } })
  if (startTime) fireEvent.change(screen.getByLabelText(/^Début/), { target: { value: startTime } })
  if (endTime) fireEvent.change(screen.getByLabelText(/^Fin/), { target: { value: endTime } })
  // Focused like a real click or Enter, so that removing the button drops the focus.
  const submit = screen.getByRole("button", { name: "Ajouter le créneau" })
  submit.focus()
  fireEvent.click(submit)
}

describe("AddNeedPanel", () => {
  const fetchMock = vi.fn()
  beforeEach(() => {
    fetchMock.mockReset()
    vi.stubGlobal("fetch", fetchMock)
  })
  afterEach(() => {
    cleanup()
    vi.unstubAllGlobals()
    vi.useRealTimers()
  })

  it("creates the shift, then loads the existing list: one creation, a visible notice, and no second shift on a retried load", async () => {
    let loads = 0
    fetchMock.mockImplementation(async (url: string) => {
      if (url === "/api/admin/shifts") {
        return json({ ...shift, assignedOnly: false, sectorId: null }, 201)
      }
      if (url.includes("/open-shifts?shift=s-new")) {
        loads += 1
        if (loads === 1) return json({ error: "Indisponible" }, 500)
        return json({ shift, shifts: [shift], eventShifts: [], members: [], registrations: [], invites: [], declines: [], tags: [] })
      }
      throw new Error(`unexpected ${url}`)
    })
    const { onCreated, announce } = renderPanel()

    fireEvent.click(screen.getByRole("button", { name: "Ajouter un besoin" }))
    fireEvent.change(screen.getByLabelText(/^Poste/), { target: { value: "Buvette" } })
    fireEvent.click(screen.getByRole("button", { name: "Ajouter le créneau" }))

    expect(await screen.findByRole("heading", { level: 3, name: "Étape 2 sur 2 : prévenir" })).toBeInTheDocument()
    expect(screen.getByText(/Il est affiché sur le tableau/)).toBeInTheDocument()
    expect(onCreated).toHaveBeenCalledTimes(1)
    // Each step is said through the board's live region: the panel has none of its own, so the
    // page keeps a single role="status" (the day-of E2E specs rely on it).
    expect(announce).toHaveBeenCalledWith(expect.stringContaining("Étape 2 sur 2"))
    expect(screen.queryAllByRole("status")).toHaveLength(0)
    const created = fetchMock.mock.calls.filter(([url]) => url === "/api/admin/shifts")
    expect(created).toHaveLength(1)
    expect(JSON.parse(created[0][1].body)).toMatchObject({ waitlistEnabled: false, roleName: "Buvette", capacity: 2, label: "Buvette" })

    // The list failed to load: retrying reads it again, never creates a second shift.
    expect(await screen.findByRole("alert")).toHaveTextContent("Indisponible")
    fireEvent.click(screen.getByRole("button", { name: "Réessayer" }))
    expect(await screen.findByTestId("finder")).toHaveTextContent("finder:s-new")
    expect(screen.getByTestId("finder")).toHaveTextContent("today:true")
    expect(screen.getByTestId("finder")).toHaveTextContent("push:true")
    expect(screen.getByTestId("finder")).toHaveTextContent("locked:true")
    expect(fetchMock.mock.calls.filter(([url]) => url === "/api/admin/shifts")).toHaveLength(1)

    fireEvent.click(screen.getByRole("button", { name: "Simuler l'envoi" }))
    expect(screen.getByText(/2 personnes prévenues par email/)).toBeInTheDocument()
    expect(screen.getByText(/Notification aussi sur 3 appareils/)).toBeInTheDocument()
    expect(fetchMock.mock.calls.filter(([url]) => url === "/api/admin/shifts")).toHaveLength(1)
  })

  it("creates the shift but says why nobody can be notified when registrations are closed", async () => {
    fetchMock.mockImplementation(async (url: string) => {
      if (url === "/api/admin/shifts") return json({ ...shift, assignedOnly: false, sectorId: null }, 201)
      throw new Error(`unexpected ${url}`)
    })
    renderPanel({ registrationsOpen: false })

    fireEvent.click(screen.getByRole("button", { name: "Ajouter un besoin" }))
    fireEvent.change(screen.getByLabelText(/^Poste/), { target: { value: "Buvette" } })
    fireEvent.click(screen.getByRole("button", { name: "Ajouter le créneau" }))

    expect(await screen.findByText(/la case « Inscriptions ouvertes » de l'événement est décochée/)).toBeInTheDocument()
    expect(screen.getByRole("link", { name: "Ouvrir les inscriptions" })).toHaveAttribute("href", "/admin/events/evt-1/edit")
    expect(screen.getByRole("link", { name: "Ajouter une personne à la main depuis les inscriptions" })).toHaveAttribute("href", "/admin/events/evt-1/registrations?shift=s-new")
    expect(fetchMock.mock.calls.some(([url]) => String(url).includes("/open-shifts"))).toBe(false)
  })

  it("never offers an assigned-only role by email, and leads to manual placement", async () => {
    fetchMock.mockImplementation(async (url: string) => {
      if (url === "/api/admin/shifts") return json({ ...shift, assignedOnly: true, sectorId: null }, 201)
      throw new Error(`unexpected ${url}`)
    })
    renderPanel()

    fireEvent.click(screen.getByRole("button", { name: "Ajouter un besoin" }))
    fireEvent.change(screen.getByLabelText(/^Poste/), { target: { value: "Buvette" } })
    fireEvent.click(screen.getByRole("button", { name: "Ajouter le créneau" }))

    expect(await screen.findByText(/attribué par l'organisation uniquement/)).toBeInTheDocument()
    expect(screen.getByRole("link", { name: "Ajouter une personne à la main depuis les inscriptions" })).toHaveAttribute("href", "/admin/events/evt-1/registrations?shift=s-new")
    expect(fetchMock.mock.calls.some(([url]) => String(url).includes("/open-shifts"))).toBe(false)
  })

  it("refuses an incomplete need before calling the API", async () => {
    renderPanel()
    fireEvent.click(screen.getByRole("button", { name: "Ajouter un besoin" }))
    fireEvent.click(screen.getByRole("button", { name: "Ajouter le créneau" }))
    expect(await screen.findByText("Indiquez le poste du besoin.")).toBeInTheDocument()
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it("waits for a fresh board before offering another creation after a network failure", async () => {
    const read = Promise.withResolvers<ReturnType<typeof json>>()
    fetchMock.mockRejectedValueOnce(new TypeError("Network connection lost")).mockReturnValueOnce(read.promise)
    submitOnBoard()

    const alert = await screen.findByRole("alert")
    expect(alert).toHaveTextContent("Le créneau a peut-être été créé. Nous vérifions le tableau.")
    expect(alert).not.toHaveTextContent("rien n'a été créé")
    expect(fetchMock).toHaveBeenNthCalledWith(2, "/api/admin/events/evt-1/day-of", expect.anything())
    expect(screen.queryByRole("button", { name: /Ajouter le créneau|Réessayer/ })).not.toBeInTheDocument()
    const verifying = screen.getByRole("button", { name: "Vérification…" })
    expect(verifying).toHaveAttribute("aria-disabled", "true")
    fireEvent.click(verifying)
    expect(fetchMock).toHaveBeenCalledTimes(2)

    read.resolve(json({ board: emptyBoard, today: shift.date, refreshedAt: "14h01" }))
    expect(await screen.findByText("Aucun nouveau créneau correspondant ne figure sur le tableau. Vous pouvez réessayer.")).toBeInTheDocument()
    expect(screen.getByRole("button", { name: "Ajouter le créneau" })).not.toHaveAttribute("aria-disabled")
    expect(fetchMock).toHaveBeenCalledTimes(2)
  })

  it("checks the board when the create response is a 200 with an empty body", async () => {
    fetchMock
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: async () => {
          throw new SyntaxError("Unexpected end of JSON input");
        },
      })
      .mockResolvedValueOnce(
        json({ board: emptyBoard, today: shift.date, refreshedAt: "14h01" }),
      );
    submitOnBoard();

    expect(
      await screen.findByText(
        "Aucun nouveau créneau correspondant ne figure sur le tableau. Vous pouvez réessayer.",
      ),
    ).toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(fetchMock).toHaveBeenNthCalledWith(
      2,
      "/api/admin/events/evt-1/day-of",
      expect.anything(),
    );
    expect(
      screen.getByRole("button", { name: "Ajouter le créneau" }),
    ).not.toHaveAttribute("aria-disabled");
  });

  it.each([
    ["an empty object", {}],
    ["a null body", null],
  ])(
    "checks the board when the create response is a 200 with %s",
    async (_name, body) => {
      fetchMock
        .mockResolvedValueOnce(json(body))
        .mockResolvedValueOnce(
          json({
            board: emptyBoard,
            today: shift.date,
            refreshedAt: "14h01",
          }),
        );
      submitOnBoard();

      expect(
        await screen.findByText(
          "Aucun nouveau créneau correspondant ne figure sur le tableau. Vous pouvez réessayer.",
        ),
      ).toBeInTheDocument();
      expect(fetchMock).toHaveBeenCalledTimes(2);
      expect(fetchMock).toHaveBeenNthCalledWith(
        2,
        "/api/admin/events/evt-1/day-of",
        expect.anything(),
      );
    },
  );

  it("confirms the shift on the board after a 200 with an empty body, with a single POST", async () => {
    vi.useFakeTimers({ toFake: ["Date"] })
    vi.setSystemTime(new Date("2026-07-04T12:00:00Z"))
    const freshBoard: Board = {
      ...emptyBoard,
      inProgress: [{
        key: "2026-07-04T14:00",
        date: shift.date,
        startTime: shift.startTime,
        shifts: [{ ...shift, people: [], contactName: null, contactPhone: null }],
      }],
    }
    fetchMock
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: async () => { throw new SyntaxError("Unexpected end of JSON input") },
      })
      .mockResolvedValueOnce(json({ board: freshBoard, today: shift.date, refreshedAt: "14h01" }))
    submitOnBoard()

    expect(await screen.findByText("Le créneau est affiché sur le tableau.")).toBeInTheDocument()
    expect(screen.getByRole("heading", { name: "Buvette", level: 4 })).toBeInTheDocument()
    expect(screen.queryByRole("button", { name: "Ajouter le créneau" })).not.toBeInTheDocument()
    expect(fetchMock.mock.calls.map(([url]) => url)).toEqual([
      "/api/admin/shifts", "/api/admin/events/evt-1/day-of",
    ])
  })

  it("confirms a matching new shift after a failed read is retried without another POST", async () => {
    vi.useFakeTimers({ toFake: ["Date"] })
    vi.setSystemTime(new Date("2026-07-04T12:00:00Z"))
    const freshBoard: Board = {
      ...emptyBoard,
      inProgress: [{
        key: "2026-07-04T14:00",
        date: shift.date,
        startTime: shift.startTime,
        shifts: [{ ...shift, people: [], contactName: null, contactPhone: null }],
      }],
    }
    fetchMock
      .mockRejectedValueOnce(new TypeError("Network connection lost"))
      .mockResolvedValueOnce(json({}, 503))
      .mockResolvedValueOnce(json({ board: freshBoard, today: shift.date, refreshedAt: "14h01" }))
    submitOnBoard()

    expect(await screen.findByRole("alert")).toHaveTextContent("Le créneau a peut-être été créé. Le tableau n’a pas pu être vérifié.")
    expect(screen.queryByRole("button", { name: "Ajouter le créneau" })).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole("button", { name: "Vérifier le tableau" }))

    expect(await screen.findByText("Le créneau est affiché sur le tableau.")).toBeInTheDocument()
    expect(screen.getByRole("heading", { name: "Buvette", level: 4 })).toBeInTheDocument()
    expect(screen.queryByRole("button", { name: "Ajouter le créneau" })).not.toBeInTheDocument()
    expect(fetchMock.mock.calls.map(([url]) => url)).toEqual([
      "/api/admin/shifts", "/api/admin/events/evt-1/day-of", "/api/admin/events/evt-1/day-of",
    ])
  })

  it.each([
    { reason: "outside the three-hour window", startTime: "15:00", endTime: "17:00", sector: "", laterCount: 1, query: "" },
    { reason: "hidden by the sector filter", startTime: "10:00", endTime: "12:00", sector: "sec-park", laterCount: 0, query: "?secteur=sec-park" },
  ])("links to the shifts page instead of offering another POST when the need is $reason", async ({ startTime, endTime, sector, laterCount, query }) => {
    vi.useFakeTimers({ toFake: ["Date"] })
    vi.setSystemTime(new Date("2026-07-04T07:00:00Z")) // 09:00 in Zurich
    fetchMock
      .mockRejectedValueOnce(new TypeError("Network connection lost"))
      .mockResolvedValueOnce(json({ board: { ...emptyBoard, laterCount }, today: shift.date, refreshedAt: "9h00" }))
    submitOnBoard({ sector, startTime, endTime })

    const link = await screen.findByRole("link", { name: "Créneaux" })
    expect(link).toHaveAttribute("href", "/admin/events/evt-1/shifts")
    expect(screen.getByRole("alert")).toHaveTextContent("Le créneau a peut-être été créé.")
    expect(screen.queryByRole("button", { name: /Ajouter le créneau|Réessayer/ })).not.toBeInTheDocument()
    expect(fetchMock.mock.calls.map(([url]) => url)).toEqual([
      "/api/admin/shifts", `/api/admin/events/evt-1/day-of${query}`,
    ])
  })

  it("moves the focus to the « Créneaux » link even when a frame runs before React commits", async () => {
    // A slow device: a frame callback runs at once, while the focused submit button is still there.
    // The fix no longer relies on a frame; this guards against moving the focus in one again.
    vi.stubGlobal("requestAnimationFrame", (cb: FrameRequestCallback) => { cb(0); return 0 })
    vi.useFakeTimers({ toFake: ["Date"] })
    vi.setSystemTime(new Date("2026-07-04T07:00:00Z")) // 09:00 in Zurich
    fetchMock
      .mockRejectedValueOnce(new TypeError("Network connection lost"))
      .mockResolvedValueOnce(json({ board: { ...emptyBoard, laterCount: 1 }, today: shift.date, refreshedAt: "9h00" }))
    submitOnBoard({ startTime: "15:00", endTime: "17:00" })

    const link = await screen.findByRole("link", { name: "Créneaux" })
    await waitFor(() => expect(link).toHaveFocus())
  })

  it("leaves the focus where the person moved it while the board was read", async () => {
    vi.useFakeTimers({ toFake: ["Date"] })
    vi.setSystemTime(new Date("2026-07-04T07:00:00Z"))
    const read = Promise.withResolvers<ReturnType<typeof json>>()
    fetchMock.mockRejectedValueOnce(new TypeError("Network connection lost")).mockReturnValueOnce(read.promise)
    submitOnBoard({ startTime: "15:00", endTime: "17:00" })

    const cancel = await screen.findByRole("button", { name: "Annuler" })
    // Opening the form asks for the focus on its first field in a frame callback. That frame must
    // have passed before the person moves the focus, or it takes the focus back from « Annuler »
    // (the test then failed about one run in two under load).
    await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()))
    cancel.focus()
    read.resolve(json({ board: { ...emptyBoard, laterCount: 1 }, today: shift.date, refreshedAt: "9h00" }))
    const link = await screen.findByRole("link", { name: "Créneaux" })
    expect(cancel).toHaveFocus()
    expect(link).not.toHaveFocus()
  })

  describe("the day of the need (#1599)", () => {
    const panel = (eventDays?: { start: string; end: string }) => {
      const onCreated = vi.fn(() => "Nouveau créneau : Buvette.")
      render(
        <AddNeedPanel
          eventId="evt-1"
          today="2026-12-12"
          timeZone="Europe/Zurich"
          event={{ publicStatus: "published", registrationsOpen: true }}
          eventDays={eventDays}
          roles={["Buvette"]}
          board={emptyBoard}
          reloadBoard={vi.fn()}
          onCreated={onCreated}
          announce={vi.fn()}
        />,
      )
      fireEvent.click(screen.getByRole("button", { name: "Ajouter un besoin" }))
      fireEvent.change(screen.getByLabelText(/^Poste/), { target: { value: "Buvette" } })
      return { onCreated }
    }
    const typeHours = (start: string, end: string) => {
      fireEvent.change(screen.getByLabelText(/^Début/), { target: { value: start } })
      fireEvent.change(screen.getByLabelText(/^Fin/), { target: { value: end } })
    }

    it("offers today and tomorrow, set to today, and refuses tonight's hours left on today", async () => {
      vi.useFakeTimers({ toFake: ["Date"] })
      vi.setSystemTime(new Date("2026-12-12T22:50:00Z")) // 23:50 in Zurich
      fetchMock.mockImplementation(async (url: string) => {
        if (url === "/api/admin/shifts") return json({ ...shift, date: "2026-12-13", startTime: "00:30", endTime: "02:00", sectorId: null }, 201)
        return json({ shift, shifts: [shift], eventShifts: [], members: [], registrations: [], invites: [], declines: [], tags: [] })
      })
      panel({ start: "2026-12-11", end: "2026-12-13" })
      const group = screen.getByRole("group", { name: "Jour" })
      const today = screen.getByRole("radio", { name: "Aujourd'hui, samedi 12 décembre" })
      const tomorrow = screen.getByRole("radio", { name: "Demain, dimanche 13 décembre" })
      expect(today).toBeChecked()
      expect(tomorrow).not.toBeChecked()

      typeHours("00:30", "02:00")
      fireEvent.click(screen.getByRole("button", { name: "Ajouter le créneau" }))
      const start = screen.getByLabelText(/^Début/)
      await waitFor(() => expect(start).toHaveFocus())
      expect(fetchMock).not.toHaveBeenCalled()
      expect(start).toHaveAttribute("aria-invalid", "true")
      expect(start).toHaveAccessibleDescription("Ce créneau est déjà terminé. Vérifiez la date et les heures.")
      expect(screen.getByLabelText(/^Fin/)).toHaveAccessibleDescription("Ce créneau est déjà terminé. Vérifiez la date et les heures.")
      expect(group).toHaveAccessibleDescription("Ce créneau est déjà terminé. Vérifiez la date et les heures.")

      // Choosing tomorrow clears the refusal, without moving the focus.
      fireEvent.click(tomorrow)
      expect(tomorrow).toBeChecked()
      expect(screen.queryByText("Ce créneau est déjà terminé. Vérifiez la date et les heures.")).toBeNull()
      expect(start).not.toHaveAttribute("aria-invalid")

      fireEvent.click(screen.getByRole("button", { name: "Ajouter le créneau" }))
      expect(await screen.findByRole("heading", { level: 3, name: "Étape 2 sur 2 : prévenir" })).toBeInTheDocument()
      const posts = fetchMock.mock.calls.filter(([url]) => url === "/api/admin/shifts")
      expect(posts).toHaveLength(1)
      expect(JSON.parse(posts[0][1].body)).toMatchObject({ date: "2026-12-13", startTime: "00:30", endTime: "02:00" })
      expect(screen.getByText(/demain dimanche 13 décembre, de/)).toBeInTheDocument()
    })

    it("keeps a need that started and still runs (« il manque quelqu'un depuis 10 minutes »)", async () => {
      vi.useFakeTimers({ toFake: ["Date"] })
      vi.setSystemTime(new Date("2026-12-12T13:10:00Z")) // 14:10 in Zurich
      fetchMock.mockImplementation(async (url: string) => {
        if (url === "/api/admin/shifts") return json({ ...shift, date: "2026-12-12", sectorId: null }, 201)
        return json({ shift, shifts: [shift], eventShifts: [], members: [], registrations: [], invites: [], declines: [], tags: [] })
      })
      panel({ start: "2026-12-11", end: "2026-12-13" })
      typeHours("14:00", "16:00")
      fireEvent.click(screen.getByRole("button", { name: "Ajouter le créneau" }))
      expect(await screen.findByRole("heading", { level: 3, name: "Étape 2 sur 2 : prévenir" })).toBeInTheDocument()
      expect(JSON.parse(fetchMock.mock.calls[0][1].body)).toMatchObject({ date: "2026-12-12" })
    })

    it("does not offer tomorrow on the event's last day, and shows the day", () => {
      vi.useFakeTimers({ toFake: ["Date"] })
      vi.setSystemTime(new Date("2026-12-13T09:00:00Z"))
      panel({ start: "2026-12-11", end: "2026-12-13" })
      expect(screen.queryByRole("group", { name: "Jour" })).toBeNull()
      expect(screen.queryAllByRole("radio")).toHaveLength(0)
      expect(screen.getByText("Jour : Aujourd'hui, dimanche 13 décembre")).toBeInTheDocument()
    })
  })

  it("keeps the message of an HTTP refusal", async () => {
    fetchMock.mockResolvedValueOnce(json({ error: "Vérifiez les horaires du créneau." }, 422))
    renderPanel()

    fireEvent.click(screen.getByRole("button", { name: "Ajouter un besoin" }))
    fireEvent.change(screen.getByLabelText(/^Poste/), { target: { value: "Buvette" } })
    fireEvent.click(screen.getByRole("button", { name: "Ajouter le créneau" }))

    expect(await screen.findByRole("alert")).toHaveTextContent("Vérifiez les horaires du créneau.")
    expect(screen.getByRole("button", { name: "Ajouter le créneau" })).not.toHaveAttribute("aria-disabled")
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })
})
