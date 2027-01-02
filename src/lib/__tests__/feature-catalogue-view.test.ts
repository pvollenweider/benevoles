// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { describe, it, expect } from "vitest"
import fs from "fs"
import path from "path"
import { parseCatalogue } from "../feature-catalogue"
import { EMPTY_CATALOGUE_FILTER, NEW_FEATURE_DAYS, buildCatalogueView, isNewFeature, catalogueHref, catalogueLead, featureCount, filterCatalogue, guideSectionText, normalizeSearch, searchWords } from "../feature-catalogue-view"
import { CATALOGUE_SOURCE, loadCatalogueView } from "../feature-catalogue-load"
import { PUBLIC_PAGES } from "../doc-pages"

const REPO = "https://example.org/repo"
const read = (f: string) => fs.readFileSync(path.join(process.cwd(), f), "utf-8")

const SOURCE = [
  "## Préparer", "", "Mettre en place.", "", "### Créneaux", "",
  "| Fonctionnalité | Ce que ça fait | Pour qui | Statut | Type | Fiche |", "|---|---|---|---|---|---|",
  "| Badges | Un badge par bénévole. | Organisateur | Disponible | Documents | [fiche](../guide/jour-j.md#badges) |",
  "| Page Jour J | Pointer les arrivées. | Organisateur | Disponible | Suivi | [fiche](../guide/jour-j.md) |",
  "| Échanges | Deux bénévoles échangent. | Bénévole | Bêta | Inscription | [fiche](/fonctionnalites) |",
  "", "## Plateforme", "", "L'opérateur.", "",
  "| Fonctionnalité | Ce que ça fait | Pour qui | Statut | Type | Fiche |", "|---|---|---|---|---|---|",
  "| Sauvegarde | Chaque nuit. | Super admin | Option | Exploitation | [fiche](../../docs/maintenance.md) |",
].join("\n")
const GUIDE = ["# Jour J", "", "Marquer les absences et les présences.", "", "## Badges", "", "Imprimer les badges, avec les absences de la veille.", "", "### Format", "", "A6.", "", "## Autre", "", "Rien."].join("\n")
const view = buildCatalogueView(parseCatalogue(SOURCE), REPO, (slug) => (slug === "jour-j" ? GUIDE : null), "2026-12-22")
const names = (filter: Partial<typeof EMPTY_CATALOGUE_FILTER>, withGuides = false) => filterCatalogue(view, { ...EMPTY_CATALOGUE_FILTER, ...filter }, withGuides).rows.map((r) => r.name)

describe("catalogueHref", () => {
  it("leads to the guide page and its anchor, to a site path, or to the file on the repository", () => {
    expect(catalogueHref({ kind: "guide", slug: "jour-j", anchor: "badges" }, REPO)).toEqual({ href: "/doc/jour-j#badges", external: false })
    expect(catalogueHref({ kind: "guide", slug: "jour-j", anchor: null }, REPO)).toEqual({ href: "/doc/jour-j", external: false })
    expect(catalogueHref({ kind: "site", path: "/tarifs" }, REPO)).toEqual({ href: "/tarifs", external: false })
    expect(catalogueHref({ kind: "repo", file: "docs/maintenance.md" }, REPO)).toEqual({ href: `${REPO}/blob/main/docs/maintenance.md`, external: true })
  })
})

describe("search text", () => {
  it("ignores accents and case", () => {
    expect(normalizeSearch("Bêta ÉCHANGE")).toBe("beta echange")
  })

  it("keeps each word of three characters or more once, without comments, link targets or tags", () => {
    expect(searchWords("Un <b>badge</b>, le badge [ici](../guide/secret.md) <!-- video: X --> à l'accueil")).toBe("badge ici accueil")
  })

  it("takes the section an anchor names, with its sub-sections, up to the next heading of its level", () => {
    expect(guideSectionText(GUIDE, "badges")).toBe("## Badges\n\nImprimer les badges, avec les absences de la veille.\n\n### Format\n\nA6.\n")
    expect(guideSectionText(GUIDE, "absente")).toBe("")
  })

  it("takes a whole page without the sections other rows cite", () => {
    const text = guideSectionText(GUIDE, null, ["badges"])
    expect(text).toContain("Marquer les absences")
    expect(text).toContain("## Autre")
    expect(text).not.toContain("Imprimer les badges")
  })
})

