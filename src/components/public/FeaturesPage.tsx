// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import StepBoxes, { NextStepBox } from "@/components/public/StepBoxes"
import DocIcon from "@/components/DocIcon"
import { PhoneIcon, PlanningIcon, ShareIcon } from "@/components/public/StepIcons"
import { MAIN_CONTENT_ID } from "@/components/admin/SkipLink"
import DocVideoInline from "@/components/videos/DocVideoInline"
import CitationBlock from "@/components/public/CitationBlock"
import { SITE_CONTAINER_CLASS } from "@/components/public/site-container"
import { mailtoAddress } from "@/lib/features-page"
import type { FeatureStill, RenderedFeaturePart, RenderedFeaturesPage, RenderedQuestion } from "@/lib/public-content"
import type { FeatureAction } from "@/lib/features-page"
import { siteFrame } from "@/lib/site-texts"

const focusRing = "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 dark:focus-visible:outline-blue-400"
const balance = { textWrap: "balance" } as React.CSSProperties
const pretty = { textWrap: "pretty" } as React.CSSProperties

/**
 * The prose of /fonctionnalites: the documentation's reading size (16 px, lines capped at 65ch,
 * 1.75 line height), lists whose bold lead carries the benefit, links underlined. The « Bénévole ? »
 * aside is a blockquote drawn as a tinted box with a full 1 px border (never a side stripe) and
 * without quotation marks.
 */
const PROSE_BASE_CLASS = `prose prose-gray dark:prose-invert max-w-none
  prose-table:text-sm prose-td:align-top prose-th:align-bottom prose-td:hyphens-auto prose-th:hyphens-auto prose-td:wrap-anywhere prose-th:wrap-anywhere
  prose-p:text-base prose-p:leading-[1.75] prose-p:max-w-[65ch] prose-p:text-gray-700 dark:prose-p:text-gray-300
  prose-li:text-base prose-li:leading-[1.75] prose-li:max-w-[65ch] prose-li:text-gray-700 dark:prose-li:text-gray-300 prose-li:my-2
  prose-strong:text-gray-900 dark:prose-strong:text-gray-100 prose-strong:font-semibold
  prose-a:text-blue-700 dark:prose-a:text-blue-300 prose-a:underline prose-a:underline-offset-2 prose-a:hover:decoration-2 prose-a:rounded
  prose-a:focus-visible:outline prose-a:focus-visible:outline-2 prose-a:focus-visible:outline-offset-2 prose-a:focus-visible:outline-blue-700 dark:prose-a:focus-visible:outline-blue-300
  prose-code:text-sm prose-code:bg-gray-100 dark:prose-code:bg-gray-800 prose-code:px-1 prose-code:py-0.5 prose-code:rounded prose-code:font-mono prose-code:text-gray-800 dark:prose-code:text-gray-200 prose-code:before:content-none prose-code:after:content-none`

export const FEATURES_PROSE_CLASS = `${PROSE_BASE_CLASS}
  prose-blockquote:not-italic prose-blockquote:font-normal prose-blockquote:max-w-[65ch] prose-blockquote:rounded-xl prose-blockquote:border prose-blockquote:border-s prose-blockquote:border-blue-200 dark:prose-blockquote:border-blue-800
  prose-blockquote:bg-blue-50 dark:prose-blockquote:bg-blue-950 prose-blockquote:px-5 prose-blockquote:py-1 prose-blockquote:mt-8
  [&_blockquote_p]:before:content-none [&_blockquote_p]:after:content-none [&_blockquote_p]:text-gray-800 dark:[&_blockquote_p]:text-gray-200`

/**
 * The essay variant (/manifeste): a text read top to bottom, so its quotes are not boxes but the
 * plain typographic form, a 2 px neutral rule on the inline start side (border-s, so it follows the
 * reading direction) with an indent. The rule is redundant with the native <blockquote>, the
 * indent and the « » the text carries, so it needs no contrast of its own (1.4.11). Prose's own
 * italics, 4 px rule and added quotation marks are turned off. A question set alone in bold
 * (« **Et ensuite ?** ») gets room above it, so it reads as the start of the next exchange.
 */
