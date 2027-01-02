/**
 * @vitest-environment jsdom
 */
// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import "@testing-library/jest-dom/vitest"
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react"
import type { ReactElement } from "react"
import LanguageSwitch, { LanguageBar, LanguagesProvider } from "@/components/LanguageSwitch"
import AccountLanguageForm from "@/components/admin/AccountLanguageForm"
import EventLanguageOption from "@/components/admin/EventLanguageOption"
import LanguageCatchUp from "@/components/admin/LanguageCatchUp"
import OrgLanguageForm from "@/components/admin/OrgLanguageForm"
import { currentLocale, pageLanguageIs } from "../current"
import { personalLanguageRoute } from "../language-choice"
import { LANGUAGES, LANGUAGE_NAMES, type AppLocale } from "../locales"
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

  it("has one button for each other language, and none for a language the application does not have", () => {
    const names = (current: "fr" | "en", offered: string[]) => {
      const { unmount } = render(page(current, offered))
      const found = screen.getAllByRole("button").map((b) => b.textContent)
      unmount()
      return found
    }
    const every = LANGUAGES.map((l) => LANGUAGE_NAMES[l])
    for (const current of LANGUAGES) expect(names(current, [...LANGUAGES, "xx"])).toEqual(every.filter((name) => name !== LANGUAGE_NAMES[current]))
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

describe("the switch at the top of a volunteers' page", () => {
  it("is named in both languages, and keeps the focus through the change", () => {
    const bar = (current: "fr" | "en") => page(current, ["fr", "en"], <LanguageBar changed={changed[current]} />)
    const { rerender } = render(bar("fr"))
    expect(screen.getByRole("navigation")).toHaveAccessibleName("Langue / Language")
    const button = screen.getByRole("button", { name: "English" })
    button.focus()
    fireEvent.click(button)
    expect(chosen()).toBe("en")
    rerender(bar("en"))
    expect(screen.getByRole("button", { name: "Français" })).toHaveFocus()
    expect(screen.getByRole("status")).toHaveTextContent(changed.en)
  })
  it("leaves no empty bar on a page in one language", () => {
    expect(render(page("fr", ["fr"], <LanguageBar changed="" />)).container).toBeEmptyDOMElement()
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
  it("asks again a few times while it is still shown: a request under way can put the older session back", async () => {
    vi.useFakeTimers()
    try {
      answer(200)
      const { unmount } = render(<LanguageCatchUp />)
      await vi.advanceTimersByTimeAsync(0)
      expect(refresh).toHaveBeenCalledTimes(1)
      await vi.advanceTimersByTimeAsync(1_000)
      expect(refresh).toHaveBeenCalledTimes(2)
      await vi.advanceTimersByTimeAsync(60_000)
      expect(refresh).toHaveBeenCalledTimes(3)
      unmount()
      // The page came back in its language: nothing more is asked.
      render(<LanguageCatchUp />).unmount()
      await vi.advanceTimersByTimeAsync(60_000)
      expect(fetch).toHaveBeenCalledTimes(3)
    } finally {
      vi.useRealTimers()
    }
  })
  it("leaves the page as it is when the session cannot be read", async () => {
    answer(500)
    render(<LanguageCatchUp />)
    await waitFor(() => expect(fetch).toHaveBeenCalledOnce())
    await Promise.resolve()
    expect(refresh).not.toHaveBeenCalled()
  })
})

describe("the language of an event", () => {
  const list = () => screen.getByRole("combobox")
  const show = (language: string | null, offered = ["fr", "en"]) => render(<EventLanguageOption eventId="e1" initialLanguage={language} usual="en" offered={offered} />, { wrapper: textsIn("fr") })
  it.each([[null, "auto", "en", "en"], ["en", "en", "auto", null]])("from %j, saves the one chosen with its button", async (before, shown, choice, after) => {
    answer(200)
    show(before)
    expect(list()).toHaveValue(shown)
    expect(list()).toHaveAccessibleDescription()
    expect(screen.getByRole("option", { name: "Comme l'organisation (English)" })).toHaveValue("auto")
    fireEvent.change(list(), { target: { value: choice } })
    expect(fetch).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole("button"))
    await waitFor(() => expect(screen.getByRole("status")).toHaveTextContent(/\S/))
    expect(fetch).toHaveBeenCalledExactlyOnceWith("/api/admin/events/e1", expect.objectContaining({ method: "PATCH", body: JSON.stringify({ language: after }) }))
  })
  it("says why it could not be saved, and shows a language no longer offered as automatic", async () => {
    answer(400, { error: "Demande invalide." })
    show("en", ["fr"])
    expect(list()).toHaveValue("auto")
    fireEvent.click(screen.getByRole("button"))
    await waitFor(() => expect(screen.getByRole("alert")).toHaveTextContent("Demande invalide."))
  })
})

describe("a language chosen on a personal page", () => {
  afterEach(() => window.history.replaceState(null, "", "/"))
  it.each([["/my/abc", "/api/public/registrations/abc/language"], ["/mes-inscriptions/abc", "/api/public/mes-inscriptions/abc/language"]])("%s keeps it for the emails too", (path, route) => {
    answer(200)
    window.history.replaceState(null, "", path)
    render(page("fr"))
    fireEvent.click(screen.getByRole("button", { name: "English" }))
    expect(chosen()).toBe("en")
    expect(fetch).toHaveBeenCalledExactlyOnceWith(route, expect.objectContaining({ method: "PUT", body: JSON.stringify({ language: "en" }) }))
  })
  it("writes nothing elsewhere", () => {
    answer(200)
    for (const path of ["/fete", "/my", "/leader/abc", "/admin/login"]) expect(personalLanguageRoute(path), path).toBeNull()
    render(page("fr"))
    fireEvent.click(screen.getByRole("button", { name: "English" }))
    expect(fetch).not.toHaveBeenCalled()
  })
})

describe("« Langue par défaut », in the association's settings", () => {
  it("is saved with its button", async () => {
    answer(200)
    show(<OrgLanguageForm initial="fr" offered={["fr", "en"]} />)
    const list = screen.getByRole("combobox", { name: "Langue par défaut" })
    expect(list).toHaveValue("fr")
    expect(list).toHaveAccessibleDescription()
    fireEvent.change(list, { target: { value: "en" } })
    expect(fetch).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole("button"))
    await waitFor(() => expect(screen.getByRole("status")).toHaveTextContent(/\S/))
    expect(fetch).toHaveBeenCalledExactlyOnceWith("/api/admin/settings/organization", expect.objectContaining({ method: "PATCH", body: JSON.stringify({ defaultLanguage: "en" }) }))
  })
  it("says the server's reason when it refuses", async () => {
    answer(400, { error: "Demande invalide." })
    show(<OrgLanguageForm initial="fr" offered={["fr", "en"]} />)
    fireEvent.click(screen.getByRole("button"))
    await waitFor(() => expect(screen.getByRole("alert")).toHaveTextContent("Demande invalide."))
  })
})