describe("buildCatalogueView", () => {
  it("gives each row its section id, its link and the key of its guide text", () => {
    expect(view.sections).toEqual([{ id: "preparer", title: "Préparer", intro: "Mettre en place." }, { id: "plateforme", title: "Plateforme", intro: "L'opérateur." }])
    expect(view.rows[0]).toMatchObject({ name: "Badges", section: "preparer", theme: "Créneaux", href: "/doc/jour-j#badges", external: false, guide: "jour-j#badges" })
    expect(view.rows[2]).toMatchObject({ href: "/fonctionnalites", guide: null })
    expect(view.rows[3]).toMatchObject({ section: "plateforme", theme: null, external: true, guide: null })
    expect(view.guideWords["jour-j#badges"]).toContain("imprimer")
    expect(view.guideWords["jour-j#"]).not.toContain("imprimer")
  })
})

describe("filterCatalogue", () => {
  it("keeps everything without a filter", () => {
    const result = filterCatalogue(view, EMPTY_CATALOGUE_FILTER)
    expect(result.rows).toHaveLength(4)
    expect(result).toMatchObject({ fromGuides: false, moreInGuides: 0 })
    expect(result.counts.status).toEqual({ Disponible: 2, Bêta: 1, Option: 1 })
  })

  it("filters by type, audience and status, and counts each facet with the others applied", () => {
    expect(names({ role: "Organisateur" })).toEqual(["Badges", "Page Jour J"])
    expect(names({ role: "Organisateur", type: "Suivi" })).toEqual(["Page Jour J"])
    const result = filterCatalogue(view, { ...EMPTY_CATALOGUE_FILTER, role: "Organisateur" })
    expect(result.counts.role).toEqual({ Organisateur: 2, Bénévole: 1, "Super admin": 1 })
    expect(result.counts.type).toEqual({ Documents: 1, Suivi: 1 })
    expect(result.counts.status).toEqual({ Disponible: 2 })
  })

  it("looks for a word in names and descriptions first, whatever its accents", () => {
    expect(names({ query: "echange" })).toEqual(["Échanges"])
    const result = filterCatalogue(view, { ...EMPTY_CATALOGUE_FILTER, query: "badge" })
    expect(result.rows.map((r) => r.name)).toEqual(["Badges"])
    expect(result).toMatchObject({ fromGuides: false, moreInGuides: 0 })
  })

  it("falls back on the text of the guides when no row has the word, plurals included", () => {
    const result = filterCatalogue(view, { ...EMPTY_CATALOGUE_FILTER, query: "absence" })
    expect(result.rows.map((r) => r.name)).toEqual(["Badges", "Page Jour J"])
    expect(result).toMatchObject({ fromGuides: true, moreInGuides: 0 })
  })

  it("offers the rows only the guides match, and adds them on request", () => {
    const result = filterCatalogue(view, { ...EMPTY_CATALOGUE_FILTER, query: "arrivées" })
    expect(result.rows.map((r) => r.name)).toEqual(["Page Jour J"])
    expect(filterCatalogue(view, { ...EMPTY_CATALOGUE_FILTER, query: "imprimer" }).fromGuides).toBe(true)
    const partial = filterCatalogue(view, { ...EMPTY_CATALOGUE_FILTER, query: "bénévole" })
    expect(partial.rows.map((r) => r.name)).toEqual(["Badges", "Échanges"])
    const wide = filterCatalogue(view, { ...EMPTY_CATALOGUE_FILTER, query: "pointer" })
    expect(wide.moreInGuides).toBe(0)
    expect(names({ query: "jour" })).toEqual(["Page Jour J"])
    expect(filterCatalogue(view, { ...EMPTY_CATALOGUE_FILTER, query: "jour" }).moreInGuides).toBe(0)
    expect(filterCatalogue(view, { ...EMPTY_CATALOGUE_FILTER, query: "badge" }, true).moreInGuides).toBe(0)
  })

  it("returns nothing for a word found nowhere", () => {
    expect(filterCatalogue(view, { ...EMPTY_CATALOGUE_FILTER, query: "zzzz" })).toMatchObject({ rows: [], fromGuides: false, moreInGuides: 0 })
  })
})

describe("wording", () => {
  it("counts in words, singular and plural", () => {
    expect(featureCount(1)).toBe("1 fonctionnalité")
    expect(featureCount(12)).toBe("12 fonctionnalités")
    expect(catalogueLead(view.rows)).toBe("4 fonctionnalités, une par ligne, rangées par moment de l'événement. 1 est une option à activer et 1 est en bêta. Chaque nom ouvre la fiche qui l'explique.")
  })
})

