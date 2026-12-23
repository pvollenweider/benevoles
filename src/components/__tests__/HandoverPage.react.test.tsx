/**
 * @vitest-environment jsdom
 */
import { describe, it, expect, vi, afterEach } from "vitest"
import "@testing-library/jest-dom/vitest"
import { render, screen, cleanup, fireEvent, waitFor } from "@testing-library/react"

// The page of a handover link (#1923, lot 5d-3b): each state with its own heading and focus on it,
// the outcome in one region (replaced, focus on its heading), the error summary with links to the
// fields, a refusal by the rules said in an alert, any change to the answers dropping a shown
// outcome, the inline refusal, and never a personal link.

vi.mock("next/navigation", () => ({ useParams: () => ({ token: "abcdefghijklmnopqrstuvwx" }) }))
vi.mock("@/components/PublicFooter", () => ({ default: () => <footer>pied</footer> }))

import HandoverPage from "@/app/passation/[token]/page"

const res = (body: unknown, status = 200) => Promise.resolve(new Response(JSON.stringify(body), { status }))
const DAYS = { transfer: ["2099-03-03", "2099-03-10"], kept: [], dropped: [] }
const offer = (over: Record<string, unknown> = {}) => ({
  kind: "offer",
  holderName: "Thomas Weber",
  eventTitle: "Bar du vendredi",
  organizationName: "Les Amis du Parc",
  roleName: "Bar",
  startTime: "18:00",
  endTime: "22:00",
  days: DAYS,
  expiresDay: "2099-02-24",
  needs: { name: false, phone: false, birthDate: null, questions: [], convention: false },
  convention: null,
  approval: false,
  ...over,
})
const preview = (over: Record<string, unknown> = {}) => ({ kind: "preview", days: DAYS, termsHash: "h1", needsApproval: false, ...over })

/** Answers the GET with `first`, then each POST in turn. */
function server(first: unknown, posts: { body: unknown; status?: number }[]) {
  const sent: unknown[] = []
  const fetch = vi.fn((_url: string, init?: RequestInit) => {
    if (!init || init.method !== "POST") return res(first)
    sent.push(JSON.parse(String(init.body)))
    const next = posts.shift()
    return next ? res(next.body, next.status ?? 200) : res({ kind: "gone" }, 404)
  })
  vi.stubGlobal("fetch", fetch)
  return sent
}

afterEach(() => { cleanup(); vi.unstubAllGlobals() })

