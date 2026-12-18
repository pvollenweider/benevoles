// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

/**
 * What a failed IMAP command tells, as Sentry tags (the bounce mailbox scan). imapflow raises the
 * same « Command failed » for every refusal: which command, and the server's status and code, are
 * on the error object, and the log line of `reportError` (#1042) drops them on purpose, as the
 * server's text may name a host or an address.
 *
 * Only values from a fixed alphabet leave this function: the status (NO, BAD, BYE), the response
 * code of RFC 5530 (AUTHENTICATIONFAILED, UNAVAILABLE...), the verb of the command taken from a
 * short list (never its arguments, a LOGIN carries the account), and whether the login was
 * refused. Anything else, and any error that is not from imapflow, gives no tag.
 */

const STATUSES = new Set(["NO", "BAD", "BYE"])
const CODE_RE = /^[A-Z][A-Z0-9_-]{0,39}$/
const VERBS = new Set([
  "LOGIN", "AUTHENTICATE", "CAPABILITY", "ENABLE", "ID", "NAMESPACE", "LIST", "LSUB", "STATUS",
  "CREATE", "SELECT", "EXAMINE", "SEARCH", "FETCH", "STORE", "COPY", "MOVE", "EXPUNGE", "IDLE", "NOOP", "LOGOUT",
])

/** « A7 UID SEARCH UNSEEN » gives « SEARCH »; « A7 LOGIN "(* value hidden *)" » gives « LOGIN »; an unknown verb gives « other ». */
function commandVerb(executed: unknown): string | null {
  if (typeof executed !== "string") return null
  const match = /^\S+\s+(?:UID\s+)?([A-Za-z]{2,20})\b/.exec(executed)
  if (!match) return null
  const verb = match[1].toUpperCase()
  return VERBS.has(verb) ? verb : "other"
}

export function imapErrorTags(error: unknown): Record<string, string> {
  if (!error || typeof error !== "object") return {}
  const e = error as { responseStatus?: unknown; serverResponseCode?: unknown; executedCommand?: unknown; authenticationFailed?: unknown }
  const tags: Record<string, string> = {}
  if (typeof e.responseStatus === "string" && STATUSES.has(e.responseStatus)) tags.imap_status = e.responseStatus
  if (typeof e.serverResponseCode === "string" && CODE_RE.test(e.serverResponseCode)) tags.imap_code = e.serverResponseCode
  const verb = commandVerb(e.executedCommand)
  if (verb) tags.imap_command = verb
  if (e.authenticationFailed === true) tags.imap_auth_failed = "true"
  return tags
}

/**
 * A refusal the server itself calls temporary (RFC 5530 « UNAVAILABLE »: the server cannot process
 * the command now, a password problem is « AUTHENTICATIONFAILED »), or a connection it closed (BYE).
 * The next scheduled run tries again, so one such failure alone is no incident.
 */
export function isTransientImapFailure(error: unknown): boolean {
  const tags = imapErrorTags(error)
  return tags.imap_code === "UNAVAILABLE" || tags.imap_status === "BYE"
}

