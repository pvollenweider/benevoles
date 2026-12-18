import fs from "node:fs"
import path from "node:path"
import { PUBLIC_PAGES } from "../doc-pages"
import { loadBlogPosts } from "../blog"
import { loadDocUnits } from "../doc-units"
import { loadRessources } from "../ressources"
import { parseChangelog } from "../changelog"
import type { LlmsSources } from "../llms-txt"

/** The real public sources of the repository, for the tests of the public MCP connector. */
export const BASE = "https://www.benevol.app"
const read = (file: string) => fs.readFileSync(path.join(process.cwd(), file), "utf-8")

export const mcpTestSources = (): LlmsSources => ({
  base: BASE,
  summary: "Le planning des bénévoles.",
  features: read("content/pages/FEATURES.md"),
  citer: read("content/pages/CITER.md"),
  units: loadDocUnits(),
  repositoryUrl: "https://github.com/pvollenweider/benevoles",
  pages: PUBLIC_PAGES.flatMap((p) => (p.source && p.path !== "/nouveautes" ? [{ path: p.path, markdown: read(p.source) }] : [])),
  faq: read("content/pages/FAQ-ACCUEIL.md"),
  releases: parseChangelog(read("CHANGELOG.md")),
  posts: loadBlogPosts(),
  ressources: loadRessources(),
})
