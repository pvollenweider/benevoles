// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

/**
 * Reader for `content/pages/CATALOGUE.md`, the one-row-per-feature table: sections (`##`) by
 * moment of the event, optional themes (`###`), and under each a table whose columns are
 * « Fonctionnalité | Ce que ça fait | Pour qui | Statut | Type | Fiche | Depuis ». « Depuis » is the day a
 * feature went live (AAAA-MM-JJ), empty for the rows the catalogue started with. The Markdown file is the only
 * source: it reads on GitHub as it is, and anything that shows the catalogue parses it here.
 * Pure, no file access: the caller gives the text.
 */

import { isCivilDate } from "@/lib/civil-date"

export const CATALOGUE_ROLES = ["Organisateur", "Bénévole", "Accueil et responsables", "Super admin", "Tout le monde"] as const
export const CATALOGUE_STATUSES = ["Disponible", "Option", "Bêta"] as const
/** The nature of a feature, whatever the moment it serves: one per row. */
export const CATALOGUE_TYPES = ["Planning", "Inscription", "Communication", "Suivi", "Documents", "Données", "Paramètres", "Accès et sécurité", "Site et aide", "Exploitation"] as const
export type CatalogueType = (typeof CATALOGUE_TYPES)[number]
export type CatalogueRole = (typeof CATALOGUE_ROLES)[number]
export type CatalogueStatus = (typeof CATALOGUE_STATUSES)[number]

/** Where a row's « Fiche » leads: a guide page, a page of the site, or a file of the repository. */
export type CatalogueLink =
  | { kind: "guide"; slug: string; anchor: string | null }
  | { kind: "site"; path: string }
  | { kind: "repo"; file: string }

export type CatalogueRow = {
  name: string
  description: string
  role: CatalogueRole
  status: CatalogueStatus
  type: CatalogueType
  link: CatalogueLink
  /** « AAAA-MM-JJ », the day the feature went live; null for the rows the catalogue started with. */
  since: string | null
  section: string
  theme: string | null
  /** 1-based line in the source, for error messages. */
  line: number
}
export type CatalogueTheme = { title: string | null; rows: CatalogueRow[] }
export type CatalogueSection = { title: string; intro: string; themes: CatalogueTheme[] }
export type Catalogue = { sections: CatalogueSection[]; rows: CatalogueRow[]; problems: string[] }

