import { eventMessages } from "@/i18n/event-messages"
import { eventKindOf } from "@/lib/event-kind"
import { registrantWordOf } from "@/lib/registrant-word"
import { orgHomeInvite, orgHomeTitle, orgHomeWords, placesLeft } from "@/lib/share-sentences"
import Link from "next/link"
import { headers } from "next/headers"
import { notFound, redirect } from "next/navigation"
import type { Metadata, Viewport } from "next"
import { prisma } from "@/lib/prisma"
import { formatShortDate } from "@/lib/utils"
import { resolveOrgSlug } from "@/lib/resolve-org"
import Image from "next/image"
import GitHubMark from "@/components/GitHubMark"
import PublicFooter from "@/components/PublicFooter"
import SiteFooter from "@/components/public/SiteFooter"
import SiteLink from "@/components/public/SiteLink"
import SiteLanguageLink from "@/components/public/SiteLanguageLink"
import { siteHome } from "@/lib/home-texts"
import { isFrench } from "@/i18n/current"
import { localHref } from "@/lib/site-texts"
import SiteLoginButton from "@/components/public/SiteLoginButton"
import OrgLogoImage from "@/components/OrgLogoImage"
import { ORG_LOGO_SELECT, orgLogoOf, type OrgLogo } from "@/lib/org-logo"
import { apexBaseUrl, orgBaseUrl, orgPageFooterSite } from "@/lib/urls"
import { pageAddresses } from "@/lib/language-addresses"
import { orgHomeMetadata } from "@/lib/event-share"
import { orgHomeEventsWhere, orgHomeRobots } from "@/lib/event-visibility"
import { publicShifts } from "@/lib/role-assignment"
import { CONTACT_EMAIL, landingFaqSource, REPOSITORY_URL, jsonLdScript, landingJsonLd, landingMetadata } from "@/lib/landing-seo"
import { loadGuides } from "@/lib/guides"
import { landingQuickstartLink, landingStartLinks, landingVolunteerGuideLink } from "@/lib/landing-start-guides"
import LandingStartGuides from "@/components/public/LandingStartGuides"
import DocIcon from "@/components/DocIcon"
import StepBoxes, { NextStepBox } from "@/components/public/StepBoxes"
import { PhoneIcon, PlanningIcon, ShareIcon } from "@/components/public/StepIcons"
import { SITE_CONTAINER_CLASS } from "@/components/public/site-container"
import { isHostedService } from "@/lib/site"
import { withMarkdownAlternate } from "@/lib/markdown-paths"
import { SITE_NAME, seoMetadata } from "@/lib/seo-metadata"
import { isSignupOpen } from "@/lib/signup-switch"
import { env } from "@/lib/env"
import { loadHomeSignupVideo, renderFaqSource } from "@/lib/public-content"
import HomeSignupVideo from "@/components/public/HomeSignupVideo"

export const dynamic = "force-dynamic"

// The browser bar takes the hero's colour on the apex home only: organisation pages have their
// own header colour.
export async function generateViewport(): Promise<Viewport> {
  const rawOrgSlug = (await headers()).get("x-org-slug")
  return rawOrgSlug ? {} : { themeColor: "#1e3a8a" }
}

// Document title = the organization's public title (h1), default "Bénévoles".
// resolveOrgSlug is cached per request, so this adds no extra query.
export async function generateMetadata(): Promise<Metadata> {
  const rawOrgSlug = (await headers()).get("x-org-slug")
  // The marketing home of the apex host: its own title, description, social card and structured
  // data (src/lib/landing-seo.ts), canonical on the apex.
  if (!rawOrgSlug) return isHostedService() ? landingMetadata(apexBaseUrl()) : instanceHomeMetadata(apexBaseUrl())
  const resolved = await resolveOrgSlug(rawOrgSlug)
  if (!resolved || resolved.redirectUrl) return {}
  // The organisation's page shared in a message or found in a search (#564 for its events), kept
  // out of search engines while it shows no event.
  const shownEvents = await prisma.event.count({ where: { ...orgHomeEventsWhere(), organizationId: resolved.org.id } })
  return orgHomeMetadata(
      { name: resolved.org.name, title: resolved.org.publicTitle?.trim() || orgHomeTitle(registrantWordOf(resolved.org.registrantWord), resolved.org.eventKindDefault), registrantWord: resolved.org.registrantWord, eventKindDefault: resolved.org.eventKindDefault },
      { ...await pageAddresses(`${orgBaseUrl(resolved.org.slug)}/`), imageUrl: `${apexBaseUrl()}/og-image.png` },
      orgHomeRobots(shownEvents),
    )
}

