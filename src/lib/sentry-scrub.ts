// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import type { Breadcrumb, Event, init } from "@sentry/nextjs"

// Derived from init()'s options: @sentry/nextjs doesn't re-export these types itself.
type InitOptions = NonNullable<Parameters<typeof init>[0]>
type StreamedSpan = Parameters<NonNullable<InitOptions["beforeSendSpan"]>>[0]

/**
 * Removes secret access tokens from what is sent to Sentry. Some URLs of the
 * app carry a token that gives access to a volunteer's registration:
 *   /my/<token>, /mes-inscriptions/<token> (#1429), /waitlist/<token>/confirm,
 *   /api/public/registrations/<token>, /api/public/mes-inscriptions/<token>,
 *   /api/public/member-invite/<token>, /disponibilites/<token> and /api/public/availability/<token>
 *   (#1146), a sector leader's /leader/<token> (page and
 *   API) and ?token=<token> (invitations, password reset, account activation).
 * An error on one of these pages would otherwise attach the full URL, and the
 * token with it, to the event, its breadcrumbs and its spans. The same families are
 * kept out of the proxy's access log (k8s/ingressroute-tokens.yaml).
 */

// The organisers' calendar (#1938): /mes-inscriptions/equipe/<token>/calendar.ics, the token is the
// second segment. Applied before TOKEN_PATH, which would only blank « equipe ».
const TEAM_FEED_TOKEN_PATH = /(\/mes-inscriptions\/equipe\/)[^/?#\s"']+/g
const TOKEN_PATH = /(\/(?:my|mes-inscriptions|waitlist|member-invite|registrations|confirmations|confirmation|leader|disponibilites|availability|passation|remplacement)\/)[^/?#\s"']+/g
// « Je ne peux pas » for one shift (#1303): /ne-peux-pas/<invitation|inscription>/<token>/<shiftId>,
// the token is the second segment.
const DECLINE_TOKEN_PATH = /(\/ne-peux-pas\/[^/?#\s"']+\/)[^/?#\s"']+/g
// Also matches a bare query string, as stored in request.query_string.
const TOKEN_QUERY = /((?:^|[?&])(?:token|t)=)[^&#\s"']*/gi
// Defensive scrub (#598): an email address is personal data and must never reach Sentry, whatever
// string it ends up in — an SMTP error message that slipped past a classifier, a log line, a
// stack frame. Cheap (one regex pass over every string already going through scrubUrl).
// A match starts only where a run of address characters starts (the start of the string, or the
// character before the run, kept as $1): without that, every position of a long run was tried
// again up to the `@`, which costs quadratic time on a long request path. No lookbehind: a
// browser older than Safari 16.4 refuses to parse one, and the whole script with it (#1343).
const EMAIL_RE = /(^|[^A-Za-z0-9._%+-])[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g
// What is left of an address cut by the length cap below (« jane.doe@exa »).
const CUT_EMAIL_AT_END = /(^|[^A-Za-z0-9._%+-])[A-Za-z0-9._%+-]*@[A-Za-z0-9.-]*$/

/** Longest string kept: anything longer is cut before the patterns run (bounded work per string). */
export const SCRUB_MAX_LENGTH = 8192

export function scrubUrl(value: string): string {
  const cut = value.length > SCRUB_MAX_LENGTH
  const kept = cut ? value.slice(0, SCRUB_MAX_LENGTH) : value
  const scrubbed = kept.replace(TEAM_FEED_TOKEN_PATH, "$1[token]").replace(TOKEN_PATH, "$1[token]").replace(DECLINE_TOKEN_PATH, "$1[token]").replace(TOKEN_QUERY, "$1[token]").replace(EMAIL_RE, "$1[email]")
  return cut ? `${scrubbed.replace(CUT_EMAIL_AT_END, "$1[email]")}…` : scrubbed
}

export function scrubDeep<T>(value: T, depth = 0): T {
  if (typeof value === "string") return scrubUrl(value) as T
  if (value === null || typeof value !== "object" || depth > 6) return value
  if (Array.isArray(value)) return value.map((v) => scrubDeep(v, depth + 1)) as T
  const out: Record<string, unknown> = {}
  for (const [key, v] of Object.entries(value)) out[key] = scrubDeep(v, depth + 1)
  return out as T
}

export function scrubBreadcrumb(breadcrumb: Breadcrumb): Breadcrumb {
  return {
    ...breadcrumb,
    ...(breadcrumb.message ? { message: scrubUrl(breadcrumb.message) } : {}),
    ...(breadcrumb.data ? { data: scrubDeep(breadcrumb.data) } : {}),
  }
}

export function scrubEvent<T extends Event>(event: T): T {
  if (event.request) {
    event.request = scrubDeep(event.request)
    delete event.request.cookies
  }
  if (event.transaction) event.transaction = scrubUrl(event.transaction)
  if (event.tags) event.tags = scrubDeep(event.tags)
  if (event.breadcrumbs) event.breadcrumbs = event.breadcrumbs.map(scrubBreadcrumb)
  // The error itself: an exception's message (a failed query can quote its arguments), a captured
  // message, and the extra data and contexts attached to the event, with the same rules.
  if (event.message) event.message = scrubUrl(event.message)
  if (event.logentry) event.logentry = scrubDeep(event.logentry)
  if (event.exception?.values) {
    event.exception.values = event.exception.values.map((ex) => (ex.value ? { ...ex, value: scrubUrl(ex.value) } : ex))
  }
  if (event.extra) event.extra = scrubDeep(event.extra)
  if (event.contexts) event.contexts = scrubDeep(event.contexts)
  // Transaction events also carry spans (fetch and http calls with their URLs).
  const withSpans = event as { spans?: { description?: string; data?: Record<string, unknown> }[] }
  if (withSpans.spans) {
    withSpans.spans = withSpans.spans.map((span) => ({
      ...span,
      ...(span.description ? { description: scrubUrl(span.description) } : {}),
      ...(span.data ? { data: scrubDeep(span.data) } : {}),
    }))
  }
  return event
}

// Spans are streamed on their own since @sentry/nextjs 11 (no longer only inside transaction
// events), so they need their own pass: span name (often the URL) and attributes (url.full,
// http.target, ...).
export function scrubSpan(span: StreamedSpan): StreamedSpan {
  return { ...span, name: scrubUrl(span.name), attributes: scrubDeep(span.attributes) }
}

/**
 * Session replay travels in its own envelope, past `beforeSend` (#1042). Two hooks cover what it
 * sends besides the DOM recording: `scrubReplayFrame` (the replay integration's
 * `beforeAddRecordingEvent`) for its custom frames (breadcrumbs, navigation and fetch spans with
 * their URLs), and `scrubReplayEvent` (a `preprocessEvent` client hook) for the `urls` list of the
 * replay event. The recorder's own page address is out of their reach: replay is never started on
 * an address that carries a token (sentry-client-policy.ts).
 */
export function scrubReplayFrame<T>(frame: T): T {
  return scrubDeep(frame, 0)
}

export function scrubReplayEvent(event: Event): void {
  if (event.type !== "replay_event") return
  const replay = event as Event & { urls?: unknown }
  if (Array.isArray(replay.urls)) replay.urls = replay.urls.map((url) => (typeof url === "string" ? scrubUrl(url) : url))
  if (event.request) event.request = scrubDeep(event.request)
}

/**
 * What the SDK may collect on its own (@sentry/nextjs 11 replaced `sendDefaultPii: false` with
 * this, and every field defaults to *on*). Nothing personal: no user info, cookies, headers,
 * bodies, query strings (they can carry access tokens), DB query data or local variables.
 */
export const NO_PII_DATA_COLLECTION: NonNullable<InitOptions["dataCollection"]> = {
  userInfo: false,
  cookies: false,
  httpHeaders: false,
  httpBodies: [],
  urlQueryParams: false,
  graphQL: { document: false, variables: false },
  genAI: { inputs: false, outputs: false },
  databaseQueryData: false,
  queues: false,
  stackFrameVariables: false,
}

/**
 * Browser errors that are not this app's code, dropped before they reach Sentry (client only).
 * - iOS browsers (Firefox, Brave) inject scripts into WKWebView (app:/// origin) that throw on
 *   missing globals (__firefox__, DarkReader, window.ethereum).
 * - MetaMask and other wallet extensions auto-connect on every page and throw when their own
 *   backend is unreachable; the site has no Web3 code.
 * - Microsoft's link scanners (Outlook Safe Links / Defender) open the personal links of our
 *   emails in an embedded CefSharp browser, which rejects a promise of its own with « Object Not
 *   Found Matching Id:N, MethodName:update, ParamCount:N » (seen on /my/[token], no real user).
 * - A WebExtension (Firefox, Safari) whose content script messages a tab that is gone rejects
 *   with « Invalid call to runtime.sendMessage(). Tab not found. »; the site never calls the
 *   extension API (BENEVOLAPP, issue 160883622, on a public event page).
 * - A script injected into the page by something other than the site (an in-app browser or an
 *   extension, not identified) calls a global of its own that is missing, « Can't find variable:
 *   SCDynimacBridge » (WebKit wording), while an email field of a public event page is being
 *   filled (BENEVOLAPP, issue 164765477). The name appears nowhere in this code or its dependencies.
 * - The same kind of script reaches for the native bridge of an iOS app's embedded browser and
 *   finds none: « undefined is not an object (evaluating 'window.webkit.messageHandlers') », thrown
 *   from functions named sendDataToNative and sendPageHideMessage, on a public event page
 *   (BENEVOLAPP, issue 165241745). Neither name, nor window.webkit, appears in this code or its
 *   dependencies. denyUrls cannot catch it: the script runs in the page, so its frames carry the
 *   page's own URL (the SDK only rewrites it to app:/// afterwards).
 */
export const BROWSER_NOISE_ERRORS: RegExp[] = [
  /__firefox__/,
  /DarkReader/,
  /window\.ethereum/,
  /MetaMask/,
  /Object Not Found Matching Id:\d+, MethodName:\w+, ParamCount:\d+/,
  /Invalid call to runtime\.sendMessage\(\)/,
  /SCDynimacBridge/,
  /window\.webkit\.messageHandlers/,
]

// « Event `Event` (type=error) captured as promise rejection »: what the SDK reports when a promise
// is rejected with a DOM Event instead of an Error (BENEVOLAPP-P). Seen from headless clients
// probing unknown subdomains, where a resource load failed; it has no stack and no app frame, so
// there is nothing to fix or even locate.
const DOM_EVENT_REJECTION = /^Event `\w*Event` \(type=[\w-]+\) captured as promise rejection$/

/** An unhandled rejection whose reason is a DOM Event without any stack (client only). */
export function isStacklessDomEventRejection(event: Event): boolean {
  const exceptions = event.exception?.values ?? []
  if (exceptions.length === 0) return false
  return exceptions.every(
    (ex) =>
      DOM_EVENT_REJECTION.test(ex.value ?? "") &&
      (ex.mechanism?.type ?? "").includes("onunhandledrejection") &&
      !ex.stacktrace?.frames?.length,
  )
}

// What browsers say when a fetch never got an answer: Safari « Load failed », Chrome « Failed to
// fetch », Firefox « NetworkError when attempting to fetch resource. ». Seen when a tab opened
// before a deploy asks for a file of the previous build, or the network drops; Next reloads the
// page itself. With no stack there is no code of ours to point at. Shared with the recovery page
// (src/lib/global-error-recovery.ts) so the two never disagree on what a network failure is.
export const NETWORK_FAILURE = /^(?:Load failed|Failed to fetch|NetworkError when attempting to fetch resource\.?)$/

/** An unhandled rejection that is only a browser network failure, without any stack (client only). */
export function isStacklessNetworkRejection(event: Event): boolean {
  const exceptions = event.exception?.values ?? []
  if (exceptions.length === 0) return false
  return exceptions.every(
    (ex) =>
      ex.type === "TypeError" &&
      NETWORK_FAILURE.test(ex.value ?? "") &&
      (ex.mechanism?.type ?? "").includes("onunhandledrejection") &&
      !ex.stacktrace?.frames?.length,
  )
}

// What a browser says when the script policy (CSP without 'unsafe-eval') refuses to evaluate a
// string. Chromium (V8 throws an EvalError): « Evaluating a string as JavaScript violates the
// following Content Security Policy directive because 'unsafe-eval' is not an allowed source of
// script: … » (seen in production). WebKit (Safari): « Refused to evaluate a string as JavaScript
// because 'unsafe-eval' or 'trusted-types-eval' is not an allowed source of script … » (message
// built in WebKit's ContentSecurityPolicyDirectiveList.cpp). Chromium's console line starts with the
// same « Refused to evaluate a string as JavaScript because ». Firefox's wording is not covered:
// it could not be sourced, so its events stay visible.
const EVAL_REFUSED_BY_POLICY =
  /^(?:Evaluating a string as JavaScript violates the following Content Security Policy directive because 'unsafe-eval'|Refused to evaluate a string as JavaScript because 'unsafe-eval')/

// A frame that cannot be a script of the app: no file, « <anonymous> » (code built by eval or
// new Function in a script injected into the page) or a browser extension. Anything else, in
// particular /_next/static/… (« app:///_next/… » once Sentry rewrote it), counts as the app's.
const FOREIGN_FRAME = /^(?:<anonymous>|(?:chrome|moz|safari|safari-web)-extension:)/

/**
 * A string evaluation refused by the script policy, with no frame in the app (client only): a
 * script injected by the visitor's software (extension, in-app browser, translation or security
 * tool) that the policy rightly refused (« injFunc » on a public event page). The app has no
 * eval() or new Function(), so there is nothing to fix. A single frame in the app keeps the event:
 * the app or a dependency would have evaluated a string, which must stay visible. With no stack at
 * all the event cannot be located, so it is dropped, as the stackless predicates above do.
 */
export function isInjectedEvalRefusal(event: Event): boolean {
  const exceptions = event.exception?.values ?? []
  if (exceptions.length === 0) return false
  return exceptions.every(
    (ex) =>
      EVAL_REFUSED_BY_POLICY.test(ex.value ?? "") &&
      (ex.stacktrace?.frames ?? []).every((frame) => !frame.filename || FOREIGN_FRAME.test(frame.filename)),
  )
}

/**
 * Firefox's wording when the body of a response stops arriving while it is read: the same
 * interrupted page stream, seen in production right after a sign-in redirected to the dashboard
 * (Sentry issue 164148668, no stack, handled by the framework). Dropped only without any stack
 * frame: with one, the event could point at code of ours and stays visible.
 */
const FIREFOX_INTERRUPTED_BODY = "Error in input stream"

/**
 * « Connection closed. » raised by the React Server Components client when the stream of a page
 * ends before all its data arrived: the connection dropped, the laptop went to sleep, the tab was
 * closed or the navigation was interrupted. The server-side equivalents are already ignored
 * (sentry.server.config.ts, « The destination stream closed early » and « aborted »). Unlike the
 * network rejections above, the event does carry a stack, but the stack says nothing about the
 * app's own code. Only the exact value, with type `Error`, is dropped, and only when every
 * exception matches; another message that merely contains the words (a WebSocket, a retry),
 * another type, and an event without exception stay visible.
 */
export function isInterruptedPageStream(event: Event): boolean {
  const exceptions = event.exception?.values ?? []
  if (exceptions.length === 0) return false
  return exceptions.every(
    (ex) =>
      (ex.type === "Error" && ex.value === "Connection closed.") ||
      (ex.type === "TypeError" && ex.value === FIREFOX_INTERRUPTED_BODY && !ex.stacktrace?.frames?.length),
  )
}

// The functions of a script that an embedded browser adds to the page to report form activity to
// its host application through a message bridge. Neither name appears in this code or its
// dependencies.
const INJECTED_BRIDGE_FUNCTION = /^(?:dispatchToBridge|sendPostMessage)$/

/**
 * « InvalidAccessError: The object does not support the operation or argument. » (WebKit wording)
 * rejected by postMessage inside a script injected into the page, while the sign-up form of a
 * public event page is filled and sent: once on the email field, once on the submit button
 * (BENEVOLAPP, issue 166184977, an unhandled rejection: postMessage, dispatchToBridge,
 * sendPostMessage, logSubmitButtonClicked). The script runs in the page, so its frames carry the
 * page's own URL and denyUrls cannot catch it, and the message is too general to be ignored by
 * text: a real InvalidAccessError of the app must stay visible. Dropped only when every exception
 * is an InvalidAccessError whose stack names one of the bridge functions and has no frame in the
 * app's scripts (/_next/).
 */
export function isInjectedBridgePostMessage(event: Event): boolean {
  const exceptions = event.exception?.values ?? []
  if (exceptions.length === 0) return false
  return exceptions.every((ex) => {
    const frames = ex.stacktrace?.frames ?? []
    return (
      ex.type === "InvalidAccessError" &&
      frames.some((frame) => INJECTED_BRIDGE_FUNCTION.test(frame.function ?? "")) &&
      frames.every((frame) => !(frame.filename ?? "").includes("/_next/"))
    )
  })
}

/** Client `beforeSend`: drops browser noise that `ignoreErrors` cannot express, then scrubs. */
export function beforeSendClient<T extends Event>(event: T): T | null {
  if (isStacklessDomEventRejection(event) || isStacklessNetworkRejection(event) || isInjectedEvalRefusal(event) || isInterruptedPageStream(event) || isInjectedBridgePostMessage(event)) return null
  return scrubEvent(event)
}
