// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest"
import { afterEach, describe, expect, it, vi } from "vitest"
import { cleanup, render, screen } from "@testing-library/react"
import { EnglishSiteProvider } from "@/components/EnglishSite"
import { pageLanguageIs } from "@/i18n/current"
import SiteLanguageLink from "../SiteLanguageLink"
import SiteLink from "../SiteLink"

const at = vi.hoisted(() => ({ path: "/" }))
vi.mock("next/navigation", () => ({ usePathname: () => at.path }))
vi.mock("next/link", () => ({ default: (props: object) => <a data-client="" {...props} /> }))
afterEach(() => {
  cleanup()
  pageLanguageIs("fr")
})
const show = (path: string, open: boolean) => {
  at.path = path
  render(<EnglishSiteProvider value={{ open }}><SiteLanguageLink /></EnglishSiteProvider>)
}

describe("the link to the other language", () => {
  it.each([["/tarifs", "English", "en", "/en/pricing"], ["/blog/un-article", "English", "en", "/en"], ["/doc/rappels", "English", "en", "/en/doc/reminders"], ["/doc/inconnu", "English", "en", "/en/doc"], ["/doc/jalons", "English", "en", "/en/doc/event-milestones"], ["/doc/creer-un-evenement", "English", "en", "/en/doc/create-an-event"], ["/en/doc/reminders", "Français", "fr", "/doc/rappels"], ["/en/pricing", "Français", "fr", "/tarifs"]])("from %s is « %s », in its own language", (path, name, lang, href) => {
    show(path, true)
    const link = screen.getByRole("link", { name })
    expect(link).toHaveAttribute("href", href)
    expect([link.getAttribute("lang"), link.getAttribute("hreflang")]).toEqual([lang, lang])
    // A whole page load: ContentShellRoot leaves it to the browser.
    expect(link).toHaveAttribute("rel", "external")
  })
  it("is not on a French page while the English site is closed, but leads back from the operator's preview", () => {
    show("/tarifs", false)
    expect(screen.queryByRole("link")).toBeNull()
    cleanup()
    show("/en", false)
    expect(screen.getByRole("link", { name: "Français" })).toHaveAttribute("href", "/")
  })
})

describe("a link of the site", () => {
  const loads = (href: string) => {
    render(<SiteLink href={href}>x</SiteLink>)
    const whole = !screen.getByText("x").hasAttribute("data-client")
    cleanup()
    return whole
  }
  it("loads the whole page when the language may change, and only then", () => {
    expect(["/doc", "/tarifs?a=1#b", "/", "#faq", "/en/pricing", "/admin/login"].map(loads)).toEqual([false, false, false, false, true, true])
    pageLanguageIs("en")
    expect(["/doc", "/", "/admin/login", "/en", "/en/pricing#faq", "#faq"].map(loads)).toEqual([true, true, true, false, false, false])
  })
})