const ESSAY_QUOTE_CLASS = `prose-blockquote:not-italic prose-blockquote:font-normal prose-blockquote:max-w-[65ch] prose-blockquote:my-6
  prose-blockquote:border-s-2 prose-blockquote:border-gray-300 dark:prose-blockquote:border-gray-600 prose-blockquote:ps-5 prose-blockquote:pe-0 prose-blockquote:py-0
  [&_blockquote_p]:before:content-none [&_blockquote_p]:after:content-none [&_blockquote_p]:text-gray-800 dark:[&_blockquote_p]:text-gray-200
  [&_p:has(>strong:only-child)]:mt-10 [&_p:has(>strong:only-child)]:mb-3`

/** The features prose with the essay's quotes instead of the tinted aside. */
export const ESSAY_PROSE_CLASS = `${PROSE_BASE_CLASS}
  ${ESSAY_QUOTE_CLASS}`

export type FeaturesPageVariant = "features" | "essay"

/** A link to the documentation (a guide page of the site), which gets a book before its words. */
function isDocLink(href: string): boolean {
  return /^(?:\/en)?\/doc(?:\/|$)/.test(href)
}

function ActionLinks({ actions, onDark = false }: { actions: FeatureAction[]; onDark?: boolean }) {
  if (actions.length === 0) return null
  return (
    <div className="mt-8 flex flex-wrap items-center gap-x-6 gap-y-4">
      {actions.map((action, i) => {
        const address = mailtoAddress(action.href)
        const primary = i === 0
        return (
          <a
            key={action.href}
            href={action.href}
            className={
              onDark
                ? primary
                  ? `inline-flex items-center gap-2 rounded-full border border-white bg-white px-6 py-3 text-base font-semibold text-blue-900 transition-colors hover:bg-blue-50 ${focusRing} focus-visible:outline-white`
                  : `inline-flex items-center rounded py-2 text-base font-medium text-white underline underline-offset-4 hover:decoration-2 ${focusRing} focus-visible:outline-white`
                : primary
                ? `inline-flex items-center gap-2 rounded-full bg-blue-700 px-6 py-3 text-base font-semibold text-white hover:bg-blue-800 dark:bg-blue-300 dark:text-gray-950 dark:hover:bg-blue-200 border border-transparent transition-colors ${focusRing}`
                : `inline-flex items-center py-2 text-base font-medium text-blue-700 dark:text-blue-300 underline underline-offset-4 hover:decoration-2 rounded ${focusRing}`
            }
          >
            {address && (
              // Visible cue that the button opens the mail app; the address is spelled out for screen readers.
              <svg aria-hidden="true" viewBox="0 0 20 20" className="h-4 w-4 shrink-0 fill-current">
                <path d="M2.5 4h15A1.5 1.5 0 0 1 19 5.5v9a1.5 1.5 0 0 1-1.5 1.5h-15A1.5 1.5 0 0 1 1 14.5v-9A1.5 1.5 0 0 1 2.5 4Zm.4 1.5L10 10.2l7.1-4.7H2.9Zm14.6 1.3-7.1 4.7a.75.75 0 0 1-.8 0L2.5 6.8v7.7h15V6.8Z" />
              </svg>
            )}
            {isDocLink(action.href) && <DocIcon className="mr-0" />}
            {action.label}
            {address && <span className="sr-only">{siteFrame("content.byEmail", { address })}</span>}
            {primary && <span aria-hidden="true">→</span>}
          </a>
        )
      })}
    </div>
  )
}

/**
 * The « En savoir plus : … » (“Find out more: …”) lines of the Markdown, which point to the documentation, get the class
 * that puts a book before the line (`doc-more`, src/app/globals.css).
 */
function markDocMore(html: string): string {
  return html.replace(/<p>(\s*(?:En savoir plus|Find out more)\b)/g, '<p class="doc-more">$1')
}

/** A block's HTML with its inline players where its video lines stand and its citations drawn by the page. */
function Parts({ parts, className = "", prose = FEATURES_PROSE_CLASS }: { parts: RenderedFeaturePart[]; className?: string; prose?: string }) {
  return (
    <div className={`${prose} ${className}`} style={pretty}>
      {parts.map((part, i) =>
        part.kind === "html" ? (
          <div key={i} dangerouslySetInnerHTML={{ __html: markDocMore(part.html) }} />
        ) : part.kind === "video" ? (
          <DocVideoInline key={i} player={part.player} />
        ) : (
          <CitationBlock key={i} {...part.citation} />
        ),
      )}
    </div>
  )
}

