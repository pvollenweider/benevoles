// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

/**
 * /nouveautes shows one version at a time: the latest at `/nouveautes`, another at
 * `/nouveautes?version=2.3.0`, chosen from a list of every version or by the links to the next and
 * the previous one. A version is a few screens long, some are a dozen, so a page of several was
 * still enormous. A link made before this, `/nouveautes#2.3.0` (the emails, the blog, llms.txt),
 * keeps working: the browser sends an anchor that is not on the page to the page of that version
 * (src/components/public/ReleaseHashRedirect.tsx). Pure: the page and its tests share this.
 */

/** The path of a version: the latest has no query, so `/nouveautes` and every link to it stay what they were. */
export function releasePath(version: string, versions: readonly string[]): string {
  return versions.length === 0 || versions[0] === version ? "/nouveautes" : `/nouveautes?version=${encodeURIComponent(version)}`
}

/**
 * The version asked by `?version=`: the latest when there is none (or it is empty), the version when
 * it exists, and null when it does not (the route answers 404). `versions` is newest first.
 */
export function parseReleaseVersion(raw: string | string[] | undefined, versions: readonly string[]): string | null {
  const value = Array.isArray(raw) ? raw[0] : raw
  if (value === undefined || value === "") return versions[0] ?? null
  return versions.includes(value) ? value : null
}

/** The version just newer and the one just older than `version`, null at either end. */
export function neighbourVersions(version: string, versions: readonly string[]): { newer: string | null; older: string | null } {
  const i = versions.indexOf(version)
  if (i < 0) return { newer: null, older: null }
  return { newer: versions[i - 1] ?? null, older: versions[i + 1] ?? null }
}
