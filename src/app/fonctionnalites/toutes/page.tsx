// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import type { Metadata } from "next"
import Link from "next/link"
import JsonLd from "@/components/public/JsonLd"
import CatalogueExplorer from "@/components/public/CatalogueExplorer"
import { MAIN_CONTENT_ID } from "@/components/admin/SkipLink"
import { SITE_CONTAINER_CLASS } from "@/components/public/site-container"
import { publicPageMetadata } from "@/lib/doc-pages"
import { loadDocLastmod } from "@/lib/doc-lastmod-load"
import { loadCatalogueView } from "@/lib/feature-catalogue-load"
import { NEW_FEATURE_DAYS } from "@/lib/feature-catalogue-view"
import { catalogueLead } from "@/lib/feature-catalogue-view"
import { publicPageJsonLd } from "@/lib/structured-data"
import { apexBaseUrl } from "@/lib/urls"

const PATH = "/fonctionnalites/toutes"

// Rendered per request, like /fonctionnalites: the Markdown sources are read from the running
// container (Dockerfile), not at build time.
export const dynamic = "force-dynamic"

export function generateMetadata(): Metadata {
  return publicPageMetadata(PATH, apexBaseUrl())
}

/**
 * /fonctionnalites/toutes: every feature, one row each, rendered from content/pages/CATALOGUE.md
 * (the only copy of the list, src/lib/feature-catalogue.ts). Inside the site frame of
 * /fonctionnalites (its layout): header, navigation and footer are the site's. The total is a
 * sentence, never a block of figures (DESIGN.md).
 */
export default function Page() {
  const view = loadCatalogueView()
  return (
    <main id={MAIN_CONTENT_ID} tabIndex={-1} className="focus:outline-none">
      <JsonLd data={publicPageJsonLd(PATH, apexBaseUrl(), [], loadDocLastmod())} />
      <div className={`${SITE_CONTAINER_CLASS} pb-8 pt-12 sm:pt-16`}>
        <h1 className="text-4xl font-extrabold leading-[1.08] tracking-tight text-gray-900 dark:text-gray-50 sm:text-5xl" style={{ textWrap: "balance" }}>
          Toutes les fonctionnalités
        </h1>
        <p className="mt-4 max-w-[65ch] text-lg leading-relaxed text-gray-700 dark:text-gray-300">{catalogueLead(view.rows)}</p>
        <p className="mt-3 max-w-[65ch] text-base leading-relaxed text-gray-700 dark:text-gray-300">
          <strong className="font-semibold text-gray-900 dark:text-gray-100">Disponible</strong>&nbsp;: actif dès l&apos;ouverture de l&apos;espace.{" "}
          <strong className="font-semibold text-gray-900 dark:text-gray-100">Option</strong>&nbsp;: sans effet tant que vous ne l&apos;avez pas réglé, pour un créneau, un poste, un événement ou l&apos;organisation.{" "}
          <strong className="font-semibold text-gray-900 dark:text-gray-100">Bêta</strong>&nbsp;: à l&apos;essai, ouvert par un propriétaire dans les paramètres.{" "}
          <strong className="font-semibold text-gray-900 dark:text-gray-100">Nouveau</strong>&nbsp;: mis en ligne il y a moins de {NEW_FEATURE_DAYS}&nbsp;jours. Pour une présentation par besoins, voir{" "}
          <Link href="/fonctionnalites" className="rounded text-blue-700 underline underline-offset-2 hover:decoration-2 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 dark:text-blue-300 dark:focus-visible:outline-blue-400">
            Fonctionnalités
          </Link>
          .
        </p>
      </div>
      <CatalogueExplorer view={view} />
    </main>
  )
}
