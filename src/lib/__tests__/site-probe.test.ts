// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { describe, expect, it, vi } from "vitest"
import { judge, probeSite, siteExpectations } from "../../../scripts/site-probe.mjs"

type Answer = { status: number; contentType: string | null }
const html = (status: number): Answer => ({ status, contentType: "text/html; charset=utf-8" })
const healthy = (url: string): Answer =>
  url.includes("/zz-sonde-") ? html(404) : url.endsWith(".md") ? { status: 200, contentType: "text/markdown; charset=utf-8" } : html(200)
const sleep = vi.fn(async () => {})

describe("site probe (#1866)", () => {
  it("asks for an unknown address and for the Markdown variant, not only pages that exist", () => {
    const paths = siteExpectations("n1").map((e: { path: string; status: number }) => `${e.status} ${e.path}`)
    expect(paths).toContain("404 /zz-sonde-n1")
    expect(paths).toContain("404 /zz-sonde-n1/page")
    expect(paths).toContain("200 /fonctionnalites.md")
  })

  it("passes a site that answers as expected", async () => {
    expect(await probeSite("https://www.benevol.app/", { fetchAnswer: async (u: string) => healthy(u), sleep })).toEqual([])
  })

  it("fails a 500 on an unknown address, the regression of #941 and #1413", async () => {
    const problems = await probeSite("http://localhost:3000", { fetchAnswer: async (u: string) => (u.includes("/zz-sonde-") ? html(500) : healthy(u)), attempts: 2, sleep, nonce: "n2" })
    expect(problems).toEqual(["/zz-sonde-n2: 500 instead of 404"])
  })

  it("fails a Markdown variant answered by the HTML not-found page, the regression of #1452", async () => {
    expect(judge({ path: "/x.md", status: 200, contentType: "text/markdown" }, html(200))).toMatch(/content type/)
    const problems = await probeSite("http://localhost:3000", { fetchAnswer: async (u: string) => (u.endsWith(".md") ? html(404) : healthy(u)), attempts: 1, sleep })
    expect(problems).toEqual(["/fonctionnalites.md: 404 instead of 200"])
  })

  it("asks again while the server starts, then passes", async () => {
    let calls = 0
    const fetchAnswer = async (u: string) => (++calls <= 2 ? { status: 0, contentType: null } : healthy(u))
    expect(await probeSite("http://localhost:3000", { fetchAnswer, attempts: 5, sleep })).toEqual([])
    expect(sleep).toHaveBeenCalled()
  })
})