function Still({ still, priority = false }: { still: FeatureStill; priority?: boolean }) {
  return (
    // eslint-disable-next-line @next/next/no-img-element -- poster served by the media server (medias.benevol.app), already sized; no image optimizer on that host
    <img
      src={still.src}
      alt={still.alt}
      width={still.width}
      height={still.height}
      loading={priority ? "eager" : "lazy"}
      decoding="async"
      className={`h-auto rounded-xl border border-gray-200 dark:border-gray-700 bg-white shadow-lg ${still.height > still.width ? "mx-auto w-auto max-h-[36rem] max-w-full" : "w-full"}`}
    />
  )
}

/**
 * A FAQ section (« ### Question » in the source): each question an <h3> with its anchor, its
 * answer beside it from lg, under it below; a hairline above each question (the section's own
 * rule closes the list), all of them open (the
 * same words as the FAQPage structured data, never hidden behind a disclosure).
 */
function Questions({ faq }: { faq: RenderedQuestion[] }) {
  return (
    <div className="mt-10 border-t border-gray-200 dark:border-gray-800 divide-y divide-gray-200 dark:divide-gray-800">
      {faq.map((q) => (
        <div key={q.id} className="py-8 lg:grid lg:grid-cols-12 lg:gap-12">
          <h3 id={q.id} className="scroll-mt-6 text-xl font-semibold text-gray-900 dark:text-gray-50 break-words lg:col-span-5" style={balance}>
            {q.question}
          </h3>
          <div className={`${FEATURES_PROSE_CLASS} mt-3 lg:mt-0 lg:col-span-7 [&_p:first-child]:mt-0 [&_p:last-child]:mb-0`} style={pretty} dangerouslySetInnerHTML={{ __html: q.html }} />
        </div>
      ))}
    </div>
  )
}

/**
 * /fonctionnalites (FEATURES.md, laid out by src/lib/features-page.ts): the promise with its two
 * actions and a still of the product, the presentation video opened in place, a « Sur cette page »
 * list of every section, then each section with its benefits, a still of the matching tutorial,
 * its video and the documentation pages that say more. Server-rendered; only the inline players
 * are client components (DocVideoInline). The editorial pages (/logiciel-planning-benevoles) use
 * the same layout with their own small label above the title, and a FAQ section. Without a still or
 * a video at the top, the opening is one text column: never an empty column beside it.
 *
 * `variant="essay"` (/manifeste) is a text read from top to bottom: one centred reading column
 * for the opening and every section, no « Sur cette page » band (its headings keep their anchors),
 * sections separated by space rather than rules, the lead size on the opening's first paragraph
 * only, and quotes drawn as a plain rule on the left (ESSAY_PROSE_CLASS).
 */
type FeaturesSection = RenderedFeaturesPage["sections"][number]

/**
 * The sections of the page, one after the other, the text and its picture on alternate sides. The
 * « Démarrer » section is the page's call to action: it leaves the container and sits on a band of
 * the action blue (StartBand), so it is seen from afar. The sections before and after it each keep
 * the site container.
 */
