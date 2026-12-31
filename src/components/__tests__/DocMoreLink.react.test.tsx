// SPDX-FileCopyrightText: 2026 Les contributeurs de benevol.app
// SPDX-License-Identifier: AGPL-3.0-only

// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest"
import "@testing-library/jest-dom/vitest"
import { cleanup, render, screen } from "@/i18n/testing-render"
import DocTopicLink from "../admin/DocTopicLink"
import DocMoreLink from "../DocMoreLink"
import { FooterSiteProvider } from "../OrgPageFooter"

// #1638: the admin « En savoir plus » link carries the documentation book of the public pages.
describe("DocMoreLink", () => {
  afterEach(cleanup)

  it("keeps its name and puts a decorative book before the words", () => {
    render(<DocTopicLink href="/doc/x" about="les créneaux" />)
    const link = screen.getByRole("link", { name: "En savoir plus sur les créneaux (ouvre dans un nouvel onglet)" })
    const svg = link.querySelector("svg")
    expect(svg).toHaveAttribute("aria-hidden", "true")
    expect(link.firstElementChild).toBe(svg)
    expect(link).toHaveAttribute("target", "_blank")
  })

  // A relative link on an organisation's host was one more URL redirected to the site, per
  // organisation and per guide page (Search Console, « Page avec redirection »).
  it("carries the site's address, heading included, when the server gives one", () => {
    render(
      <FooterSiteProvider site={{ apexBase: "https://www.benevol.app", name: "benevol.app", hosted: true }}>
        <DocMoreLink href="/doc/lien-personnel#lien-perdu">le lien personnel perdu</DocMoreLink>
      </FooterSiteProvider>,
    )
    expect(screen.getByRole("link")).toHaveAttribute("href", "https://www.benevol.app/doc/lien-personnel#lien-perdu")
  })

  it.each([
    ["without a provider", <DocMoreLink key="a" href="/doc/x">x</DocMoreLink>],
    ["locally, where the provider has no address", <FooterSiteProvider key="b" site={{ apexBase: null, name: "x", hosted: false }}><DocMoreLink href="/doc/x">x</DocMoreLink></FooterSiteProvider>],
  ])("stays relative %s", (_case, element) => {
    render(element)
    expect(screen.getByRole("link")).toHaveAttribute("href", "/doc/x")
  })
})
