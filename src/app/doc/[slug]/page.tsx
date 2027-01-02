import type { Metadata } from "next"
import SiteLink from "@/components/public/SiteLink"
import { notFound, permanentRedirect } from "next/navigation"
import { DOC_ROLE_INFO, docGroup, docGroupHref, docUnitMetadata, relatedDocUnits } from "@/lib/doc-units"
import { isFrench } from "@/i18n/current"
import { siteGuides } from "@/lib/guide-texts"
import { loadGuides, resolveGuide } from "@/lib/guides"
import { localHref } from "@/lib/site-texts"
import { docJumpLinks, docMenuSections, docGroupSiblings, docUnitNeighbours } from "@/lib/doc-navigation"
import { headingIdsOf, renderDocUnitParts } from "@/lib/public-content"
import { apexBaseUrl } from "@/lib/urls"
import { docUnitJsonLd } from "@/lib/structured-data"
import { loadDocLastmod } from "@/lib/doc-lastmod-load"
import JsonLd from "@/components/public/JsonLd"
import { env } from "@/lib/env"
import DocFrame from "@/components/public/DocFrame"
import DocSideMenu from "../DocSideMenu"
import FreshnessNote from "@/components/public/FreshnessNote"
import DocVideoInline from "@/components/videos/DocVideoInline"
import { docUnitHref } from "@/lib/doc-href"

// Rendered per request, like the guides (#645): the video player depends on VIDEO_MEDIA_BASE_URL,
// only set in the running container. The static pages of /doc (admin, benevole) win over this
// segment; their slugs are reserved (RESERVED_DOC_SLUGS in src/lib/doc-units.ts).
export const dynamic = "force-dynamic"

type Props = { params: Promise<{ slug: string }> }

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params
  const found = resolveGuide(slug)
  return found && "unit" in found ? docUnitMetadata(found.unit, apexBaseUrl()) : {}
}

// One style for every link the page draws itself (breadcrumb, audience, « Voir aussi »): colour,
// underline and a visible focus outline, as in the content navigation.
const linkClass = "text-blue-600 dark:text-blue-400 underline underline-offset-2 hover:decoration-2 rounded focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 dark:focus-visible:outline-blue-400"

// The previous and next unit of the group: a bordered block, the whole block is the link.
const pagerClass = "flex h-full flex-col gap-1 rounded-xl border border-gray-200 dark:border-gray-700 px-4 py-3 hover:border-blue-200 dark:hover:border-blue-800 hover:bg-gray-50 dark:hover:bg-gray-800 transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 dark:focus-visible:outline-blue-400"

