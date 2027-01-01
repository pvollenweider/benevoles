/**
 * @vitest-environment jsdom
 */
import { describe, it, expect, afterEach } from "vitest"
import "@testing-library/jest-dom/vitest"
import { readFileSync } from "node:fs"
import { renderToString } from "react-dom/server"
import { cleanup, render, screen } from "@/i18n/testing-render"
import { inFrench } from "@/i18n/testing"
import HydrationNotice from "@/components/HydrationNotice"
import { FooterSiteProvider } from "@/components/OrgPageFooter"
import SignupForm from "@/components/public/signup/SignupForm"
import { signupNotStarted } from "@/components/public/signup/SignupForm"
import { HYDRATION_NOTICE_DOC_HREF, hydrationNoticeId } from "@/lib/hydration-notice"
import fr from "../../../messages/fr/public/event-page.json"
import { loadDocUnits } from "@/lib/doc-units"

/** The volunteer's, from the catalogue (#648). */
const onEvent = fr.notStarted

afterEach(() => cleanup())

describe("HydrationNotice (#1343)", () => {
  it("is in the server HTML, as a status hidden by its class", () => {
    const html = renderToString(<HydrationNotice texts={signupNotStarted()} id="n" />)
    expect(html).toContain('role="status" class="hydration-notice')
    expect(html).toContain(signupNotStarted().lead.replaceAll("'", "&#x27;"))
    // With scripts turned off, the rule in <noscript> shows it at once.
    expect(html).toMatch(/<noscript><style>\.hydration-notice\{[^}]*visibility:visible/)
  })

  // The button's description is the text alone; the link, a plain <a> that needs no script, comes after it.
  it("links to the documentation page of that name, outside the described text", () => {
    const html = renderToString(<HydrationNotice texts={signupNotStarted()} id="n" />)
    expect(html).toMatch(/<span id="n">.*<\/span> <a href="\/doc\/navigateurs-compatibles"[^>]*>Navigateurs compatibles<\/a>/)
    const unit = loadDocUnits().find((u) => `/doc/${u.slug}` === HYDRATION_NOTICE_DOC_HREF)
    for (const texts of [signupNotStarted(), onEvent]) expect(texts.guide).toBe(unit?.title)
    expect(unit?.roles).toEqual(["admin", "benevole"])
  })

  // It is in the HTML every crawler reads: relative, it gave one redirected URL per organisation.
  it("links to the site's address in the server HTML of an organisation's page", () => {
    const html = renderToString(
      <FooterSiteProvider site={{ apexBase: "https://www.benevol.app", name: "benevol.app", hosted: true }}>
        <HydrationNotice texts={onEvent} id="n" />
      </FooterSiteProvider>,
    )
    expect(html).toContain('href="https://www.benevol.app/doc/navigateurs-compatibles"')
  })

  it("is gone once the page has started", () => {
    render(<HydrationNotice texts={onEvent} id="n" />)
    expect(screen.queryByRole("status")).not.toBeInTheDocument()
  })

  it("speaks to the organiser in « vous » and to the volunteer in « tu »", () => {
    expect(signupNotStarted().text).toContain("votre navigateur")
    expect(signupNotStarted().text).not.toMatch(/\b(tu|ton)\b/i)
    expect(onEvent.text).toContain("ton navigateur")
    expect(onEvent.text).toContain("demande à l'équipe de t'inscrire")
    for (const { text } of [signupNotStarted(), onEvent]) expect(text).not.toMatch(/javascript/i)
  })

  it("gives the control its description only until the page has started", () => {
    expect(hydrationNoticeId(false, "n")).toBe("n")
    expect(hydrationNoticeId(true, "n")).toBeUndefined()
  })

  // The reveal is a visibility step: gated behind motion-safe it would never show under
  // « Réduire les animations ». A delay, and no room taken while hidden.
  it("is revealed by a CSS delay that does not depend on a motion preference", () => {
    const css = readFileSync("src/app/globals.css", "utf8")
    const rule = /\.hydration-notice \{[^}]*\}/.exec(css)?.[0] ?? ""
    expect(rule).toContain("visibility: hidden")
    expect(rule).toContain("max-height: 0")
    expect(rule).toMatch(/animation: hydration-notice-reveal [^;]* 4s forwards/)
    expect(css).not.toMatch(/prefers-reduced-motion[^{]*\{[^}]*hydration-notice/)
  })
})

describe("SignupForm before the page has started (#1343)", () => {
  const form = inFrench(<SignupForm open siteName="benevol.app" />)

  it("shows the notice before the first field and ties the submit button to it", () => {
    const html = renderToString(form)
    const notice = html.indexOf('class="hydration-notice')
    expect(notice).toBeGreaterThan(-1)
    expect(notice).toBeLessThan(html.indexOf("<input"))
    const id = /class="hydration-notice[^>]*><p[^>]*><span id="([^"]+)">/.exec(html)?.[1]
    expect(id).toBeTruthy()
    expect(html).toMatch(new RegExp(`<button type="submit"[^>]*aria-describedby="${id}"`))
  })

  it("drops the notice and the description once started", () => {
    render(form)
    expect(screen.queryByText(signupNotStarted().lead)).not.toBeInTheDocument()
    expect(screen.getByRole("button", { name: "Créer mon espace" })).not.toHaveAttribute("aria-describedby")
  })

  it("does not show it when sign-up is closed", () => {
    expect(renderToString(inFrench(<SignupForm open={false} siteName="benevol.app" />))).not.toContain("hydration-notice")
  })
})