function SectionList({ sections, sectionArt }: { sections: FeaturesSection[]; sectionArt?: (sectionId: string) => React.ReactNode }) {
  const nodes: React.ReactNode[] = []
  let run: React.ReactNode[] = []
  const flush = () => {
    if (run.length > 0) nodes.push(<div key={`run-${nodes.length}`} className={SITE_CONTAINER_CLASS}>{run}</div>)
    run = []
  }
  sections.forEach((s, index) => {
    if (s.id === "demarrer" || s.id === "getting-started") {
      flush()
      nodes.push(<StartBand key={s.id} section={s} />)
      return
    }
    const still = s.stills[0]
    // A section without a still of its own may have a drawing (SectionPictures.tsx) in the same slot.
    const art = still ? null : (sectionArt?.(s.id) ?? null)
    const hasMedia = Boolean(still) || Boolean(art)
    const flip = index % 2 === 1
    run.push(
      <section key={s.id} className="py-16 sm:py-20 border-b border-gray-100 dark:border-gray-800 last:border-b-0">
        <div className={hasMedia ? "grid gap-10 lg:grid-cols-12 lg:gap-12 lg:items-start" : ""}>
          <div className={hasMedia ? `lg:col-span-6 ${flip ? "lg:order-2 lg:col-start-7" : ""}` : ""}>
            <h2 id={s.id} className="scroll-mt-6 text-3xl font-bold tracking-tight text-gray-900 dark:text-gray-50 break-words" style={balance}>
              {s.heading}
            </h2>
            {s.faq ? (
              <Questions faq={s.faq} />
            ) : s.steps ? (
              <StepBoxes steps={s.steps.map((step, i) => ({ title: step.title.replace(/\.$/, ""), text: step.text, icon: STEP_PICTURES[i] }))}>
                <NextStepBox />
              </StepBoxes>
            ) : (
              <Parts parts={s.parts} className="mt-6" />
            )}
            <ActionLinks actions={s.actions} />
          </div>
          {hasMedia && (
            <div className={`min-w-0 lg:col-span-6 lg:mt-14 ${flip ? "lg:order-1 lg:col-start-1" : ""} ${still ? "" : "flex lg:justify-center"}`}>
              {still ? <Still still={still} /> : art}
            </div>
          )}
        </div>
      </section>,
    )
  })
  flush()
  return <>{nodes}</>
}

/** The « Démarrer » call to action, on a band of the action blue across the page: white text, a white button. */
function StartBand({ section }: { section: FeaturesSection }) {
  return (
    <section aria-labelledby={section.id} className="bg-blue-900 py-16 sm:py-20 forced-colors:border-y forced-colors:border-[CanvasText]">
      <div className={SITE_CONTAINER_CLASS}>
        <div className="max-w-3xl">
          <h2 id={section.id} className="scroll-mt-6 text-3xl font-bold tracking-tight text-white sm:text-4xl break-words" style={balance}>
            {section.heading}
          </h2>
          <Parts parts={section.parts} className="mt-6 [&_p]:text-lg [&_p]:leading-relaxed" prose="max-w-none text-blue-100 [&_a]:rounded [&_a]:text-white [&_a]:underline [&_a]:underline-offset-2 [&_a:focus-visible]:outline [&_a:focus-visible]:outline-2 [&_a:focus-visible]:outline-offset-2 [&_a:focus-visible]:outline-white [&_strong]:text-white" />
          <ActionLinks actions={section.actions} onDark />
        </div>
      </div>
    </section>
  )
}

const STEP_PICTURES = [<PlanningIcon key="planning" />, <ShareIcon key="share" />, <PhoneIcon key="phone" />]

