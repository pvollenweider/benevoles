/**
 * @vitest-environment jsdom
 */
import { describe, it, expect, afterEach } from "vitest"
import "@testing-library/jest-dom/vitest"
import { render, cleanup } from "@testing-library/react"
import { readFileSync } from "node:fs"
import { join } from "node:path"

import DocIcon from "@/components/DocIcon"
import { GapIcon, PhoneIcon, PlanningIcon, ShareIcon } from "../StepIcons"
import { pagePicture } from "../PagePictures"
import { sectionPicture } from "../SectionPictures"

// The drawings of the public pages (visual refresh): all decorative. What they show is also said in
// the text next to them, so none may be announced, carry words of its own or hold a focus stop.
const read = (name: string) => readFileSync(join(__dirname, "..", name), "utf8")

/** The paths of PICTURES, and the (path, heading id) pairs of SCENES, read from the sources. */
const PAGE_PATHS = [...(read("PagePictures.tsx").split("const PICTURES")[1] ?? "").matchAll(/^ {2}"(\/[a-z-]+)": </gm)].map((m) => m[1])
const SCENE_PAIRS = (() => {
  const block = read("SectionPictures.tsx").split("const SCENES")[1] ?? ""
  const pairs: [string, string][] = []
  let path = ""
  for (const line of block.split("\n")) {
    const p = line.match(/^ {2}"(\/[a-z-]+)": \{/)
    if (p) path = p[1]
    const s = line.match(/^ {4}"([a-z0-9-]+)": </)
    if (s && path) pairs.push([path, s[1]])
  }
  return pairs
})()

function expectDecorative(svg: Element | null) {
  expect(svg).not.toBeNull()
  expect(svg).toHaveAttribute("aria-hidden", "true")
  expect(svg).toHaveAttribute("focusable", "false")
  // Nothing readable inside: no <text>, <title> or <desc>, no role, no tab stop.
  expect(svg!.querySelector("text, title, desc, [role], [tabindex], a, button")).toBeNull()
}

describe("public drawings", () => {
  afterEach(cleanup)

  it("finds the drawings it is meant to check", () => {
    expect(PAGE_PATHS.length).toBeGreaterThanOrEqual(8)
    expect(SCENE_PAIRS.length).toBeGreaterThanOrEqual(40)
  })

  it("the book before a link to the documentation is decorative", () => {
    const { container } = render(<DocIcon />)
    expectDecorative(container.querySelector("svg"))
  })

  it.each([
    ["planning", PlanningIcon],
    ["share", ShareIcon],
    ["phone", PhoneIcon],
    ["gap", GapIcon],
  ])("the %s pictogram of the home steps is decorative", (_name, Icon) => {
    const { container } = render(<Icon />)
    // The tile (a span) carries the hiding for the glyph it wraps.
    const tile = container.firstElementChild
    expect(tile).toHaveAttribute("aria-hidden", "true")
    const svg = tile!.querySelector("svg")
    expect(svg).toHaveAttribute("focusable", "false")
    expect(tile!.querySelector("text, title, desc, [role], [tabindex], a, button")).toBeNull()
  })

  it.each(PAGE_PATHS)("the picture of %s is decorative", (path) => {
    const { container } = render(<>{pagePicture(path)}</>)
    expectDecorative(container.querySelector("svg"))
  })

  it("a page without a picture shows none", () => {
    expect(pagePicture("/manifeste")).toBeNull()
    expect(pagePicture("/zz-inconnu")).toBeNull()
  })

  it.each(SCENE_PAIRS)("the drawing of %s, section %s, is decorative", (path, id) => {
    const { container } = render(<>{sectionPicture(path, id)}</>)
    expectDecorative(container.querySelector("svg"))
  })

  it("a section without a drawing, or a page without scenes, shows none", () => {
    expect(sectionPicture("/fonctionnalites", "zz-inconnu")).toBeNull()
    expect(sectionPicture("/zz-inconnu", "les-grands-evenements-en-beta")).toBeNull()
  })

  it("every drawing follows the forced colours of the system", () => {
    // A fill or a stroke fixed in a drawing disappears or clashes in high contrast: each drawing
    // names its forced-colors colour (CanvasText or Canvas) next to the tint it paints.
    for (const file of ["SectionPictures.tsx", "PagePictures.tsx", "StepIcons.tsx"]) {
      expect(read(file), file).toContain("forced-colors:")
    }
  })
})
