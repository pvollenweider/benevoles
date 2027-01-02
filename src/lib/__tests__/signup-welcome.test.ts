import { readFileSync } from "node:fs"
import path from "node:path"
import { afterEach, describe, it, expect } from "vitest"
import { keepPublishedLanguages } from "@/i18n/published-languages"
import { ENGLISH_GUIDES } from "@/i18n/guide-paths"
import { inLanguage } from "@/i18n/language-scope"
import { WELCOME_DOC_LINKS, WELCOME_HELP_SLUG, welcomeDocLinks } from "../signup-welcome"
import { render } from "../notifications/templates"

const guide = (slug: string) => readFileSync(path.join(process.cwd(), "content/guide", `${slug}.md`), "utf8")

afterEach(() => keepPublishedLanguages([]))

describe("welcome email after a confirmed sign-up", () => {
  it.each(WELCOME_DOC_LINKS.map((l) => [l.slug, l.label]))("points to an organisers' guide page under its own title (%s)", (slug, label) => {
    const source = guide(slug)
    expect(source).toMatch(/^roles: \[[^\]]*admin[^\]]*\]$/m)
    expect(source).toMatch(new RegExp(`^# ${label.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`, "m"))
  })

  it("points to an existing help page", () => {
    expect(guide(WELCOME_HELP_SLUG)).toMatch(/^# Aide et retours$/m)
  })

  it("builds absolute /doc addresses, quickstart first", () => {
    expect(welcomeDocLinks("https://example.org")[0]).toEqual({ label: "Créer son premier événement", url: "https://example.org/doc/creer-son-premier-evenement" })
  })

  it("points to the guides in English, under their titles, once the site in English is open", () => {
    const email = () => render({ kind: "signup_account_link", locale: "en", recipient: { email: "a@b.c" }, data: { inviteUrl: "https://example.org/invite/x", days: 7 } })
    expect(email().html).toContain("/doc/creer-son-premier-evenement")
    keepPublishedLanguages(["en"])
    for (const l of WELCOME_DOC_LINKS) {
      const source = readFileSync(path.join(process.cwd(), "content/en/guide", `${ENGLISH_GUIDES[l.slug]}.md`), "utf8")
      expect(source).toContain(`\n# ${l.english}\n`)
      expect(email().text).toContain(`${l.english}: `)
      for (const part of [email().html, email().text]) expect(part).toContain(`/en/doc/${ENGLISH_GUIDES[l.slug]}`)
    }
    expect(email().html).toContain("/en/doc/help-and-feedback")
    expect(email().html).not.toMatch(/\/doc\/(?:creer|premiers|personnaliser|partager|questions|aide)/)
    expect(inLanguage("fr", () => welcomeDocLinks("https://example.org")[0].label)).toBe("Créer son premier événement")
  })

  it("keeps the password link and lists every guide link, in text and HTML", () => {
    const email = render({ kind: "signup_account_link", recipient: { email: "a@b.c" }, data: { inviteUrl: "https://example.org/invite/x", days: 7 } })
    expect(email.text).toContain("https://example.org/invite/x")
    expect(email.html).toContain("https://example.org/invite/x")
    for (const l of WELCOME_DOC_LINKS) {
      expect(email.text).toContain(`/doc/${l.slug}`)
      expect(email.html).toContain(`/doc/${l.slug}`)
    }
  })
})
