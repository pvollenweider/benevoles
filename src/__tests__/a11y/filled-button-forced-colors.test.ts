import { describe, it, expect } from "vitest"
import { readFileSync } from "node:fs"
import path from "node:path"

// Guard for #1717: in forced colours (Windows Contrast themes) a filled button loses its fill and
// its shadow. Without a border it reads as plain text. One rule in globals.css gives every filled
// control (keyed on `text-white`) a transparent border, which the system repaints. This is a fast
// check on the source; the rendered check is `e2e/forced-colors-focus.spec.ts`.

const SRC = path.resolve(import.meta.dirname, "../..")
const css = readFileSync(path.join(SRC, "app/globals.css"), "utf8")

/** The body of the first `@layer base { @media (forced-colors: active) { … } }` block naming `.text-white`. */
function filledButtonRule(source: string): string | null {
  const m = /@layer base\s*\{\s*@media \(forced-colors: active\)\s*\{\s*([^{}]*\.text-white[^{}]*)\{([^{}]*)\}/.exec(source)
  return m ? `${m[1].trim()} { ${m[2].trim()} }` : null
}

describe("filled buttons in forced colours (#1717)", () => {
  const rule = filledButtonRule(css)

  it("has a rule for filled controls, inside forced colours only and in @layer base", () => {
    expect(rule).not.toBeNull()
  })

  it("covers buttons, links, role=button and summary", () => {
    for (const el of ["button", "a", '[role="button"]', "summary"]) expect(rule).toContain(el)
  })

  it("draws a transparent border, which forced colours repaint", () => {
    expect(rule).toMatch(/border:\s*1px solid transparent/)
  })

  it("finds no rule in a stylesheet without one", () => {
    expect(filledButtonRule(".input:focus { outline: 2px solid transparent; }")).toBeNull()
    expect(filledButtonRule("@media (forced-colors: active) { button.text-white { border: 1px solid transparent; } }")).toBeNull()
  })

  it("the fixed « Continuer » bar turns into an opaque strip with an edge", () => {
    const page = readFileSync(path.join(SRC, "app/[eventSlug]/EventPageClient.tsx"), "utf8")
    const bar = page.split("\n").find((l) => l.includes("data-continue-bar")) ?? ""
    for (const cls of ["forced-colors:bg-[Canvas]", "forced-colors:border-t", "forced-colors:border-[CanvasText]", "forced-colors:pointer-events-auto"]) expect(bar).toContain(cls)
  })
})