export default async function HomePage() {
  const rawOrgSlug = (await headers()).get("x-org-slug")

  let orgSlug = rawOrgSlug
  let orgName: string | null = null
  let orgTitle = orgHomeTitle("benevole")
  let orgInvite = orgHomeInvite()
  let orgKind: string | null = null
  let orgLogo: OrgLogo | null = null
  if (rawOrgSlug) {
    const resolved = await resolveOrgSlug(rawOrgSlug)
    // An unknown organisation's subdomain (a typo, a deleted or never created organisation) is a
    // real 404, not a copy of the marketing home that search engines would index (#759).
    if (!resolved) notFound()
    else if (resolved.redirectUrl) redirect(resolved.redirectUrl)
    else {
      orgSlug = resolved.org.slug
      orgName = resolved.org.name
      orgTitle = resolved.org.publicTitle?.trim() || orgHomeTitle(registrantWordOf(resolved.org.registrantWord), resolved.org.eventKindDefault)
      orgInvite = orgHomeInvite(resolved.org.eventKindDefault)
      orgKind = resolved.org.eventKindDefault
      // The organization's logo (#300): its metadata only, the image comes from its own URL.
      const logo = await prisma.organizationLogo.findUnique({ where: { organizationId: resolved.org.id }, ...ORG_LOGO_SELECT })
      orgLogo = orgLogoOf(resolved.org.id, logo)
    }
  }

  // No org context → the hosted service's marketing landing page, or this instance's own home (#760).
  if (!orgSlug) return isHostedService() ? <LandingPage /> : await InstanceHome()

  // Hide events that are already over: they would show "N places à pourvoir".
  const events = await prisma.event.findMany({
    where: {
      ...orgHomeEventsWhere(),
      organization: { slug: orgSlug },
    },
    include: {
      organization: { select: { slug: true, name: true } },
      shifts: {
        where: { status: { not: "cancelled" } },
        include: { registrations: { where: { status: "active" }, select: { id: true } } },
      },
    },
    orderBy: { startDate: "asc" },
  })

  const { footer } = await eventMessages(eventKindOf(orgKind))

  const enriched = events.map((event) => {
    // Roles assigned by the organisation only (#1145) are not counted: no total reveals them.
    const shifts = publicShifts(event.shifts)
    const totalCapacity = shifts.reduce((s, sh) => s + sh.capacity, 0)
    const totalRegistered = shifts.reduce((s, sh) => s + sh.registrations.length, 0)
    return { ...event, totalCapacity, totalRegistered, spotsLeft: totalCapacity - totalRegistered }
  })

  return (
    <>
    <main className="flex-1 bg-gray-50">
      <header className="bg-white border-b border-gray-200 px-4 py-5">
        <div className="max-w-2xl mx-auto flex flex-wrap items-center gap-x-4 gap-y-3">
          {/* Decorative when the name is written beside it (above the title, or as the title itself). */}
          {orgLogo && orgName && (
            <OrgLogoImage logo={orgLogo} organizationName={orgName} nameShownBeside maxWidth={128} maxHeight={56} />
          )}
          <div className="min-w-0 basis-60 grow">
            {orgName && orgName !== orgTitle && <p className="text-sm text-gray-600 break-words">{orgName}</p>}
            <h1 className="text-2xl font-bold text-gray-900 break-words">{orgTitle}</h1>
            <p className="text-gray-500 text-sm mt-1">{orgInvite}</p>
          </div>
        </div>
      </header>

      <div className="max-w-2xl mx-auto px-4 py-8">
        {enriched.length === 0 ? (
          <div className="text-center py-16 text-gray-500">
            <p className="text-lg">{orgHomeWords("noEvent")}</p>
            <p className="text-sm mt-2">{orgHomeWords("comeBack")}</p>
          </div>
        ) : (
          <div className="space-y-4">
            {enriched.map((event) => (
              <Link
                key={event.id}
                href={`/${event.slug}`}
                className="block bg-white rounded-2xl border border-gray-200 p-5 hover:border-blue-300 hover:shadow-sm transition-all"
              >
                <h2 className="text-lg font-semibold text-gray-900">{event.title}</h2>
                <p className="text-sm text-gray-500 mt-1">
                  {formatShortDate(event.startDate)}
                  {event.endDate.toDateString() !== event.startDate.toDateString() &&
                    ` — ${formatShortDate(event.endDate)}`}
                </p>
                {event.location && (
                  <p className="text-sm text-gray-500 mt-1">📍 {event.location}</p>
                )}
                <div className="mt-4 flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    {event.spotsLeft > 0 ? (
                      <span className="inline-flex items-center px-2.5 py-1 rounded-full text-xs font-medium bg-green-100 text-green-700">
                        {placesLeft(event.spotsLeft, event.kind)}
                      </span>
                    ) : (
                      <span className="inline-flex items-center px-2.5 py-1 rounded-full text-xs font-medium bg-blue-100 text-blue-700">
                        {orgHomeWords("full")}
                      </span>
                    )}
                  </div>
                  <span className="text-blue-600 text-sm font-medium">{orgHomeWords("seeShifts", event.kind)} →</span>
                </div>
              </Link>
            ))}
          </div>
        )}
      </div>
    </main>
    {/* After </main>: a footer inside main loses its contentinfo role. */}
    <div className="px-4"><PublicFooter site={orgPageFooterSite()} texts={footer} /></div>
    </>
  )
}

