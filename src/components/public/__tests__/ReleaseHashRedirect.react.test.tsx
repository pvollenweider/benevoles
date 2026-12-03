/**
 * @vitest-environment jsdom
 */
import { describe, it, expect, afterEach, beforeEach, vi } from "vitest"
import { render, cleanup, act } from "@testing-library/react"

import ReleaseHashRedirect from "../ReleaseHashRedirect"

// An old link to a version, `/nouveautes#2.0.0`, opens the page of that version: when the page is
// shown, and also when only the anchor changes (a link followed from this page does not load it again).
const VERSIONS = ["2.1.0", "2.0.0", "1.0.0-beta.1"]

describe("ReleaseHashRedirect", () => {
  const replace = vi.fn()
  let hash = ""
  beforeEach(() => {
    replace.mockClear()
    hash = ""
    vi.stubGlobal("location", { get hash() { return hash }, replace })
    document.body.replaceChildren()
  })
  afterEach(() => {
    cleanup()
    vi.unstubAllGlobals()
  })

  it("goes to the page of the version named by the anchor when the page is shown", () => {
    hash = "#2.0.0"
    render(<ReleaseHashRedirect versions={VERSIONS} current="2.1.0" />)
    expect(replace).toHaveBeenCalledWith("/nouveautes?version=2.0.0#2.0.0")
  })

  it("goes to the latest version's plain address, anchor kept, when the anchor names the latest", () => {
    hash = "#2.1.0"
    render(<ReleaseHashRedirect versions={VERSIONS} current="2.0.0" />)
    expect(replace).toHaveBeenCalledWith("/nouveautes#2.1.0")
  })

  it("does nothing for the version already shown, an unknown anchor, no anchor or a broken one", () => {
    for (const h of ["#2.1.0", "#zz-inconnu", "", "#%E0%A4%A"]) {
      hash = h
      const { unmount } = render(<ReleaseHashRedirect versions={VERSIONS} current="2.1.0" />)
      unmount()
    }
    expect(replace).not.toHaveBeenCalled()
  })

  it("leaves an anchor that exists on the page to the browser", () => {
    const el = document.createElement("h2")
    el.id = "2.0.0"
    document.body.appendChild(el)
    hash = "#2.0.0"
    render(<ReleaseHashRedirect versions={VERSIONS} current="2.1.0" />)
    expect(replace).not.toHaveBeenCalled()
  })

  it("follows an anchor that changes while the page stays, and stops listening once unmounted", () => {
    const { unmount } = render(<ReleaseHashRedirect versions={VERSIONS} current="2.1.0" />)
    expect(replace).not.toHaveBeenCalled()
    hash = "#1.0.0-beta.1"
    act(() => {
      window.dispatchEvent(new Event("hashchange"))
    })
    expect(replace).toHaveBeenCalledWith("/nouveautes?version=1.0.0-beta.1#1.0.0-beta.1")
    unmount()
    replace.mockClear()
    hash = "#2.0.0"
    window.dispatchEvent(new Event("hashchange"))
    expect(replace).not.toHaveBeenCalled()
  })
})
