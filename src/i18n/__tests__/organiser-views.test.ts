// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { existsSync, globSync, readFileSync } from "node:fs"
import { dirname, join } from "node:path"
import { describe, expect, it } from "vitest"
import { SHARED_ORGANISER_VIEWS } from "../ViewTexts"
import { accountViews } from "../domains/account"
import { communicationViews } from "../domains/communication"
import { emailsViews } from "../domains/emails"
import { eventsViews } from "../domains/events"
import { membersViews } from "../domains/members"
import { operatorViews } from "../domains/operator"
import { personalViews } from "../domains/personal"
import { planningViews } from "../domains/planning"
import { publicViews } from "../domains/public"
import { registrationsViews } from "../domains/registrations"
import { settingsViews } from "../domains/settings"
import { sharedViews } from "../domains/shared"
import { signupViews } from "../domains/signup"
import { siteViews } from "../domains/site"
import { workspaceViews } from "../domains/workspace"
import { messagesFor, organiserViews } from "../messages"

/**
 * An organiser page gives the browser the views its client components read (src/i18n/ViewTexts.tsx).
 * A forgotten one shows « eventForm.title » instead of a text: found here from the imports.
 */
const domains: Record<string, Record<string, object>> = { account: accountViews, communication: communicationViews, emails: emailsViews, events: eventsViews, members: membersViews, operator: operatorViews, personal: personalViews, planning: planningViews, public: publicViews, registrations: registrationsViews, settings: settingsViews, shared: sharedViews, signup: signupViews, site: siteViews, workspace: workspaceViews }
/** Its texts replace some of the form's for an organiser; the editor adds them itself. */
const NOT_A_VIEW = ["availabilityFormOrganiser"]
/** The volunteers' views too: an organiser page may show a component both sides share. */
const views = Object.keys(messagesFor("fr"))
const source = new Map<string, string>()
const read = (file: string) => { if (!source.has(file)) source.set(file, readFileSync(file, "utf8")); return source.get(file)! }
const isClient = (file: string) => /^(\s|\/\/[^\n]*\n)*"use client"/.test(read(file))

function imports(file: string): string[] {
  return [...read(file).matchAll(/^(?:import(?! type)[^"]*?|\} from |export [^"]*? from )"([^"]+)"|import\("([^"]+)"\)/gm)].flatMap((m) => {
    const name = m[1] ?? m[2]
    const base = name.startsWith("@/") ? `src/${name.slice(2)}` : name.startsWith(".") ? join(dirname(file), name) : null
    return base ? [`${base}.tsx`, `${base}.ts`, `${base}/index.tsx`, `${base}/index.ts`].filter((f) => existsSync(f)).slice(0, 1) : []
  })
}

