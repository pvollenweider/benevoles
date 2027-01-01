/**
 * @vitest-environment jsdom
 */
// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import "@testing-library/jest-dom/vitest"
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react"
import type { ReactElement } from "react"
import LanguageSwitch, { LanguageOffer, LanguagesProvider } from "@/components/LanguageSwitch"
import AccountLanguageForm from "@/components/admin/AccountLanguageForm"
import LanguageCatchUp from "@/components/admin/LanguageCatchUp"
import OrgLanguagesForm from "@/components/admin/OrgLanguagesForm"
import { currentLocale, pageLanguageIs } from "../current"
import type { AppLocale } from "../locales"
import { textsIn } from "../testing"

const { refresh, router } = vi.hoisted(() => { const refresh = vi.fn(); return { refresh, router: { refresh } } })
vi.mock("next/navigation", () => ({ useRouter: () => router }))

const changed = { fr: "La page est maintenant en français.", en: "The page is now in English." }
const page = (current: "fr" | "en", offered = ["fr", "en"], ui: ReactElement = <LanguageSwitch changed={changed[current]} />) => <LanguagesProvider value={{ current, offered }}>{ui}</LanguagesProvider>
const chosen = () => /(?:^|; )locale=([^;]*)/.exec(document.cookie)?.[1]
const answer = (status: number, body: object = {}) => vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify(body), { status })))

beforeEach(() => vi.clearAllMocks())
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  document.cookie = "locale=; path=/; max-age=0"
  pageLanguageIs("fr")
})

describe("the language switch", () => {
  it("shows nothing while French is the only language", () => {
    expect(render(page("fr", ["fr"])).container).toBeEmptyDOMElement()
  })

  it("names the other language in its own, keeps the choice, asks for the page again and says the change once it is there", () => {
    const { rerender } = render(page("fr"))
    const button = screen.getByRole("button", { name: "English" })
    expect(button).toHaveAttribute("lang", "en")
    expect(screen.queryByRole("button", { name: "Français" })).toBeNull()
    button.focus()
    fireEvent.click(button)
    expect(chosen()).toBe("en")
    expect(refresh).toHaveBeenCalledOnce()
    expect(screen.getByRole("status")).toBeEmptyDOMElement()
    rerender(page("en"))
    expect(screen.getByRole("status")).toHaveTextContent(changed.en)
    // The same button, renamed: the focus did not go anywhere.
    expect(screen.getByRole("button", { name: "Français" })).toHaveFocus()
  })

  it("tells the shared modules the page's language before they write", () => {
    render(page("en"))
    expect(currentLocale()).toBe("en")
  })

  it("leaves out a language without a name, such as the tests' own", () => {
    render(page("fr", ["fr", "en", "fr-x-pseudo"]))
    expect(screen.getAllByRole("button")).toHaveLength(1)
  })
})

describe("the line above a page, for a browser in another language", () => {
  it("gives each language in its own name and moves on to the page", () => {
    render(<>{page("fr", ["fr", "en"], <LanguageOffer shown changed="La page est maintenant en français." />)}<main>Fête</main></>)
    expect(screen.getByRole("navigation")).toHaveAccessibleName("Langue / Language")
    expect(screen.getAllByRole("button").map((b) => [b.textContent, b.getAttribute("lang")])).toEqual([["Français", "fr"], ["English", "en"]])
    fireEvent.click(screen.getByRole("button", { name: "English" }))
    expect(chosen()).toBe("en")
    expect(screen.getByRole("main")).toHaveFocus()
    expect(refresh).toHaveBeenCalledOnce()
  })

  it("says the change in the new language once the line is gone", () => {
    const offer = (shown: boolean, current: "fr" | "en", changed: string) => <>{page(current, ["fr", "en"], <LanguageOffer shown={shown} changed={changed} />)}<main>Fête</main></>
    const { rerender } = render(offer(true, "fr", "La page est maintenant en français."))
    fireEvent.click(screen.getByRole("button", { name: "English" }))
    expect(screen.getByRole("status")).toHaveTextContent("")
    rerender(offer(false, "en", "The page is now in English."))
    expect(screen.queryByRole("navigation")).toBeNull()
    expect(screen.getByRole("status")).toHaveTextContent("The page is now in English.")
    expect(screen.getByRole("status")).toHaveAttribute("lang", "en")
  })
})

