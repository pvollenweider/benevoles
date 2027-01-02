/**
 * @vitest-environment jsdom
 */
import { describe, it, expect, afterEach } from "vitest"
import "@testing-library/jest-dom/vitest"
import { render, screen, cleanup } from "@testing-library/react"
import OrgPageFooter, { FooterSiteProvider } from "../OrgPageFooter"
import PublicFooter from "../PublicFooter"
import { pageLanguageIs } from "@/i18n/current"

// #1796: a client page cannot read the server's environment (the browser has none: no address, the
// upstream name, the hosted service's legal links). The footer of a client page takes the site the
// root layout computed on the server.

const SELF_HOSTED = { apexBase: "https://benevoles.asso.example", name: "Bénévoles Asso", hosted: false }

describe("OrgPageFooter (#1796)", () => {
  afterEach(() => {
    cleanup()
    pageLanguageIs("fr")
  })

  it("uses the server's footer site: its address, its name, its operator page", () => {
    render(<FooterSiteProvider site={SELF_HOSTED}><OrgPageFooter /></FooterSiteProvider>)
    expect(screen.getByRole("link", { name: "Guide bénévole" })).toHaveAttribute("href", "https://benevoles.asso.example/doc/benevole")
    expect(screen.getByRole("link", { name: "Exploitant de cette instance" })).toHaveAttribute("href", "https://benevoles.asso.example/legal/exploitant")
    expect(screen.queryByRole("link", { name: "CGU" })).toBeNull()
    expect(screen.getByRole("link", { name: "Propulsé par Bénévoles Asso" })).toHaveAttribute("href", "https://benevoles.asso.example/")
  })

  it("passes the variant on: the embedded sign-up gets the embed footer", () => {
    render(<FooterSiteProvider site={SELF_HOSTED}><OrgPageFooter variant="embed" /></FooterSiteProvider>)
    expect(screen.getByRole("link", { name: "Exploitant de cette instance (ouvre dans un nouvel onglet)" })).toHaveAttribute("href", "https://benevoles.asso.example/legal/exploitant")
  })

  it("PublicFooter follows the site's hosted flag over the local environment", () => {
    render(<PublicFooter site={{ apexBase: null, name: "benevol.app", hosted: true }} />)
    expect(screen.getByRole("link", { name: "CGU" })).toHaveAttribute("href", "/legal/terms")
    cleanup()
    render(<PublicFooter site={{ apexBase: null, name: "x", hosted: false }} />)
    expect(screen.getByRole("link", { name: "Exploitant de cette instance" })).toBeInTheDocument()
  })

  it("leads to the guide in the page's language, once the site is published in English (#1981)", () => {
    const guide = (language: string, english: boolean) => {
      cleanup()
      pageLanguageIs(language)
      render(<PublicFooter site={{ apexBase: "https://www.benevol.app", name: "benevol.app", hosted: true, english }} />)
      return [screen.getByRole("link", { name: "Guide bénévole" }), screen.getByRole("link", { name: "Accessibilité" })].map((l) => l.getAttribute("href"))
    }
    const french = ["https://www.benevol.app/doc/benevole", "https://www.benevol.app/accessibilite"]
    expect(guide("fr", true)).toEqual(french)
    expect(guide("en", false)).toEqual(french)
    expect(guide("en", true)).toEqual(["https://www.benevol.app/en/doc/volunteers", "https://www.benevol.app/en/accessibility"])
  })
})
