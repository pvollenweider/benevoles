// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import Link from "next/link"
import ReleaseHashRedirect from "@/components/public/ReleaseHashRedirect"
import ReleaseVersionPicker from "@/components/public/ReleaseVersionPicker"
import { neighbourVersions, releasePath } from "@/lib/changelog-versions"
import type { RenderedRelease } from "@/lib/public-content"
import { SITE_NAME } from "@/lib/seo-metadata"

/**
 * The body of /nouveautes (#757), inside ContentShell's article and its prose recipe: the page's
 * <h1>, a short introduction, the list to choose a version (ReleaseVersionPicker: a real <select> in a
 * form, which shows the chosen version at once and has its own button without a script), then ONE version: <h2 id="<version>">
 * (the anchor #762's emails link to), its date in a <time>, its intro, its sections under <h3> and
 * a link back to the list; the links to the next and the previous version; and « Toutes les
 * versions » (a <nav> named by its <h2>, one link per version, to its page). The latest version is
 * shown unless another is asked (src/lib/changelog-versions.ts). The HTML comes from CHANGELOG.md
 * through renderChangelog (src/lib/public-content.ts), sanitized there.
 */
export default function ReleaseNotes({
  release,
  allVersions,
  fullChangelogUrl,
}: {
  release: RenderedRelease | null
  allVersions: readonly { version: string; dateLabel: string }[]
  fullChangelogUrl: string
}) {
  const versions = allVersions.map((r) => r.version)
  const dateOf = (version: string) => allVersions.find((r) => r.version === version)?.dateLabel ?? ""
  const { newer, older } = release ? neighbourVersions(release.version, versions) : { newer: null, older: null }
  return (
    <>
      <h1>Nouveautés</h1>
      <p>
        Ce qui a changé dans {SITE_NAME}, version par version, la plus récente en premier. Pour découvrir l&apos;outil,
        voir les <Link href="/fonctionnalites">fonctionnalités</Link> ; pour s&apos;en servir, la{" "}
        <Link href="/doc">documentation</Link>. Les changements techniques, pour qui installe ou développe
        {SITE_NAME}, sont dans le <a href={fullChangelogUrl}>journal complet des versions sur GitHub</a>.
      </p>

      {!release ? (
        <p>Aucune version publiée pour le moment.</p>
      ) : (
        <>
          <ReleaseHashRedirect versions={versions} current={release.version} />

          <ReleaseVersionPicker key={release.version} versions={allVersions} current={release.version} />

          <section className="[overflow-wrap:anywhere]">
            <h2 id={release.version}>Version {release.version}</h2>
            <p>
              Publiée le <time dateTime={release.date}>{release.dateLabel}</time>
            </p>
            {release.introHtml && <div dangerouslySetInnerHTML={{ __html: release.introHtml }} />}
            {release.sections.map((s, i) => (
              <div key={`${i}-${s.title}`}>
                <h3>{s.title}</h3>
                <div dangerouslySetInnerHTML={{ __html: s.html }} />
              </div>
            ))}
            <p>
              <a href="#toutes-les-versions">Retour à la liste des versions</a>
            </p>
          </section>

          {(newer || older) && (
            <nav aria-label="Autres versions" className="not-prose mt-10 grid gap-4 sm:grid-cols-2">
              {older && (
                <Link
                  href={releasePath(older, versions)}
                  rel="prev"
                  className="group block rounded-xl border border-gray-200 p-4 hover:border-blue-600 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 dark:border-gray-800 dark:hover:border-blue-400 dark:focus-visible:outline-blue-400"
                >
                  <span className="block text-sm text-gray-600 dark:text-gray-400">
                    <span aria-hidden="true">← </span>Version plus ancienne<span className="sr-only"> : </span>
                  </span>
                  <span className="mt-1 block font-semibold text-gray-900 group-hover:underline underline-offset-4 dark:text-gray-100">
                    Version {older}, {dateOf(older)}
                  </span>
                </Link>
              )}
              {newer && (
                <Link
                  href={releasePath(newer, versions)}
                  rel="next"
                  className="group block rounded-xl border border-gray-200 p-4 hover:border-blue-600 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 dark:border-gray-800 dark:hover:border-blue-400 dark:focus-visible:outline-blue-400 sm:col-start-2 sm:text-right"
                >
                  <span className="block text-sm text-gray-600 dark:text-gray-400">
                    Version plus récente<span aria-hidden="true"> →</span>
                    <span className="sr-only"> : </span>
                  </span>
                  <span className="mt-1 block font-semibold text-gray-900 group-hover:underline underline-offset-4 dark:text-gray-100">
                    Version {newer}, {dateOf(newer)}
                  </span>
                </Link>
              )}
            </nav>
          )}

          <nav aria-labelledby="toutes-les-versions">
            <h2 id="toutes-les-versions">Toutes les versions</h2>
            {/* Spacing by padding, not margin: a margin is dropped at the top of the second
                column but not the first, which then started lower. */}
            <ul className="sm:columns-2 [&>li]:my-0 [&>li]:py-1">
              {allVersions.map((r) => (
                <li key={r.version} className="break-inside-avoid">
                  {r.version === release.version ? (
                    <span aria-current="page" className="font-semibold">
                      Version {r.version}
                    </span>
                  ) : (
                    <a href={releasePath(r.version, versions)}>Version {r.version}</a>
                  )}
                  , {r.dateLabel}
                </li>
              ))}
            </ul>
          </nav>
        </>
      )}
    </>
  )
}