// ── Apex home ────────────────────────────────────────────────────────────────
// Everything stated here is shipped (FEATURES.md is the full list, linked below) or stated by the
// legal pages (free, hosted in France, no tracking cookie). The FAQ text comes from
// FAQ-ACCUEIL.md (#951), which also feeds the FAQPage structured data.

const focusRing = "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2"

const STEP_ICONS = [<PlanningIcon key="planning" />, <ShareIcon key="share" />, <PhoneIcon key="phone" />]

/** Made on each reading: the texts follow the language of the page. */
const steps = () => (["plan", "share", "choose"] as const).map((step) => ({ title: siteHome(`steps.${step}.title`), text: siteHome(`steps.${step}.text`) }))

/** A screen of the application, in the language of the page. */
const capture = (name: string) => `/doc-img/${isFrench() ? "" : "en/"}${name}.png`

const benefits = () =>
  ([["staffing", "admin-staffing"], ["messages", "admin-message"], ["print", "admin-print"]] as const).map(([benefit, image]) => ({
    title: siteHome(`benefits.${benefit}.title`),
    text: siteHome(`benefits.${benefit}.text`),
    image: capture(image),
    alt: siteHome(`benefits.${benefit}.image`),
  }))

/** The home of an instance that is not the hosted service (#760): its marketing describes that service, with the home's Markdown variant. */
function instanceHomeMetadata(base: string): Metadata {
  return withMarkdownAlternate(
    seoMetadata({
      base,
      path: "/",
      title: siteHome("instance.metaTitle"),
      description: siteHome("instance.metaDescription", { site: SITE_NAME }),
      type: "website",
      imageAlt: SITE_NAME,
    }),
    base,
    "/",
  )
}