/** The organiser views read in the browser by what a page shows. */
function viewsInBrowser(page: string): string[] {
  const seen = new Set<string>()
  const found = new Set<string>()
  const visit = (file: string, client: boolean) => {
    const key = `${file}|${client}`
    if (seen.has(key)) return
    seen.add(key)
    // A component with its own provider gives what is inside it its own texts.
    if (client && read(file).includes("<NextIntlClientProvider")) return
    if (client) for (const m of read(file).matchAll(/useTranslations\("([^".]+)/g)) if (views.includes(m[1])) found.add(m[1])
    for (const next of imports(file)) visit(next, client || isClient(next))
  }
  visit(page, isClient(page))
  return [...found]
}
/** The page's own function: a provider in a small component of the same file gives the page nothing. */
const pageFunction = (page: string) => /^export default [\s\S]*?^}$/m.exec(read(page))?.[0] ?? ""
/** The preview of the public page has a volunteer page's provider, which names the zones of its texts. */
const byProvider = (page: string) => (/<NextIntlClientProvider [^\n]*messages=\{\{([^}]*)\}\}/.exec(read(page))?.[1].match(/\w+/g) ?? []).filter((v) => views.includes(v))
const ownViews = (page: string) => [...byProvider(page), ...[...pageFunction(page).matchAll(/<ViewTexts views=\{\[([^\]]*)\]\}/g)].flatMap((m) => [...m[1].matchAll(/"([^"]+)"/g)].map((v) => v[1]))]
/** A page that is a client component (the sign-in pages) gets its views from the layout beside it. */
const layoutOf = (page: string) => page.replace(/page\.tsx$/, "layout.tsx")
const byLayout = (page: string) => page.endsWith("/page.tsx") && viewsInBrowser(page).length > 0 && !read(page).includes("<ViewTexts") && existsSync(layoutOf(page))
const given = (page: string) => [...SHARED_ORGANISER_VIEWS, ...ownViews(byLayout(page) ? layoutOf(page) : page)]

const pages = globSync("src/app/{admin,super-admin}/**/{page,layout}.tsx")

describe("the views an organiser page gives the browser", () => {
  it("reads client components through the pages", () => {
    expect(pages.length).toBeGreaterThan(50)
    expect(viewsInBrowser("src/app/admin/events/new/page.tsx")).toContain("eventForm")
  })
  it.each(pages)("%s gives all it shows, and nothing it does not", (page) => {
    const beside = page.replace(/layout\.tsx$/, "page.tsx")
    const shown = [...viewsInBrowser(page), ...(beside !== page && existsSync(beside) && byLayout(beside) ? viewsInBrowser(beside) : [])]
    expect(shown.filter((v) => !given(page).includes(v)), "forgotten").toEqual([])
    expect(given(page).slice(SHARED_ORGANISER_VIEWS.length).filter((v) => !shown.includes(v)), "not needed").toEqual([])
  })
})

/** The keys written twice in the same object of a JSON file: JSON.parse keeps the last one without a word. */
function repeatedKeys(json: string): string[] {
  const open: Set<string>[] = []
  return [...json.matchAll(/"((?:[^"\\]|\\.)*)"(\s*:)?|[{}]/g)].flatMap(([token, key, colon]) => {
    if (token === "{") open.push(new Set())
    else if (token === "}") open.pop()
    else if (colon) { if (open.at(-1)!.has(key)) return [key]; open.at(-1)!.add(key) }
    return []
  })
}

describe("the text files", () => {
  it("write each key once", () => {
    expect(repeatedKeys('{"a": {"b": "x: {y}", "c": "1"}, "d": {"b": "2"}, "a": "3"}')).toEqual(["a"])
    for (const file of globSync("messages/**/*.json")) expect(repeatedKeys(read(file)), file).toEqual([])
  })
  it("in a domain's folder are all in its index, under the file's name", () => {
    expect(globSync("messages/fr/*.json"), "a file outside the folders").toEqual([])
    const folders = [...new Set(globSync("messages/fr/*/*.json").map((f) => f.split("/")[2]))]
    expect(folders.toSorted()).toEqual(Object.keys(domains).toSorted())
    for (const [domain, given] of Object.entries(domains)) {
      const files = globSync(`messages/fr/${domain}/*.json`).map((f) => f.split("/")[3].replace(".json", "").replace(/-(\w)/g, (_, c: string) => c.toUpperCase()))
      expect(Object.keys(given).toSorted(), domain).toEqual(files.filter((f) => !NOT_A_VIEW.includes(f)).toSorted())
      for (const [view, texts] of Object.entries(given)) expect((messagesFor("fr") as Record<string, object>)[view], view).toBe(texts)
    }
  })
  it("of the organisers say « vous »: only the default message and a call's subject, to a volunteer, say « tu »", () => {
    const flat = (o: object, path: string): [string, string][] => Object.entries(o).flatMap(([k, v]) => (typeof v === "string" ? [[`${path}${k}`, v] as [string, string]] : flat(v, `${path}${k}.`)))
    const familiar = flat(organiserViews, "").filter(([, text]) => /(?<!\p{L})(tu|toi|ton|ta|tes|t')(?!\p{L})/iu.test(text))
    expect(familiar.map(([key]) => key)).toEqual(["messageAnswers.replacementSubject", "eventForm.defaultConfirmation"])
  })
})