describe("HandoverPage", () => {
  it("shows the offer with its dates counted before the list, focus on the heading", async () => {
    server(offer(), [])
    render(<HandoverPage />)
    const h1 = await screen.findByRole("heading", { level: 1, name: "Thomas Weber te propose de reprendre son créneau" })
    await waitFor(() => expect(h1).toHaveFocus())
    expect(screen.getByRole("heading", { level: 2, name: "Les 2 dates qui passeraient à toi" })).toBeInTheDocument()
    expect(screen.getAllByRole("listitem")).toHaveLength(2)
    expect(screen.getByText("Tu peux répondre jusqu'au mardi 24 février 2099.")).toBeInTheDocument()
    expect(document.title).toMatch(/^Proposition de Thomas Weber/)
  })

  it("previews, focuses the outcome, accepts, and says the link comes by email", async () => {
    const sent = server(offer(), [{ body: preview() }, { body: { kind: "applied", days: DAYS } }])
    render(<HandoverPage />)
    fireEvent.click(await screen.findByRole("button", { name: "Voir ce qui se passera" }))
    const region = await screen.findByRole("heading", { level: 3, name: "Ce qui se passera" })
    await waitFor(() => expect(region.parentElement).toHaveFocus())
    expect(screen.getByText(/Les 2 dates passent à toi, et l'inscription de Thomas/)).toBeInTheDocument()
    fireEvent.click(screen.getByRole("button", { name: "Accepter" }))
    const done = await screen.findByRole("heading", { level: 1, name: "C'est fait\u00a0: le créneau est à toi" })
    await waitFor(() => expect(done).toHaveFocus())
    expect(screen.getByText(/est dans l'email envoyé à ton adresse/)).toBeInTheDocument()
    expect(screen.queryByRole("link", { name: /inscriptions/i })).toBeNull()
    expect(sent).toEqual([{ action: "preview", profile: {} }, { action: "accept", termsHash: "h1", profile: {} }])
  })

  it("goes to « en attente » when an organiser must decide", async () => {
    server(offer({ approval: true }), [{ body: preview({ needsApproval: true }) }, { body: { kind: "approval", days: DAYS } }])
    render(<HandoverPage />)
    expect(await screen.findByText("L'organisation valide chaque passation avant qu'elle se fasse.")).toBeInTheDocument()
    fireEvent.click(await screen.findByRole("button", { name: "Voir ce qui se passera" }))
    expect(await screen.findByText(/L'organisation devra valider la passation/)).toBeInTheDocument()
    fireEvent.click(screen.getByRole("button", { name: "Accepter" }))
    expect(await screen.findByRole("heading", { level: 1, name: "Passation en attente de validation" })).toBeInTheDocument()
  })

  it("lists what to correct, links each line to its field, and keeps what was typed", async () => {
    const needs = { name: true, phone: true, birthDate: [{ roleName: "Bar", minAge: 18 }], questions: [], convention: false }
    const sent = server(offer({ needs }), [{ body: { kind: "needs_profile", needs, errors: [{ field: "phone", message: "Indique ton numéro de téléphone\u00a0: l'organisation le demande pour cette activité." }] } }])
    render(<HandoverPage />)
    fireEvent.change(await screen.findByLabelText("Prénom"), { target: { value: "Léa" } })
    fireEvent.change(screen.getByLabelText("Nom"), { target: { value: "Morand" } })
    expect(screen.getByLabelText("Date de naissance")).toHaveAccessibleDescription("Âge minimum\u00a0: 18 ans pour Bar.")
    fireEvent.click(screen.getByRole("button", { name: "Voir ce qui se passera" }))
    const summary = await screen.findByRole("heading", { level: 3, name: "À corriger" })
    await waitFor(() => expect(summary.parentElement).toHaveFocus())
    const phone = screen.getByLabelText("Téléphone")
    expect(phone).toHaveAttribute("aria-invalid", "true")
    expect(phone).toHaveAccessibleDescription(/Erreur\s: Indique ton numéro de téléphone/)
    fireEvent.click(screen.getByRole("link", { name: /Indique ton numéro de téléphone/ }))
    expect(phone).toHaveFocus()
    expect(screen.getByLabelText("Prénom")).toHaveValue("Léa")
    expect(sent[0]).toEqual({ action: "preview", profile: { firstName: "Léa", lastName: "Morand", phone: "", birthDate: "" } })
  })

  it("says a refusal by the rules in an alert, with no « Accepter »", async () => {
    server(offer(), [{ body: { kind: "refused", reason: "overlap", days: DAYS } }])
    render(<HandoverPage />)
    fireEvent.click(await screen.findByRole("button", { name: "Voir ce qui se passera" }))
    expect(await screen.findByRole("alert")).toHaveTextContent("Une des dates chevauche un créneau où tu es déjà inscrit.")
    expect(screen.queryByRole("button", { name: "Accepter" })).toBeNull()
  })

  it("drops a shown outcome as soon as an answer changes", async () => {
    const needs = { name: false, phone: true, birthDate: null, questions: [], convention: false }
    server(offer({ needs }), [{ body: preview() }])
    render(<HandoverPage />)
    fireEvent.change(await screen.findByLabelText("Téléphone"), { target: { value: "079 555 12 34" } })
    fireEvent.click(screen.getByRole("button", { name: "Voir ce qui se passera" }))
    expect(await screen.findByRole("button", { name: "Accepter" })).toBeInTheDocument()
    fireEvent.change(screen.getByLabelText("Téléphone"), { target: { value: "079 555 12 35" } })
    expect(screen.queryByRole("button", { name: "Accepter" })).toBeNull()
  })

  it("marks the dates that changed before accepting, and the list follows them", async () => {
    const moved = { transfer: ["2099-03-10", "2099-03-17"], kept: [], dropped: [] }
    server(offer(), [{ body: preview() }, { body: { kind: "new_terms", days: moved, termsHash: "h2" } }])
    render(<HandoverPage />)
    fireEvent.click(await screen.findByRole("button", { name: "Voir ce qui se passera" }))
    fireEvent.click(await screen.findByRole("button", { name: "Accepter" }))
    expect(await screen.findByText(/^Les dates ont changé\s: relis-les avant d'accepter\.$/)).toBeInTheDocument()
    expect(screen.getByText(/nouvelle date/)).toBeInTheDocument()
    expect(screen.getByText(/ne passe plus/)).toBeInTheDocument()
    await waitFor(() => expect(screen.getByRole("heading", { level: 3, name: "Ce qui se passera" }).parentElement).toHaveFocus())
  })

  it("keeps the form after a failed request, in an alert", async () => {
    server(offer(), [{ body: { error: "x" }, status: 500 }])
    render(<HandoverPage />)
    fireEvent.click(await screen.findByRole("button", { name: "Voir ce qui se passera" }))
    expect(await screen.findByRole("alert")).toHaveTextContent(/La demande n'a pas abouti/)
    expect(screen.getByRole("heading", { level: 1, name: /te propose de reprendre/ })).toBeInTheDocument()
  })

  it("asks inline before refusing, Annuler returns to the button, then refuses", async () => {
    const sent = server(offer(), [{ body: { kind: "refused_by_you" } }])
    render(<HandoverPage />)
    fireEvent.click(await screen.findByRole("button", { name: "Refuser la proposition" }))
    const question = screen.getByText(/^Refuser la proposition\s\? Thomas recevra un email pour le savoir\.$/)
    await waitFor(() => expect(question).toHaveFocus())
    fireEvent.click(screen.getByRole("button", { name: "Annuler" }))
    await waitFor(() => expect(screen.getByRole("button", { name: "Refuser la proposition" })).toHaveFocus())
    fireEvent.click(screen.getByRole("button", { name: "Refuser la proposition" }))
    fireEvent.click(screen.getByRole("button", { name: "Oui, refuser" }))
    const h1 = await screen.findByRole("heading", { level: 1, name: "Proposition refusée" })
    await waitFor(() => expect(h1).toHaveFocus())
    expect(sent).toEqual([{ action: "refuse" }])
  })

  it("says a link no longer valid in its own words, and too many attempts with a retry", async () => {
    server({ kind: "gone" }, [])
    render(<HandoverPage />)
    expect(await screen.findByRole("heading", { level: 1, name: "Cette proposition n'est plus valable" })).toBeInTheDocument()
    cleanup()
    vi.stubGlobal("fetch", vi.fn(() => res({ error: "x" }, 429)))
    render(<HandoverPage />)
    expect(await screen.findByRole("heading", { level: 1, name: "Trop de tentatives" })).toBeInTheDocument()
    fireEvent.click(screen.getByRole("button", { name: "Réessayer" }))
    expect(await screen.findByText("Toujours impossible de charger la proposition. Réessaie dans quelques minutes.")).toBeInTheDocument()
  })

  it("keeps the outcome and the focus on « Accepter » when accepting fails", async () => {
    server(offer(), [{ body: preview() }, { body: { error: "x" }, status: 500 }])
    render(<HandoverPage />)
    fireEvent.click(await screen.findByRole("button", { name: "Voir ce qui se passera" }))
    const accept = await screen.findByRole("button", { name: "Accepter" })
    accept.focus()
    fireEvent.click(accept)
    expect(await screen.findByText(/La demande n'a pas abouti/)).toBeInTheDocument()
    expect(screen.getByRole("button", { name: "Accepter" })).toHaveFocus()
    expect(screen.getByRole("group", { name: "Ce qui se passera" })).toBeInTheDocument()
  })

  it("says a failed refusal inside the refusal, and an empty list of errors in words", async () => {
    server(offer(), [{ body: { error: "x" }, status: 500 }, { body: { kind: "needs_profile", needs: offer().needs, errors: [] } }])
    render(<HandoverPage />)
    fireEvent.click(await screen.findByRole("button", { name: "Refuser la proposition" }))
    fireEvent.click(screen.getByRole("button", { name: "Oui, refuser" }))
    const group = screen.getByRole("group", { name: /^Refuser la proposition/ })
    await waitFor(() => expect(group).toHaveTextContent(/La demande n'a pas abouti/))
    fireEvent.click(screen.getByRole("button", { name: "Voir ce qui se passera" }))
    await waitFor(() => expect(screen.getAllByRole("alert")[0]).toHaveTextContent(/La demande n'a pas abouti/))
  })
})