describe("/fonctionnalites/toutes", () => {
  it("is a public page rendered from the catalogue, copied into the image and linked from the features page and the doc index", () => {
    const page = PUBLIC_PAGES.find((p) => p.path === "/fonctionnalites/toutes")!
    expect(page.source).toBe(CATALOGUE_SOURCE)
    expect(read("Dockerfile")).toContain("/app/content/pages/CATALOGUE.md ./content/pages/CATALOGUE.md")
    expect(read("content/pages/FEATURES.md")).toContain("](/fonctionnalites/toutes)")
    expect(read("src/app/doc/page.tsx")).toContain('linkTo("/fonctionnalites/toutes")')
    expect(read("src/app/fonctionnalites/page.tsx")).toContain('href: "/fonctionnalites/toutes"')
  })

  it("loads every row with a link, and the words of the guide sections", () => {
    const loaded = loadCatalogueView()
    expect(loaded.rows.length).toBeGreaterThan(250)
    expect(loaded.rows.every((r) => r.href.startsWith("/") || r.external)).toBe(true)
    expect(loaded.sections.every((s) => loaded.rows.some((r) => r.section === s.id))).toBe(true)
    // A word in no row that the reception guide has (the owner's first example, « absence », is
    // now a row of its own: long absences, #1923).
    const result = filterCatalogue(loaded, { ...EMPTY_CATALOGUE_FILTER, query: "toucher" })
    expect(result.fromGuides).toBe(true)
    expect(result.rows.map((r) => r.name)).toContain("Pointage à l'accueil sur téléphone")
  })
})

describe("« Nouveau » (« Depuis » column)", () => {
  const DATED = [
    "## Préparer", "", "Mettre en place.", "",
    "| Fonctionnalité | Ce que ça fait | Pour qui | Statut | Type | Fiche | Depuis |", "|---|---|---|---|---|---|---|",
    "| Absences | Une période. | Bénévole | Disponible | Inscription | [fiche](/fonctionnalites) | 2026-12-22 |",
    "| Séries | Toutes les dates. | Bénévole | Disponible | Inscription | [fiche](/fonctionnalites) | 2026-09-23 |",
    "| Badges | Un badge. | Organisateur | Disponible | Documents | [fiche](/fonctionnalites) | |",
    "| Rappels | Avant le créneau. | Bénévole | Option | Communication | [fiche](/fonctionnalites) | 2027-01-05 |",
  ].join("\n")
  const dated = buildCatalogueView(parseCatalogue(DATED), REPO, () => null, "2026-12-22")
  const run = (filter: Partial<typeof EMPTY_CATALOGUE_FILTER>) => filterCatalogue(dated, { ...EMPTY_CATALOGUE_FILTER, ...filter })

  it("is new from its day for NEW_FEATURE_DAYS days, never before it or without a date", () => {
    expect(NEW_FEATURE_DAYS).toBe(90)
    expect(isNewFeature("2026-12-22", "2026-12-22")).toBe(true)
    expect(isNewFeature("2026-09-24", "2026-12-22")).toBe(true) // 89 days
    expect(isNewFeature("2026-09-23", "2026-12-22")).toBe(false) // 90 days
    expect(isNewFeature("2027-01-05", "2026-12-22")).toBe(false) // not live yet
    expect(isNewFeature(null, "2026-12-22")).toBe(false)
    expect(dated.rows.filter((r) => r.isNew).map((r) => r.name)).toEqual(["Absences"])
  })

  it("« Nouveautés seulement » keeps the new rows, combines with the other filters, and counts them", () => {
    expect(run({}).newCount).toBe(1)
    expect(run({ onlyNew: true }).rows.map((r) => r.name)).toEqual(["Absences"])
    expect(run({ onlyNew: true, role: "Organisateur" }).rows).toEqual([])
    expect(run({ role: "Organisateur" }).newCount).toBe(0)
    expect(run({ query: "période" }).newCount).toBe(1)
    // The other facets' counts follow the new-only filter, like any filter.
    expect(run({ onlyNew: true }).counts.role).toEqual({ Bénévole: 1 })
  })

  it("the real catalogue's dates are valid, and the page decides with the day it is rendered", () => {
    const before = loadCatalogueView(new Date("2026-12-23T12:00:00Z"))
    expect(before.rows.filter((r) => r.isNew).length).toBeGreaterThan(0)
    expect(loadCatalogueView(new Date("2030-01-01T12:00:00Z")).rows.some((r) => r.isNew)).toBe(false)
  })
})
