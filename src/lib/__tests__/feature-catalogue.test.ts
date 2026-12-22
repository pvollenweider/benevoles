// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { describe, it, expect } from "vitest"
import fs from "fs"
import path from "path"
import { parseCatalogue, parseCatalogueLink, uncoveredGuideSections } from "../feature-catalogue"
import { slugifyHeading } from "../heading-anchors"
import { PUBLIC_PAGES } from "../doc-pages"

const root = path.resolve(__dirname, "../../..")
const read = (file: string) => fs.readFileSync(path.join(root, file), "utf8")
const catalogue = parseCatalogue(read("content/pages/CATALOGUE.md"))

/** Every guide page, with its `##` to `####` headings and their anchors. */
const guideFiles = fs.readdirSync(path.join(root, "content/guide")).filter((f) => f.endsWith(".md"))
const headings = (file: string, levels: RegExp) =>
  read(`content/guide/${file}`).split("\n").filter((l) => levels.test(l)).map((l) => {
    const text = l.replace(/^#+ /, "").trim()
    return { text, anchor: slugifyHeading(text) }
  })

describe("parseCatalogue", () => {
  const sample = [
    "# Titre", "", "## Préparer", "", "Mettre en place.", "", "### Créer", "",
    "| Fonctionnalité | Ce que ça fait | Pour qui | Statut | Type | Fiche |", "|---|---|---|---|---|---|",
    "| Assistant | Trois étapes \\| guidées. | Organisateur | Disponible | Planning | [fiche](../guide/creer.md#etape) |",
    "| Tarifs | La page. | Tout le monde | Option | Site et aide | [fiche](/tarifs) |",
    "", "## Plateforme", "",
    "| Fonctionnalité | Ce que ça fait | Pour qui | Statut | Type | Fiche |", "|---|---|---|---|---|---|",
    "| Santé | Le service. | Super admin | Bêta | Exploitation | [fiche](../../docs/maintenance.md) |",
  ].join("\n")

  it("reads sections, themes and rows", () => {
    const c = parseCatalogue(sample)
    expect(c.problems).toEqual([])
    expect(c.sections.map((s) => [s.title, s.intro, s.themes.map((t) => t.title)])).toEqual([
      ["Préparer", "Mettre en place.", ["Créer"]],
      ["Plateforme", "", [null]],
    ])
    expect(c.rows[0]).toMatchObject({ name: "Assistant", description: "Trois étapes | guidées.", role: "Organisateur", status: "Disponible", type: "Planning", section: "Préparer", theme: "Créer", link: { kind: "guide", slug: "creer", anchor: "etape" } })
    expect(c.rows[1].link).toEqual({ kind: "site", path: "/tarifs" })
    expect(c.rows[2]).toMatchObject({ theme: null, link: { kind: "repo", file: "docs/maintenance.md" } })
  })

  it("reports an unknown role or status, a wrong column count, an unreadable link and a name used twice", () => {
    const head = "## S\n\n| Fonctionnalité | Ce que ça fait | Pour qui | Statut | Type | Fiche |\n|---|---|---|---|---|---|\n"
    const problems = (row: string) => parseCatalogue(head + row).problems
    expect(problems("| A | b | Visiteur | Disponible | Suivi | [fiche](/x) |")[0]).toContain("« Pour qui » inconnu")
    expect(problems("| A | b | Bénévole | Prévu | Suivi | [fiche](/x) |")[0]).toContain("statut inconnu")
    expect(problems("| A | b | Bénévole | Disponible | [fiche](/x) |")[0]).toContain("7 colonnes attendues (6 sans « Depuis »), 5 trouvées")
    expect(problems("| A | b | Bénévole | Disponible | Divers | [fiche](/x) |")[0]).toContain("type inconnu")
    expect(problems("| A | b | Bénévole | Disponible | Suivi | https://example.org |")[0]).toContain("fiche illisible")
    expect(problems("| A | b | Bénévole | Disponible | Suivi | [fiche](/x) |\n| A | c | Bénévole | Disponible | Suivi | [fiche](/y) |")[0]).toContain("déjà à la ligne")
  })

  it("refuses a link that leaves the repository or names another site", () => {
    expect(parseCatalogueLink("../../../etc/passwd")).toBeNull()
    expect(parseCatalogueLink("https://example.org")).toBeNull()
    expect(parseCatalogueLink("../guide/s-inscrire.md")).toEqual({ kind: "guide", slug: "s-inscrire", anchor: null })
  })
})

describe("uncoveredGuideSections", () => {
  const guides = new Map([["a", [{ text: "Un", anchor: "un" }, { text: "Questions fréquentes", anchor: "questions-frequentes" }, { text: "Deux", anchor: "deux" }]], ["b", [{ text: "Trois", anchor: "trois" }]], ["c", []]])
  const row = (target: string) => parseCatalogue(`## S\n\n| A${target} | b | Bénévole | Disponible | Suivi | [fiche](${target}) |`).rows[0]

  it("names the sections and pages no row points at, generic headings aside", () => {
    expect(uncoveredGuideSections([row("../guide/a.md#un"), row("../guide/b.md")], guides)).toEqual(["a#deux", "b#trois", "c"])
  })

  it("leaves out what is ignored on purpose", () => {
    expect(uncoveredGuideSections([row("../guide/a.md#un"), row("../guide/b.md")], guides, new Set(["a#deux", "b#trois", "c"]))).toEqual([])
  })
})

describe("content/pages/CATALOGUE.md", () => {
  it("parses without a problem", () => {
    expect(catalogue.problems).toEqual([])
    expect(catalogue.rows.length).toBeGreaterThan(200)
  })

  it("points every row at a page, a section or a file that exists", () => {
    const sitePaths = new Set(PUBLIC_PAGES.map((p) => p.path))
    const broken = catalogue.rows.filter(({ link }) => {
      if (link.kind === "site") return !sitePaths.has(link.path) && !fs.existsSync(path.join(root, "src/app", link.path, "page.tsx"))
      if (link.kind === "repo") return !fs.existsSync(path.join(root, link.file))
      const file = `${link.slug}.md`
      if (!guideFiles.includes(file)) return true
      return link.anchor !== null && !headings(file, /^#{2,4} /).some((h) => h.anchor === link.anchor)
    }).map((r) => `ligne ${r.line} : ${r.name}`)
    expect(broken).toEqual([])
  })

  // The completeness check: a guide page or `##` section added without its row fails here.
  it("covers every guide page and section", () => {
    const guides = new Map(guideFiles.map((f) => [f.replace(/\.md$/, ""), headings(f, /^## /)]))
    const names = new Set(catalogue.rows.map((r) => r.name))
    expect(Object.values(PART_OF_ROW).filter((name) => !names.has(name))).toEqual([])
    expect(uncoveredGuideSections(catalogue.rows, guides, new Set([...IGNORED, ...Object.keys(PART_OF_ROW)]))).toEqual([])
  })
})

/** Guide pages and sections left out on purpose: indexes, and steps or angles of a feature that has its row. */
const IGNORED: ReadonlySet<string> = new Set([
  // Indexes and question pages: they point at features, they are not features.
  "README", "GUIDE_ADMIN", "GUIDE_BENEVOLE", "questions-frequentes-benevole", "questions-frequentes-organisateurs",
  // The steps of the first-event tutorial: each one is a feature with its own row.
  ...["1-ouvrir-votre-espace", "3-poser-les-postes-et-les-creneaux", "4-ouvrir-les-inscriptions", "5-publier", "6-faire-une-inscription-de-test", "7-partager-le-lien", "8-suivre-les-inscriptions"].map((a) => `creer-son-premier-evenement#${a}`),
  // A how-to of « Voir qui est inscrit », which has its row.
  "creer-un-evenement#activer-qui-est-inscrit-sur-un-evenement-qui-a-deja-des-inscrits",
])

/** Guide sections that describe one side of a feature listed under another anchor: section → the row that covers it. */
const PART_OF_ROW: Readonly<Record<string, string>> = {
  "acces-accueil-jour-j#ce-que-la-personne-voit": "Page de l'accueil",
  "creer-son-espace#en-cas-de-souci": "Demande d'espace",
  "creer-un-evenement#modifier-un-evenement": "Page blanche",
  "ecrire-aux-benevoles#messages-programmes": "Programmer un envoi",
  "exporter-et-conserver-ses-donnees#evenements-termines-depuis-plus-de-3-ans": "Durées de conservation",
  "jalons#modifier-ou-supprimer-un-jalon": "Jalons",
  "publier-un-evenement#vue-publique": "Aperçu comme un bénévole",
  "ma-page-personnelle#toutes-tes-inscriptions-aupres-de-l-organisation": "Un lien pour toute l'organisation",
  "ma-page-personnelle#qui-est-inscrit": "Voir qui est inscrit",
  "navigateurs-compatibles#quoi-faire": "Navigateurs anciens",
  "pointer-les-presences-a-l-accueil#ouvrir-votre-page": "Inviter une personne à l'accueil",
  "pointer-les-presences-a-l-accueil#quand-votre-acces-se-termine": "Fin automatique de l'accès accueil",
  "presences-et-taches#mettre-en-place": "Présences et tâches",
  "presences-et-taches#avant-de-creer-vos-postes": "Présences et tâches",
  "presences-et-taches#ce-que-cette-organisation-ne-fait-pas": "Présences et tâches",
  "presences-et-taches#essayer-sans-deranger-votre-equipe": "Présences et tâches",
  "recueillir-les-disponibilites#quand-les-disponibilites-changent-apres-la-publication": "Corriger les disponibilités d'un membre",
}

describe("« Depuis » column", () => {
  const table = (since: string) => ["## Préparer", "", "| Fonctionnalité | Ce que ça fait | Pour qui | Statut | Type | Fiche | Depuis |", "|---|---|---|---|---|---|---|", `| Absences | Une période. | Bénévole | Disponible | Inscription | [fiche](/fonctionnalites) | ${since} |`].join("\n")

  it("reads the day a feature went live, or none when the cell is empty", () => {
    expect(parseCatalogue(table("2026-12-22")).rows[0].since).toBe("2026-12-22")
    expect(parseCatalogue(table("")).rows[0].since).toBeNull()
    expect(parseCatalogue(table("")).problems).toEqual([])
  })

  it("refuses anything that is not a real day", () => {
    for (const bad of ["2026-02-30", "22.12.2026", "décembre"]) {
      const c = parseCatalogue(table(bad))
      expect(c.problems).toEqual([expect.stringContaining("« Depuis »")])
      expect(c.rows[0].since).toBeNull()
    }
  })
})
