// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { LANGUAGES_HEADER, LANGUAGE_HEADER, LANGUAGE_PARAM, LANGUAGE_SWITCH_HEADER, LOCALE_COOKIE, PAGE_LANGUAGE_HEADER, PLAIN_LANGUAGE_HEADER, isLocale } from "@/i18n/locales"
import { linkLanguage } from "@/lib/link-language"
import { englishSiteOpen } from "@/i18n/published-languages"
import { pageLanguages } from "@/i18n/page-languages"
import { isEnglishSitePath } from "@/i18n/site-paths"
import { isProbePath, probeAnswer } from "@/lib/probe-paths"
import NextAuth from "next-auth"
import { authConfig } from "./auth.config"
import { NextResponse, type NextFetchEvent, type NextRequest } from "next/server"
import type { NextAuthRequest } from "next-auth"
import { EMBED_PARAM, isEmbedMode } from "@/lib/embed"
import { ORG_HEADER, withOrgHeader } from "@/lib/org-subdomain"
import { apexRedirectUrl, orgHostApexRedirectUrl } from "@/lib/apex-redirect"
import { apexBaseUrl, configuredAppUrl, isKnownHost } from "@/lib/urls"
import { checkAdminMutation } from "@/lib/request-origin"
import { createNonce, pageSecurityHeaders } from "@/lib/security-headers"
import { isServerNotFound, NOT_FOUND_ROUTE } from "@/lib/server-not-found"
import { loadDocUnits, resolveDocSlug } from "@/lib/doc-units"
import { loadVideoCatalog } from "@/lib/video-catalog-load"
import { findBlogPost, loadBlogPosts } from "@/lib/blog"
import { findRessource, loadRessources } from "@/lib/ressources"
import { reportError } from "@/lib/report-error"
import { REQUEST_PATH_HEADER } from "@/lib/admin-next"
import { isAuthEndpoint } from "@/lib/auth-endpoints"
import { SECOND_FACTOR_PATH, secondFactorUrl } from "@/lib/second-factor-session"
import { isFrontDeskRole } from "@/lib/permissions"
import { frontDeskRedirect } from "@/lib/front-desk-pages"
import { markdownAnswer } from "@/lib/markdown-request"
import { loadLlmsSources } from "@/lib/llms-sources"
import { markdownPathForPage } from "@/lib/doc-pages"
import { absoluteUrl } from "@/lib/seo-metadata"
import { currentMaintenance, maintenanceAnswer } from "@/lib/maintenance"

const { auth } = NextAuth(authConfig)

// The lookups of the server-rendered 404 (#935), read from the files shipped in the image. A
// source that can't be read answers « exists »: the page then decides, as before.
function docSlugExists(slug: string): boolean {
  try {
    return resolveDocSlug(slug, loadDocUnits()) !== null
  } catch (error) {
    reportError("proxy-not-found-doc")(error)
    return true
  }
}

// A former slug of a unit redirects to it; only a current slug has a Markdown variant (the
// response's Link header, below), so this lookup is stricter than the 404 one.
function docUnitExists(slug: string): boolean {
  try {
    const found = resolveDocSlug(slug, loadDocUnits())
    return found !== null && "unit" in found
  } catch (error) {
    reportError("proxy-markdown-doc")(error)
    return false
  }
}

function videoExists(param: string): boolean {
  try {
    return loadVideoCatalog().some((v) => v.id === param || v.slug === param)
  } catch (error) {
    reportError("proxy-not-found-video")(error)
    return true
  }
}

function blogPostExists(slug: string): boolean {
  try {
    return findBlogPost(slug, loadBlogPosts()) !== null
  } catch (error) {
    reportError("proxy-not-found-blog")(error)
    return true
  }
}

function ressourceExists(slug: string): boolean {
  try {
    return findRessource(slug, loadRessources()) !== null
  } catch (error) {
    reportError("proxy-not-found-ressource")(error)
    return true
  }
}