async function InstanceHome() {
  const links = [
    { href: "/admin/login", label: siteHome("instance.organisers") },
    // The configuration and the operator's switch (#810), as on the sign-up page.
    ...((await isSignupOpen()) ? [{ href: "/inscription", label: siteHome("instance.request") }] : []),
    { href: "/fonctionnalites", label: siteHome("instance.features") },
    { href: "/doc", label: siteHome("instance.documentation") },
  ]
  return (
    <>
      <main className={`${SITE_CONTAINER_CLASS} flex-1 py-16`}>
        <h1 className="text-3xl sm:text-4xl font-bold text-gray-900">{SITE_NAME}</h1>
        <p className="mt-4 max-w-[65ch] text-lg text-gray-700 leading-relaxed">
          {siteHome("instance.text")}
        </p>
        <ul className="mt-8 flex flex-wrap gap-3">
          {links.map((l) => (
            <li key={l.href}>
              <SiteLink href={localHref(l.href)} className={`inline-flex items-center min-h-11 px-5 rounded-full border border-gray-500 text-base font-medium text-gray-900 hover:bg-gray-50 ${focusRing} focus-visible:outline-blue-700`}>
                {l.label}
              </SiteLink>
            </li>
          ))}
        </ul>
      </main>
      <div className={SITE_CONTAINER_CLASS}>
        <SiteFooter />
      </div>
    </>
  )
}