// A documentation unit (#649), rendered from its own content/guide/<slug>.md (source of truth, also
// readable on GitHub): breadcrumb (its group links to the group on the /doc index), title, who it
// is for (and, on a unit for both audiences, a link to each half), content, « Voir aussi », the
// previous and next unit of its group (src/lib/doc-navigation.ts). Beside it from `lg`, the menu
// of every group (DocSideMenu); below `lg`, the other units of its group at the bottom instead.
export default async function DocUnitPage({ params }: Props) {
  const { slug } = await params
  const units = loadGuides()
  const found = resolveGuide(slug)
  if (!found) notFound()
  if ("redirectTo" in found) permanentRedirect(found.redirectTo)
  const { unit } = found
  const group = docGroup(unit.group)
  const related = relatedDocUnits(unit, units)
  // The unit's HTML, cut where its video goes: the player opens in place (DocVideoInline).
  const parts = renderDocUnitParts(unit, env.VIDEO_MEDIA_BASE_URL)
  const jumps = docJumpLinks(headingIdsOf(parts.map((part) => (part.kind === "html" ? part.html : "")).join("")))
  const { previous, next } = docUnitNeighbours(unit, units)
  const siblings = docGroupSiblings(unit, units)
  const now = new Date()

  return (
    <DocFrame menu={<DocSideMenu sections={docMenuSections(units, unit.slug)} currentSlug={unit.slug} now={now} />}>
      <JsonLd data={docUnitJsonLd(unit, apexBaseUrl(), loadDocLastmod()(unit.source))} />
      <nav aria-label={siteGuides("page.breadcrumb")} className="not-prose mb-6 text-sm text-gray-600 dark:text-gray-400">
        <ol className="flex flex-wrap items-center gap-x-2">
          <li>
            <SiteLink href={localHref("/doc")} className={linkClass}>{siteGuides("documentation")}</SiteLink>
          </li>
          <li className="flex items-center gap-x-2">
            <span aria-hidden="true">›</span>
            <SiteLink href={docGroupHref(group)} className={linkClass}>{group.title}</SiteLink>
          </li>
          <li className="flex items-center gap-x-2">
            <span aria-hidden="true">›</span>
            <span aria-current="page" className="font-medium text-gray-900 dark:text-gray-100">{unit.title}</span>
          </li>
        </ol>
      </nav>

      <h1>{unit.title}</h1>
      <FreshnessNote dates={unit.freshness} subject="Fiche" now={now} className="not-prose" />

      <p>
        {siteGuides("page.audience")}
        {unit.roles.map((role, i) => (
          <span key={role}>
            {i > 0 && ", "}
            {siteGuides.rich("page.audienceGuide", {
              role: DOC_ROLE_INFO[role].label,
              guide: DOC_ROLE_INFO[role].guideTitle,
              link: (text) => <SiteLink href={DOC_ROLE_INFO[role].path} className={linkClass}>{text}</SiteLink>,
            })}
          </span>
        ))}
      </p>
      {jumps.length > 0 && (
        <ul aria-label={siteGuides("page.sections")} className="not-prose flex flex-wrap gap-x-6 gap-y-2 text-base">
          {jumps.map((jump) => (
            <li key={jump.href}>
              <a href={jump.href} className={linkClass}>
                {jump.label}
              </a>
            </li>
          ))}
        </ul>
      )}

      {!isFrench() && /!\[/.test(unit.body) && <p>{siteGuides("page.screenshots")}</p>}

      {parts.map((part, i) =>
        part.kind === "html" ? <div key={i} dangerouslySetInnerHTML={{ __html: part.html }} /> : <DocVideoInline key={i} player={part.player} />,
      )}

      {related.length > 0 && (
        <>
          <h2>{siteGuides("page.related")}</h2>
          <ul>
            {related.map((r) => (
              <li key={r.slug}>
                <SiteLink href={docUnitHref(r.slug)} className={linkClass}>{r.title}</SiteLink>
              </li>
            ))}
          </ul>
        </>
      )}

      {(previous || next) && (
        <nav aria-label={siteGuides("page.pager")} className="not-prose mt-10 grid gap-3 sm:grid-cols-2">
          {previous && (
            <SiteLink href={docUnitHref(previous.slug)} className={pagerClass}>
              <span className="text-sm text-gray-600 dark:text-gray-400">{siteGuides("page.previous")}</span>
              <span className="font-medium text-blue-600 dark:text-blue-400 underline underline-offset-2"><span aria-hidden="true">← </span>{previous.title}</span>
            </SiteLink>
          )}
          {next && (
            <SiteLink href={docUnitHref(next.slug)} className={`${pagerClass} sm:col-start-2 sm:items-end sm:text-right`}>
              <span className="text-sm text-gray-600 dark:text-gray-400">{siteGuides("page.next")}</span>
              <span className="font-medium text-blue-600 dark:text-blue-400 underline underline-offset-2">{next.title}<span aria-hidden="true"> →</span></span>
            </SiteLink>
          )}
        </nav>
      )}

      {siblings.length > 0 && (
        <section aria-labelledby="doc-dans-ce-theme" className="lg:hidden">
          <h2 id="doc-dans-ce-theme">{siteGuides("page.theme")}</h2>
          <p>
            {siteGuides.rich("page.themeOthers", { group: group.title, link: (text) => <SiteLink href={docGroupHref(group)} className={linkClass}>{text}</SiteLink> })}
          </p>
          <ul>
            {siblings.map((s) => (
              <li key={s.slug}>
                <SiteLink href={docUnitHref(s.slug)} className={linkClass}>{s.title}</SiteLink>
              </li>
            ))}
          </ul>
        </section>
      )}
    </DocFrame>
  )
}