/** `../guide/x.md#a`, `/chemin` or `../../docs/x.md`, as written in the « Fiche » cell. */
export function parseCatalogueLink(target: string): CatalogueLink | null {
  const guide = /^\.\.\/guide\/([a-z0-9-]+)\.md(?:#([a-z0-9-]+))?$/.exec(target)
  if (guide) return { kind: "guide", slug: guide[1], anchor: guide[2] ?? null }
  if (/^\/[a-z0-9/-]*$/.test(target)) return { kind: "site", path: target }
  const repo = /^\.\.\/\.\.\/([A-Za-z0-9_./-]+)$/.exec(target)
  if (repo && !repo[1].includes("..")) return { kind: "repo", file: repo[1] }
  return null
}

/** The cells of a table line; `\|` is a literal bar inside a cell. */
function cells(line: string): string[] {
  const out: string[] = []
  let cell = ""
  const text = line.trim().replace(/^\|/, "").replace(/\|$/, "")
  for (let i = 0; i < text.length; i++) {
    if (text[i] === "\\" && text[i + 1] === "|") { cell += "|"; i++ }
    else if (text[i] === "|") { out.push(cell.trim()); cell = "" }
    else cell += text[i]
  }
  out.push(cell.trim())
  return out
}

export function parseCatalogue(markdown: string): Catalogue {
  const sections: CatalogueSection[] = []
  const rows: CatalogueRow[] = []
  const problems: string[] = []
  let section: CatalogueSection | null = null
  let theme: CatalogueTheme | null = null
  markdown.split("\n").forEach((raw, index) => {
    const line = index + 1
    if (raw.startsWith("## ")) {
      section = { title: raw.slice(3).trim(), intro: "", themes: [] }
      theme = null
      sections.push(section)
      return
    }
    if (!section) return
    if (raw.startsWith("### ")) {
      theme = { title: raw.slice(4).trim(), rows: [] }
      section.themes.push(theme)
      return
    }
    if (!raw.startsWith("|")) {
      if (raw.trim() && section.themes.length === 0) section.intro = section.intro ? `${section.intro} ${raw.trim()}` : raw.trim()
      return
    }
    const c = cells(raw)
    if (c[0] === "Fonctionnalité" || /^:?-+:?$/.test(c[0])) return
    if (c.length !== 6 && c.length !== 7) { problems.push(`ligne ${line} : 7 colonnes attendues (6 sans « Depuis »), ${c.length} trouvées`); return }
    const [name, description, role, status, type, fiche, sinceCell = ""] = c
    const since = sinceCell || null
    if (since && !isCivilDate(since)) problems.push(`ligne ${line} : « Depuis » n'est pas une date AAAA-MM-JJ (${since})`)
    const target = /^\[[^\]]+\]\(([^)]+)\)$/.exec(fiche)?.[1]
    const link = target ? parseCatalogueLink(target) : null
    if (!name || !description) problems.push(`ligne ${line} : nom ou description vide`)
    if (!(CATALOGUE_ROLES as readonly string[]).includes(role)) problems.push(`ligne ${line} : « Pour qui » inconnu (${role})`)
    if (!(CATALOGUE_STATUSES as readonly string[]).includes(status)) problems.push(`ligne ${line} : statut inconnu (${status})`)
    if (!(CATALOGUE_TYPES as readonly string[]).includes(type)) problems.push(`ligne ${line} : type inconnu (${type})`)
    if (!link) { problems.push(`ligne ${line} : fiche illisible (${fiche})`); return }
    if (!theme) { theme = { title: null, rows: [] }; section.themes.push(theme) }
    const row: CatalogueRow = { name, description, role: role as CatalogueRole, status: status as CatalogueStatus, type: type as CatalogueType, link, since: since && isCivilDate(since) ? since : null, section: section.title, theme: theme.title, line }
    theme.rows.push(row)
    rows.push(row)
  })
  const seen = new Map<string, number>()
  for (const row of rows) {
    const first = seen.get(row.name)
    if (first) problems.push(`ligne ${row.line} : « ${row.name} » déjà à la ligne ${first}`)
    else seen.set(row.name, row.line)
  }
  return { sections, rows, problems }
}

/** Guide headings no row has to point at: they repeat a feature from another angle. */
const GENERIC_HEADING = /^(Questions fréquentes|Côté bénévole|Côté organisation|Le principe|Ce que voient les bénévoles|Ce que vous voyez)$/

/**
 * The guide pages no row points at, and the `##` sections no row cites by its anchor. A row that
 * points at a whole page covers the page, not its sections: each section needs its own row, or a
 * reasoned exception passed in `ignored`. This is what makes a new guide section fail the test
 * until the catalogue lists it.
 */
export function uncoveredGuideSections(rows: readonly CatalogueRow[], guides: ReadonlyMap<string, readonly { text: string; anchor: string }[]>, ignored: ReadonlySet<string> = new Set()): string[] {
  const whole = new Set<string>()
  const anchors = new Set<string>()
  for (const { link } of rows) {
    if (link.kind !== "guide") continue
    if (link.anchor) anchors.add(`${link.slug}#${link.anchor}`)
    else whole.add(link.slug)
  }
  const missing: string[] = []
  for (const [slug, headings] of guides) {
    if (ignored.has(slug)) continue
    if (!whole.has(slug) && ![...anchors].some((a) => a.startsWith(`${slug}#`))) { missing.push(slug); continue }
    for (const h of headings) {
      const key = `${slug}#${h.anchor}`
      if (!anchors.has(key) && !GENERIC_HEADING.test(h.text) && !ignored.has(key)) missing.push(key)
    }
  }
  return missing
}