const show = (ui: ReactElement, locale: AppLocale = "fr") => render(ui, { wrapper: textsIn(locale) })

describe("« Langue », in an organiser's account", () => {
  it("offers the browser's language and each one in its own name", () => {
    show(<AccountLanguageForm initialLanguage={null} offered={["fr", "en"]} />)
    const select = screen.getByRole("combobox")
    expect(select).toHaveValue("auto")
    expect([...select.querySelectorAll("option")].map((o) => o.getAttribute("lang"))).toEqual([null, "fr", "en"])
  })

  it.each([["en", "en"], ["auto", null]])("saves « %s » in the account, and leaves the volunteers' pages of this browser alone", async (value, sent) => {
    answer(200)
    show(<AccountLanguageForm initialLanguage="fr" offered={["fr", "en"]} />)
    fireEvent.change(screen.getByRole("combobox"), { target: { value } })
    fireEvent.submit(screen.getByRole("combobox").closest("form")!)
    await waitFor(() => expect(refresh).toHaveBeenCalledOnce())
    expect(fetch).toHaveBeenCalledWith("/api/admin/account/language", expect.objectContaining({ method: "PATCH", body: JSON.stringify({ language: sent }) }))
    expect(chosen()).toBeUndefined()
    expect(screen.getByRole("status")).not.toBeEmptyDOMElement()
  })

  it("says a failure and changes nothing on this browser", async () => {
    answer(500)
    show(<AccountLanguageForm initialLanguage="fr" offered={["fr", "en"]} />)
    fireEvent.submit(screen.getByRole("combobox").closest("form")!)
    await waitFor(() => expect(screen.getByRole("alert")).not.toBeEmptyDOMElement())
    expect(chosen()).toBeUndefined()
    expect(refresh).not.toHaveBeenCalled()
  })
})

describe("an account whose language changed elsewhere", () => {
  it("renews the session, then asks for the page again, once", async () => {
    answer(200)
    const { rerender } = render(<LanguageCatchUp />)
    await waitFor(() => expect(refresh).toHaveBeenCalledOnce())
    expect(fetch).toHaveBeenCalledWith("/api/auth/session", { cache: "no-store" })
    rerender(<LanguageCatchUp />)
    expect(fetch).toHaveBeenCalledOnce()
  })
  it("leaves the page as it is when the session cannot be read", async () => {
    answer(500)
    render(<LanguageCatchUp />)
    await waitFor(() => expect(fetch).toHaveBeenCalledOnce())
    await Promise.resolve()
    expect(refresh).not.toHaveBeenCalled()
  })
})

describe("« Proposer aussi l'anglais », in the association's settings", () => {
  it.each([[[], ["en"]], [["en"], []]])("from %j, saves %j with its button", async (before, after) => {
    answer(200)
    show(<OrgLanguagesForm initialLanguages={before} />)
    const box = screen.getByRole("checkbox")
    expect(box).toHaveAccessibleDescription()
    fireEvent.click(box)
    expect(fetch).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole("button"))
    await waitFor(() => expect(screen.getByRole("status")).toHaveTextContent(/\S/))
    expect(fetch).toHaveBeenCalledWith("/api/admin/settings/organization", expect.objectContaining({ body: JSON.stringify({ languages: after }) }))
    expect(refresh).toHaveBeenCalledOnce()
  })

  it("says the server's reason when it refuses", async () => {
    answer(403, { error: "La bêta n'est pas ouverte." })
    show(<OrgLanguagesForm initialLanguages={[]} />)
    fireEvent.click(screen.getByRole("button"))
    await waitFor(() => expect(screen.getByRole("alert")).toHaveTextContent("La bêta n'est pas ouverte."))
  })
})
