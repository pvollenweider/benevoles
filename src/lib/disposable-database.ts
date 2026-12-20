// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

/**
 * Whether a DATABASE_URL may be wiped by a test suite or a seed script (#1874): one on this machine
 * (localhost, a port-forward, the CI service, Docker's host alias), or another one the person
 * running it marks as disposable with DISPOSABLE_DATABASE=1. A shell or `.env` still pointing at a
 * shared database is refused before anything is deleted. The host is read from the parsed URL, so
 * a password or a query that happens to contain « localhost » does not pass.
 */
export const LOCAL_DATABASE_HOSTS: readonly string[] = ["localhost", "127.0.0.1", "[::1]", "::1", "host.docker.internal"]

/** Why this URL must not be wiped, or null when it may be. */
export function disposableDatabaseProblem(url: string | undefined, env: Readonly<Record<string, string | undefined>> = {}): string | null {
  if (!url) return "DATABASE_URL is not set"
  let host: string
  try {
    host = new URL(url).hostname.toLowerCase()
  } catch {
    return "DATABASE_URL is not a valid URL"
  }
  if (LOCAL_DATABASE_HOSTS.includes(host)) return null
  if (env.DISPOSABLE_DATABASE === "1") return null
  return `DATABASE_URL points at « ${host} », not at this machine: set DISPOSABLE_DATABASE=1 if that database may be wiped`
}

/** Throws unless the URL may be wiped; `what` names the caller in the message. */
export function assertDisposableDatabase(what: string, url = process.env.DATABASE_URL, env: Readonly<Record<string, string | undefined>> = process.env): void {
  const problem = disposableDatabaseProblem(url, env)
  if (problem) throw new Error(`${what} refused: ${problem}`)
}