// Proxy file convention (Next.js 16, formerly `middleware`): a first filter on pages from the JWT
// alone and the organization header; the authoritative checks stay server-side (auth-guard.ts).
async function handle(req: NextAuthRequest): Promise<Response> {
  const { pathname } = req.nextUrl

  // --- Bare domain to the www site (#759): one address per page for search engines. 308 keeps
  // the method and body of a POST. ---
  const host = req.headers.get("host") ?? ""
  const hostname = host.split(":")[0]
  const apexTarget = apexRedirectUrl(host, `${pathname}${req.nextUrl.search}`, apexBaseUrl())
  if (apexTarget) return NextResponse.redirect(apexTarget, 308)

  // --- The apex site's own pages on an organization's host to the www site (#933): the docs,
  // videos, legal and features pages answered on every organization's host too. ---
  // A `.md` request is handled below instead: on an organization's host, staging or an unknown
  // host it answers 404 like /llms.txt, and the apex has its own route.
  const orgHostTarget = pathname.endsWith(".md") ? null : orgHostApexRedirectUrl(host, `${pathname}${req.nextUrl.search}`, apexBaseUrl())
  if (orgHostTarget) return NextResponse.redirect(orgHostTarget, 308)

  // --- Organization header ---
  // [orgSlug].benevol.app (or ?org= without an org subdomain) → x-org-slug for pages and API
  // routes; a value sent by the client is always dropped first (#541).
  const requestHeaders = withOrgHeader(req.headers, host, req.nextUrl.searchParams.get("org"))
  // The admin page's own address, for the super admin's switch to an event's organization
  // (auth-guard.ts, superAdminEventOrgSwitch); never the client's value.
  requestHeaders.delete(REQUEST_PATH_HEADER)
  // The language of the page or the route, for everything the request writes (#1981), and those its
  // association offers; never the client's values.
  const chosen = req.cookies.get(LOCALE_COOKIE)?.value
  const orgSlug = requestHeaders.get(ORG_HEADER)
  const asked = req.nextUrl.searchParams.get(LANGUAGE_PARAM)
  const { language, languages, plain, switched } = pageLanguages({
    pathname,
    orgSlug,
    user: req.auth?.user,
    chosen,
    known: chosen ? null : await linkLanguage(pathname, orgSlug, req),
    page: req.headers.get(PAGE_LANGUAGE_HEADER),
    acceptLanguage: req.headers.get("accept-language"),
    asked,
    framed: isEmbedMode(req.nextUrl.searchParams.getAll(EMBED_PARAM)),
  })
  requestHeaders.set(LANGUAGES_HEADER, languages.join(","))
  requestHeaders.set(LANGUAGE_HEADER, language)
  requestHeaders.delete(LANGUAGE_SWITCH_HEADER)
  if (switched) requestHeaders.set(LANGUAGE_SWITCH_HEADER, "1")
  requestHeaders.set(PLAIN_LANGUAGE_HEADER, plain)

  // --- Script and framing policy (src/lib/security-headers.ts): a fresh nonce per request, on the
  // forwarded request too, where Next.js reads it for its own scripts (any client value replaced). ---
  const pageHeaders = pageSecurityHeaders(pathname, req.nextUrl.searchParams, { nonce: createNonce(), dev: process.env.NODE_ENV === "development" })
  for (const { key, value } of pageHeaders) if (key === "Content-Security-Policy") requestHeaders.set(key, value)

  // --- Cross-site request forgery (#1048): a state-changing call to the admin APIs must come from
  // one of this site's own pages and carry JSON (policy in src/lib/request-origin.ts). ---
  const refused = checkAdminMutation({ method: req.method, pathname, headers: req.headers, configuredAppUrl: configuredAppUrl(), nodeEnv: process.env.NODE_ENV })
  if (refused) return NextResponse.json({ error: refused.error }, { status: refused.status })

  // --- The Markdown variant of a public page (llmstxt.org): the proxy answers `/x.md` itself on
  // the apex site, and with the site's 404 on an organization's host, staging, an unknown host or
  // a page without one (src/lib/markdown-request.ts). After the origin check and before the auth
  // guards and the 404 lookups: a path with a dot is never an event slug nor an admin page. ---
  const markdown = markdownAnswer({ pathname, method: req.method, host, hasOrg: requestHeaders.has(ORG_HEADER) }, () => loadLlmsSources(true))
  if (markdown) {
    const response = markdown.status === 200
      ? new NextResponse(req.method === "HEAD" ? null : markdown.body, { status: 200, headers: markdown.headers })
      : NextResponse.rewrite(new URL(NOT_FOUND_ROUTE, req.url), { request: { headers: requestHeaders } })
    for (const { key, value } of pageHeaders) response.headers.set(key, value)
    return response
  }

  // --- Auth guards ---
  const isSuperAdminPath = pathname.startsWith("/super-admin")
  const isAdminPath = pathname.startsWith("/admin")
  const isLoginPage = pathname === "/admin/login"
  const isPublicAdminPage = pathname === "/admin/accept-invite" || pathname === "/admin/reset-password" || pathname === "/admin/forgot-password"
    || pathname === "/admin/reactivate" || pathname === "/admin/reactivate/confirm" || pathname === "/admin/keep"
  if (isAdminPath) requestHeaders.set(REQUEST_PATH_HEADER, `${pathname}${req.nextUrl.search}`)

  // --- Second factor (pentest F6): a super admin signed in with the password only reaches the
  // two-factor page and nothing else of the admin, before any role check (the role is masked in
  // such a session). The pages and API routes check it again on the server (auth-guard.ts). ---
  if (req.auth?.secondFactor?.pending && (isSuperAdminPath || isAdminPath) && !isLoginPage && !isPublicAdminPage && pathname !== SECOND_FACTOR_PATH) {
    return Response.redirect(new URL(secondFactorUrl(`${pathname}${req.nextUrl.search}`), req.url))
  }

  // --- Front desk (#1142): an account limited to one event opens its own landing page and the
  // pages that need no session, nothing else of the admin or super-admin spaces
  // (src/lib/front-desk-pages.ts). From the token as issued. The only place of the proxy with
  // this rule (src/auth.config.ts has no `authorized` callback, whose Response would skip this
  // function): it comes after the canonical-host redirects and the origin check above, and
  // answers like the role redirects just below. The pages check the role again on the server
  // (auth-guard.ts, admin layout). ---
  if (isFrontDeskRole(req.auth?.user?.role)) {
    const frontDeskTarget = frontDeskRedirect(pathname)
    if (frontDeskTarget) return Response.redirect(new URL(frontDeskTarget, req.url))
  }

  if (isSuperAdminPath) {
    if (!req.auth) {
      const loginUrl = new URL("/admin/login", req.url)
      loginUrl.searchParams.set("callbackUrl", req.url)
      return Response.redirect(loginUrl)
    }
    if (req.auth.user?.role !== "super_admin") {
      return Response.redirect(new URL("/admin", req.url))
    }
  }

  if (isAdminPath && !isLoginPage && !isPublicAdminPage && !req.auth) {
    const loginUrl = new URL("/admin/login", req.url)
    loginUrl.searchParams.set("callbackUrl", req.url)
    return Response.redirect(loginUrl)
  }

  // --- A 404 rendered on the server (#935): what is known missing here is answered by the
  // not-found page itself, whose HTML carries the page; `notFound()` during a page's render only
  // sends an empty document that the browser fills in. See src/lib/server-not-found.ts. ---
  // The public site in English (#1981) answers once the operator opens it; before, only to them.
  const englishSite = !requestHeaders.has(ORG_HEADER) && isEnglishSitePath(pathname)
  const closedToAll = englishSite && !englishSiteOpen()
  const notFound = (closedToAll && (req.auth?.user?.role !== "super_admin" || req.auth.secondFactor?.pending === true)) || isServerNotFound(pathname, { hasOrg: requestHeaders.has(ORG_HEADER), docSlugExists, videoExists, blogPostExists, ressourceExists })
  const response = notFound
    ? NextResponse.rewrite(new URL(NOT_FOUND_ROUTE, req.url), { request: { headers: requestHeaders } })
    : NextResponse.next({ request: { headers: requestHeaders } })
  if (closedToAll) response.headers.set("X-Robots-Tag", "noindex")
  // An association's page opened at its address in another language: the pages it leads to follow,
  // until the browser is closed. A choice made with the switch stays as it is.
  if (!notFound && switched && asked === language && language !== plain && !isLocale(chosen) && !pathname.startsWith("/api/")) {
    response.cookies.set(LOCALE_COOKIE, language, { path: "/", sameSite: "lax", secure: req.nextUrl.protocol === "https:" })
  }
  // Framing (#948) refused everywhere but the embeddable sign-up; scripts by nonce and hash only.
  for (const { key, value } of pageHeaders) response.headers.set(key, value)
  // The Markdown variant of a covered HTML page, announced in the response as in its metadata.
  // A page without one, a 404, an organization's host, staging and an unknown host send no header.
  if (!notFound && (req.method === "GET" || req.method === "HEAD") && !requestHeaders.has(ORG_HEADER) && isKnownHost(hostname) && !hostname.startsWith("staging.")) {
    const markdownPath = markdownPathForPage(pathname, { docUnitExists, blogPostExists, ressourceExists })
    if (markdownPath) response.headers.append("Link", `<${absoluteUrl(apexBaseUrl(), markdownPath)}>; rel="alternate"; type="text/markdown"`)
  }
  return response
}

