/**
 * @vitest-environment jsdom
 */
import { describe, it, expect, afterEach } from "vitest"
import "@testing-library/jest-dom/vitest"
import { render, screen, cleanup } from "@testing-library/react"
import { readFileSync, readdirSync, statSync } from "node:fs"
import { join } from "node:path"
import SiteLoginButton from "../SiteLoginButton"

// #1668: « Se connecter » in the header of benevol.app's own pages, the organiser's way back in.
describe("SiteLoginButton", () => {
  afterEach(cleanup)

  it("leads to the organiser sign-in and says where, after the visible words", () => {
    render(<SiteLoginButton />)
    const link = screen.getByRole("link", { name: "Se connecter à l'espace organisateur" })
    expect(link).toHaveAttribute("href", "/admin/login")
    // 2.5.3 Label in Name: the visible text is the start of the accessible name.
    expect(link.textContent).toBe("Se connecter à l'espace organisateur")
    expect(link.querySelector(".sr-only")?.textContent).toBe("à l'espace organisateur")
  })

  it("is a 44 px target in both tones, and carries the focus outline of its tone", () => {
    for (const tone of ["page", "navy"] as const) {
      const { unmount } = render(<SiteLoginButton tone={tone} />)
      const link = screen.getByRole("link")
      expect(link).toHaveClass("min-h-11", "focus-visible:outline-2")
      expect(link.className).toMatch(tone === "navy" ? /text-white/ : /text-blue-600/)
      unmount()
    }
  })

  // A volunteer has one task on their page: the button only belongs to the site's own pages.
  it("is drawn by the site header and the home page only", () => {
    const users: string[] = []
    const walk = (dir: string) => {
      for (const name of readdirSync(dir)) {
        const path = join(dir, name)
        if (statSync(path).isDirectory()) {
          if (name !== "__tests__" && name !== "node_modules") walk(path)
        } else if (/\.tsx?$/.test(name) && !name.endsWith("SiteLoginButton.tsx") && readFileSync(path, "utf8").includes("SiteLoginButton")) {
          users.push(path)
        }
      }
    }
    walk("src")
    expect(users.sort()).toEqual([join("src/app/page.tsx"), join("src/components/public/ContentShell.tsx")])
  })
})