export default function FeaturesPage({ page, eyebrow = siteFrame("content.features"), variant = "features", picture = null, sectionArt, fullList = null }: { page: RenderedFeaturesPage; eyebrow?: string; variant?: FeaturesPageVariant; picture?: React.ReactNode; /** A link under « Sur cette page » to the complete list (/fonctionnalites only): a sentence, its link text inside. */ fullList?: { lead: string; label: string; href: string } | null; sectionArt?: (sectionId: string) => React.ReactNode }) {
  if (variant === "essay") return <EssayPage page={page} eyebrow={eyebrow} />
  const { intro, sections } = page
  const heroStill = intro.stills[0]
  // The opening's text on the left; its video, under the still, on the right.
  const introText = intro.parts.filter((p) => p.kind === "html")
  const introVideos = intro.parts.filter((p) => p.kind === "video")
  const heroMedia = Boolean(heroStill) || introVideos.length > 0
  return (
    <main id={MAIN_CONTENT_ID} tabIndex={-1} className="focus:outline-none">
      {/* The opening sits on a tinted band, the same on every page of this layout; without a still or a
          video, the page's own small drawing (PagePictures.tsx), if it has one, fills the right-hand side. */}
      <div className="bg-blue-50 dark:bg-blue-950/40">
      <section className={`${SITE_CONTAINER_CLASS} pt-12 pb-16 sm:pt-16`}>
        <div className={heroMedia ? "grid gap-12 lg:grid-cols-[minmax(0,1.05fr)_minmax(0,0.95fr)] lg:items-center" : picture ? "grid gap-10 md:grid-cols-[minmax(0,1fr)_auto] md:items-center" : "max-w-3xl"}>
          <div className={heroMedia || !picture ? undefined : "max-w-3xl"}>
            {/* The small label belongs to the title: an <hgroup>, so it reads as its lead-in, not a heading of its own. */}
            <hgroup>
              <p className="text-base font-semibold text-blue-700 dark:text-blue-300">{eyebrow}</p>
              <h1 id="features-title" className="mt-3 text-4xl sm:text-5xl font-extrabold tracking-tight leading-[1.08] text-gray-900 dark:text-gray-50 break-words" style={balance}>
                {page.title}
              </h1>
            </hgroup>
            <Parts parts={introText} className="mt-6 [&_p]:text-lg sm:[&_p]:text-xl [&_p]:leading-relaxed" />
            <ActionLinks actions={intro.actions} />
          </div>
          {heroMedia ? (
            <div className="min-w-0">
              {heroStill && <Still still={heroStill} priority />}
              {introVideos.length > 0 && <Parts parts={introVideos} className="mt-4" />}
            </div>
          ) : (
            picture
          )}
        </div>
      </section>
      </div>

      <nav aria-labelledby="features-toc" className="border-y border-gray-200 dark:border-gray-800 bg-gray-50 dark:bg-gray-950">
        <div className={`${SITE_CONTAINER_CLASS} py-6`}>
          <h2 id="features-toc" className="text-base font-semibold text-gray-900 dark:text-gray-100">{siteFrame("content.onThisPage")}</h2>
          <ul className="mt-3 flex flex-wrap gap-x-6 gap-y-2">
            {sections.map((s) => (
              <li key={s.id}>
                <a href={`#${s.id}`} className={`inline-flex py-1 text-base text-blue-700 dark:text-blue-300 underline underline-offset-2 hover:decoration-2 rounded ${focusRing}`}>
                  {s.heading}
                </a>
              </li>
            ))}
          </ul>
          {fullList && (
            <p className="mt-4 text-base text-gray-700 dark:text-gray-300">
              {fullList.lead}{" "}
              <a href={fullList.href} className={`text-blue-700 dark:text-blue-300 underline underline-offset-2 hover:decoration-2 rounded ${focusRing}`}>
                {fullList.label}
              </a>
            </p>
          )}
        </div>
      </nav>

      <SectionList sections={sections} sectionArt={sectionArt} />
    </main>
  )
}

/** The essay variant of the page (see FeaturesPage): one centred column, read top to bottom. */
function EssayPage({ page, eyebrow }: { page: RenderedFeaturesPage; eyebrow: string }) {
  const { intro, sections } = page
  return (
    <main id={MAIN_CONTENT_ID} tabIndex={-1} className="focus:outline-none">
      <div className={`${SITE_CONTAINER_CLASS} pt-12 pb-20 sm:pt-16`}>
        <article className="mx-auto max-w-[65ch]">
          <hgroup>
            <p className="text-base font-semibold text-blue-700 dark:text-blue-300">{eyebrow}</p>
            <h1 id="features-title" className="mt-3 text-4xl sm:text-5xl font-extrabold tracking-tight leading-[1.08] text-gray-900 dark:text-gray-50 break-words" style={balance}>
              {page.title}
            </h1>
          </hgroup>
          {/* The lead size on the opening's first paragraph only: each html part is its own <div>. */}
          <Parts parts={intro.parts} prose={ESSAY_PROSE_CLASS} className="mt-8 [&>div:first-child>p:first-child]:text-xl [&>div:first-child>p:first-child]:leading-relaxed [&>div:first-child>p:first-child]:text-gray-800 dark:[&>div:first-child>p:first-child]:text-gray-200" />
          <ActionLinks actions={intro.actions} />
          {sections.map((s) => (
            <section key={s.id} className="mt-14">
              <h2 id={s.id} className="scroll-mt-6 text-2xl font-bold tracking-tight text-gray-900 dark:text-gray-50 break-words" style={balance}>
                {s.heading}
              </h2>
              <Parts parts={s.parts} prose={ESSAY_PROSE_CLASS} className="mt-4 [&>div:first-child>p:first-child]:mt-0" />
              <ActionLinks actions={s.actions} />
            </section>
          ))}
        </article>
      </div>
    </main>
  )
}