// Typed with the event so the middleware overload of auth() is the one picked.
const withSession = auth((req: NextAuthRequest, event: NextFetchEvent) => {
  void event
  return handle(req)
})

/**
 * next-auth's own endpoints (/api/auth/…) go through without the session wrapper: they read and
 * write the session cookie themselves, and the wrapper renewed that cookie on the sign-out
 * response too, right before next-auth's deletion (the browser kept only the last one, but the
 * response carried a fresh session cookie). Nothing here needs the session on those paths.
 */
export default function proxy(req: NextRequest, event: NextFetchEvent) {
  // --- Maintenance mode (#1533), before anything else: while the platform is frozen for a restore
  // or a move, no page and no route runs, so nothing reads or writes the database. The probes of
  // the pod are answered here too (src/lib/maintenance.ts). ---
  const maintenance = currentMaintenance()
  if (maintenance) {
    const answer = maintenanceAnswer({ pathname: req.nextUrl.pathname, method: req.method }, maintenance, Date.now())
    return new NextResponse(answer.body || null, { status: answer.status, headers: answer.headers })
  }
  // --- Scanners' paths (`/.env`, `/.git/…`, `/wp-admin/…`, `/x.php`): a bare 404 before any page,
  // session or database read (src/lib/probe-paths.ts). A burst of them drained the pool once. ---
  if (isProbePath(req.nextUrl.pathname)) {
    const probe = probeAnswer(req.method)
    return new NextResponse(probe.body || null, { status: probe.status, headers: probe.headers })
  }
  if (isAuthEndpoint(req.nextUrl.pathname)) return handle(Object.assign(req, { auth: null }))
  return withSession(req, event)
}

// Every path but the Sentry tunnel, Next.js's own files and the favicon. Each exclusion is anchored
// (whole segment or end of path): an event slug such as `monitoring-…` still goes through the proxy.
// Kept a literal (Next.js reads it from the source); tested in src/lib/__tests__/proxy-matcher.test.ts.
export const config = {
  matcher: ["/((?!monitoring(?:/|$)|_next/static/|_next/image$|favicon\\.ico$).*)"],
}