function LandingPage() {
  // The documentation's entry points (#764): titles and summaries read from content/guide/.
  const units = loadGuides()
  const quickstart = landingQuickstartLink(units)
  // The phone plays the volunteer sign-up video in place (#765) when it can play here.
  const signupVideo = loadHomeSignupVideo(env.VIDEO_MEDIA_BASE_URL)
  // The FAQ (#951), from its Markdown source: the same questions and answers as its FAQPage data.
  const faq = renderFaqSource(landingFaqSource())
  const phoneStill = (
    <Image
      src={capture("public-timeline-mobile")}
      width={780}
      height={1688}
      alt={siteHome("hero.phone")}
      // The frame's inner width (300 or 340 px less its 10 px borders). The 512 px width
      // of next.config.ts `images.imageSizes` serves it to 1.75x screens (#773).
      sizes="(min-width: 1024px) 320px, 280px"
      loading="eager"
      fetchPriority="high"
      className="absolute inset-x-0 top-0 w-full h-auto"
    />
  )
  return (
    <>
    <main className="min-h-screen bg-white text-gray-900">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdScript(landingJsonLd(apexBaseUrl(), faq.map((q) => ({ question: q.question, answer: q.text })))) }} />

      {/* ── Hero ─────────────────────────────────────────────────────────── */}
      <section className="bg-blue-900 pt-16 pb-0 sm:pt-24 overflow-hidden">
        <div className={`${SITE_CONTAINER_CLASS} relative grid gap-12 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,0.85fr)] lg:items-end`}>
          <div className="pb-4 lg:pb-24">
            <h1
              className="text-4xl sm:text-5xl lg:text-6xl font-extrabold text-white leading-[1.05] tracking-tight"
              style={{ textWrap: "balance" } as React.CSSProperties}
            >
              {siteHome("hero.title")}
            </h1>
            <p className="mt-6 text-lg sm:text-xl text-blue-100 max-w-xl leading-relaxed" style={{ textWrap: "pretty" } as React.CSSProperties}>
              {/* Opens with what the product is, the /citer definition (content/pages/CITER.md): the
                  sentence search engines and AI assistants quote, under a slogan heading. */}
              {siteHome("hero.lead", { site: SITE_NAME })}
            </p>
            <p className="mt-3 text-base text-blue-200 max-w-xl leading-relaxed">
              {siteHome("hero.audience")}
            </p>
            <div className="mt-10 flex flex-wrap gap-x-6 gap-y-4 items-center">
              <SiteLink
                href={localHref("/inscription")}
                className={`inline-flex items-center gap-2 bg-white text-blue-900 text-base font-bold px-7 py-3.5 rounded-full hover:bg-blue-50 transition-colors ${focusRing} focus-visible:outline-white`}
              >
                {siteHome("hero.request")}<span aria-hidden="true"> →</span>
              </SiteLink>
              {quickstart && (
                <SiteLink
                  href={quickstart.href}
                  className={`inline-flex items-center gap-2 py-2 text-white text-base font-semibold underline underline-offset-4 decoration-blue-300 hover:decoration-white rounded ${focusRing} focus-visible:outline-white`}
                >
                  {/* Says it opens a guide: the page creates nothing by itself. */}
                  <DocIcon className="mr-0" />
                  {siteHome("hero.guide")}<span aria-hidden="true"> →</span>
                </SiteLink>
              )}
              <a
                href={REPOSITORY_URL}
                target="_blank"
                rel="noopener noreferrer"
                className={`inline-flex items-center gap-2 py-2 text-white text-base font-medium underline-offset-4 hover:underline rounded ${focusRing} focus-visible:outline-white`}
              >
                <GitHubMark className="w-5 h-5" />
                {siteHome("hero.code")}
                <span className="sr-only">{siteHome("hero.newTab")}</span>
              </a>
            </div>
            <p className="mt-8 text-sm text-blue-200">
              {siteHome("hero.free")} <span aria-hidden="true">·</span> {siteHome("hero.openSource")} <span aria-hidden="true">·</span> {siteHome("hero.hosted")}
            </p>
          </div>

          {/* The volunteer's side, on a phone: the real sign-up page of the demo event, which plays
              the sign-up video in place when it can (#765). */}
          <div className="mx-auto w-full max-w-[300px] lg:max-w-[340px]">
            <div className="rounded-t-[2.25rem] border-[10px] border-b-0 border-gray-950 bg-gray-950 shadow-2xl">
              {signupVideo ? (
                <HomeSignupVideo video={signupVideo}>{phoneStill}</HomeSignupVideo>
              ) : (
                <div className="relative aspect-[390/700] overflow-hidden rounded-t-[1.6rem] bg-white">{phoneStill}</div>
              )}
            </div>
          </div>
          {/* « Se connecter » (#1668): the way back for an organiser, drawn in the hero's top right corner
              (the page has no header) but last in the page: the sign-up button stays the first link
              of the hero (e2e/home-doc-links.spec.ts, #810). */}
          <div className="absolute right-6 -top-[3.25rem] flex items-center gap-4 sm:-top-[4.5rem]">
            <SiteLanguageLink tone={`inline-flex min-h-11 items-center rounded px-1 text-sm font-medium text-white underline underline-offset-4 hover:decoration-2 ${focusRing} focus-visible:outline-white`} />
            <SiteLoginButton tone="navy" />
          </div>
        </div>
      </section>

      {/* ── Comment ça marche ────────────────────────────────────────────── */}
      <section aria-labelledby="steps-heading" className="py-20 sm:py-24">
        <div className={SITE_CONTAINER_CLASS}>
          <h2 id="steps-heading" className="text-3xl sm:text-4xl font-bold tracking-tight" style={{ textWrap: "balance" } as React.CSSProperties}>
            {siteHome("steps.title")}
          </h2>
          <StepBoxes steps={steps().map((step, i) => ({ ...step, icon: STEP_ICONS[i] }))}>
            <NextStepBox />
          </StepBoxes>
        </div>
      </section>

      {/* ── Bien démarrer : the essential guides ──────────────────────────── */}
      {isFrench() && <LandingStartGuides links={landingStartLinks(units)} guide={landingVolunteerGuideLink()} />}

      {/* ── Ce qui change pour vous ──────────────────────────────────────── */}
      <section aria-labelledby="benefits-heading" className="bg-gray-50 border-y border-gray-200 py-20 sm:py-24">
        <div className={SITE_CONTAINER_CLASS}>
          <h2 id="benefits-heading" className="text-3xl sm:text-4xl font-bold tracking-tight max-w-2xl" style={{ textWrap: "balance" } as React.CSSProperties}>
            {siteHome("benefits.title")}
          </h2>
          <div className="mt-16 space-y-20 sm:space-y-28">
            {benefits().map((b, i) => (
              <div key={b.title} className="grid gap-8 lg:grid-cols-12 lg:gap-12 lg:items-center">
                <div className={`lg:col-span-5 ${i % 2 === 1 ? "lg:order-2 lg:col-start-8" : ""}`}>
                  <h3 className="text-2xl font-bold tracking-tight" style={{ textWrap: "balance" } as React.CSSProperties}>{b.title}</h3>
                  <p className="mt-4 max-w-[65ch] text-base sm:text-lg text-gray-600 leading-relaxed" style={{ textWrap: "pretty" } as React.CSSProperties}>{b.text}</p>
                </div>
                <div className={`lg:col-span-7 ${i % 2 === 1 ? "lg:order-1 lg:col-start-1" : ""}`}>
                  <Image
                    src={b.image}
                    width={1280}
                    height={800}
                    alt={b.alt}
                    // Its column from lg; below, the site container's width less its 24 px gutters.
                    sizes="(min-width: 1024px) 640px, calc(100vw - 3rem)"
                    className="w-full h-auto rounded-xl border border-gray-200 shadow-lg bg-white"
                  />
                </div>
              </div>
            ))}
          </div>
          <p className="mt-20 flex flex-wrap justify-center gap-x-8 gap-y-4 text-center">
            <SiteLink href={localHref("/fonctionnalites")} className={`text-lg font-semibold text-blue-700 underline underline-offset-4 hover:text-blue-900 rounded ${focusRing} focus-visible:outline-blue-700`}>
              {siteHome("benefits.features")}<span aria-hidden="true"> →</span>
            </SiteLink>
            {/* The audience pages (#872): a fête de village, a festival, a race, weekly permanences. */}
            <SiteLink href="/pour-qui" className={`text-lg font-semibold text-blue-700 underline underline-offset-4 hover:text-blue-900 rounded ${focusRing} focus-visible:outline-blue-700`}>
              {siteHome("benefits.audiences")}<span aria-hidden="true"> →</span>
            </SiteLink>
          </p>
        </div>
      </section>

      {/* ── Confiance ────────────────────────────────────────────────────── */}
      <section aria-labelledby="trust-heading" className="py-20 sm:py-24">
        <div className={SITE_CONTAINER_CLASS}>
          <h2 id="trust-heading" className="text-3xl sm:text-4xl font-bold tracking-tight" style={{ textWrap: "balance" } as React.CSSProperties}>
            {siteHome("trust.title")}
          </h2>
          <dl className="mt-12 grid gap-x-12 gap-y-10 sm:grid-cols-2">
            <div>
              <dt className="text-lg font-semibold">{siteHome("trust.free.title")}</dt>
              <dd className="mt-2 text-base text-gray-600 leading-relaxed">
                {siteHome("trust.free.text")}{" "}
                <SiteLink href={localHref("/tarifs")} className={`text-blue-700 underline underline-offset-2 hover:text-blue-900 rounded ${focusRing} focus-visible:outline-blue-700`}>
                  {siteHome("trust.free.link")}
                </SiteLink>
              </dd>
            </div>
            <div>
              <dt className="text-lg font-semibold">{siteHome("trust.privacy.title")}</dt>
              <dd className="mt-2 text-base text-gray-600 leading-relaxed">
                {siteHome("trust.privacy.text")}{" "}
                <SiteLink href={localHref("/legal/privacy")} className={`text-blue-700 underline underline-offset-2 hover:text-blue-900 rounded ${focusRing} focus-visible:outline-blue-700`}>
                  {siteHome("trust.privacy.link")}
                </SiteLink>
              </dd>
            </div>
            <div>
              <dt className="text-lg font-semibold">{siteHome("trust.data.title")}</dt>
              <dd className="mt-2 text-base text-gray-600 leading-relaxed">
                {siteHome("trust.data.text")}
              </dd>
            </div>
            <div>
              <dt className="text-lg font-semibold">{siteHome("trust.everyone.title")}</dt>
              <dd className="mt-2 text-base text-gray-600 leading-relaxed">
                {siteHome("trust.everyone.text")}{" "}
                <SiteLink href={localHref("/accessibilite")} className={`text-blue-700 underline underline-offset-2 hover:text-blue-900 rounded ${focusRing} focus-visible:outline-blue-700`}>
                  {siteHome("trust.everyone.link")}
                </SiteLink>
              </dd>
            </div>
          </dl>
        </div>
      </section>

      {/* ── FAQ (same text as the FAQPage structured data) ───────────────── */}
      <section aria-labelledby="faq-heading" className="bg-gray-50 border-t border-gray-200 py-20 sm:py-24">
        {/* The questions keep a reading measure, on the container's left edge like every heading. */}
        <div className={SITE_CONTAINER_CLASS}>
          <div className="max-w-3xl">
            <h2 id="faq-heading" className="text-3xl sm:text-4xl font-bold tracking-tight">{siteHome("faq.title")}</h2>
            <div className="mt-10 divide-y divide-gray-200 border-y border-gray-200">
              {faq.map((f) => (
                <details key={f.id} className="group">
                  <summary className={`flex cursor-pointer list-none items-center justify-between gap-4 py-5 text-lg font-semibold rounded [&::-webkit-details-marker]:hidden ${focusRing} focus-visible:outline-blue-700`}>
                    {f.question}
                    <span aria-hidden="true" className="text-2xl font-normal text-blue-700 transition-transform group-open:rotate-45 motion-reduce:transition-none">+</span>
                  </summary>
                  {/* The answer's HTML, rendered and sanitized from FAQ-ACCUEIL.md (renderFaqSource): its links underlined, with the focus outline of DESIGN.md §4. */}
                  <div
                    className={`pb-6 pr-8 text-base text-gray-600 leading-relaxed [&_p]:max-w-[70ch] [&_p+p]:mt-2 [&_a]:text-blue-700 [&_a]:underline [&_a]:underline-offset-2 [&_a:hover]:text-blue-900 [&_a]:rounded [&_a:focus-visible]:outline [&_a:focus-visible]:outline-2 [&_a:focus-visible]:outline-offset-2 [&_a:focus-visible]:outline-blue-700`}
                    dangerouslySetInnerHTML={{ __html: f.html }}
                  />
                </details>
              ))}
            </div>
          </div>
          <p className="mt-8 text-base text-gray-600 leading-relaxed">
            {siteHome("faq.more")}{" "}
            <SiteLink href="/logiciel-planning-benevoles" className={`font-semibold text-blue-700 underline underline-offset-2 hover:text-blue-900 rounded ${focusRing} focus-visible:outline-blue-700`}>
              {siteHome("faq.moreLink")}
            </SiteLink>
          </p>
        </div>
      </section>

      {/* ── CTA bas ──────────────────────────────────────────────────────── */}
      <section aria-labelledby="cta-heading" className="bg-blue-900 py-20">
        <div className={SITE_CONTAINER_CLASS}>
          <div className="max-w-2xl mx-auto text-center">
            <h2 id="cta-heading" className="text-3xl sm:text-4xl font-bold text-white tracking-tight" style={{ textWrap: "balance" } as React.CSSProperties}>
              {siteHome("cta.title")}
            </h2>
            <p className="mt-4 text-lg text-blue-100 leading-relaxed">
              {siteHome("cta.text")}
            </p>
            <SiteLink
              href={localHref("/inscription")}
              className={`mt-8 inline-flex items-center gap-2 bg-white text-blue-900 text-base font-bold px-7 py-3.5 rounded-full hover:bg-blue-50 transition-colors ${focusRing} focus-visible:outline-white`}
            >
              {siteHome("cta.request")}<span aria-hidden="true"> →</span>
            </SiteLink>
            {CONTACT_EMAIL && (
              <p className="mt-4 text-base text-blue-100">
                {siteHome("cta.question")}{" "}
                <a href={`mailto:${CONTACT_EMAIL}`} className={`text-white font-semibold underline underline-offset-4 decoration-blue-300 hover:decoration-white rounded ${focusRing} focus-visible:outline-white`}>{CONTACT_EMAIL}</a>
              </p>
            )}
          </div>
        </div>
      </section>

      {/* The `site` footer (help, sign-in, support appeal) on benevol.app's own pages only (this
          page and ContentShell), not on the org-subdomain events list above or any
          volunteer-facing page: those are seen by someone else's audience, registering for
          someone else's event, not benevol.app's own. */}
    </main>
      <div className={SITE_CONTAINER_CLASS}><SiteFooter /></div>
    </>
  )
}
