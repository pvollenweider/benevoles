#!/usr/bin/env node
// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

/**
 * Probes a running site the way past production regressions would have shown (#1867):
 * known pages answer 200, an unknown address answers 404 rather than a 500 (#941, #1413), and the
 * Markdown variant of a public page is served (#1452). Used after each deploy (deploy.yml) and on
 * the production image a pull request builds (ci.yml), so the same list guards both.
 *
 *   node scripts/site-probe.mjs <base URL> [--attempts N] [--delay-ms N]
 *
 * Each address is asked again until it answers what is expected or the attempts run out (a server
 * still starting, a rollout in progress). Exit 1 at the first address that never does.
 */

import { pathToFileURL } from "node:url"

/** What each probed address must answer, with the content type when it matters. */
export function siteExpectations(nonce) {
  return [
    { path: "/api/health/ready", status: 200 },
    { path: "/", status: 200 },
    { path: "/admin/login", status: 200 },
    { path: "/fonctionnalites", status: 200 },
    { path: "/fonctionnalites.md", status: 200, contentType: "text/markdown" },
    { path: "/doc/benevole", status: 200 },
    // Unknown addresses: the not-found page, never an error (#941, #1413).
    { path: `/zz-sonde-${nonce}`, status: 404 },
    { path: `/zz-sonde-${nonce}/page`, status: 404 },
  ]
}

/** Whether an answer is the expected one, and if not, why. */
export function judge(expectation, answer) {
  if (answer.status !== expectation.status) return `${answer.status} instead of ${expectation.status}`
  if (expectation.contentType && !(answer.contentType ?? "").startsWith(expectation.contentType)) {
    return `content type « ${answer.contentType ?? ""} » instead of ${expectation.contentType}`
  }
  return null
}

/**
 * Asks each address in turn; returns the problems (empty when the site answers as expected).
 * `fetchAnswer(url)` resolves to `{ status, contentType }`, status 0 when nothing answered.
 *
 * @param {string} base
 * @param {{
 *   fetchAnswer: (url: string) => Promise<{ status: number, contentType: string | null }>,
 *   attempts?: number, delayMs?: number, nonce?: string,
 *   log?: (line: string) => void, sleep?: (ms: number) => Promise<void>,
 * }} options
 * @returns {Promise<string[]>}
 */
export async function probeSite(base, { fetchAnswer, attempts = 6, delayMs = 10_000, nonce = Date.now().toString(36), log = () => {}, sleep }) {
  const wait = sleep ?? ((ms) => new Promise((resolve) => setTimeout(resolve, ms)))
  const root = base.replace(/\/+$/, "")
  for (const expectation of siteExpectations(nonce)) {
    const url = `${root}${expectation.path}`
    let problem = null
    for (let attempt = 1; attempt <= attempts; attempt++) {
      problem = judge(expectation, await fetchAnswer(url))
      if (!problem) break
      if (attempt < attempts) await wait(delayMs)
    }
    log(`${problem ? "✗" : "✓"} ${expectation.path}${problem ? ` — ${problem}` : ""}`)
    if (problem) return [`${expectation.path}: ${problem}`]
  }
  return []
}

async function fetchAnswer(url) {
  try {
    const res = await fetch(url, { redirect: "manual", signal: AbortSignal.timeout(15_000) })
    await res.body?.cancel()
    return { status: res.status, contentType: res.headers.get("content-type") }
  } catch {
    return { status: 0, contentType: null }
  }
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  const args = process.argv.slice(2)
  const base = args.find((a) => !a.startsWith("--"))
  const option = (name, fallback) => {
    const i = args.indexOf(name)
    return i >= 0 ? Number(args[i + 1]) : fallback
  }
  if (!base) {
    console.error("usage: node scripts/site-probe.mjs <base URL> [--attempts N] [--delay-ms N]")
    process.exit(2)
  }
  const problems = await probeSite(base, { fetchAnswer, attempts: option("--attempts", 6), delayMs: option("--delay-ms", 10_000), log: console.log })
  if (problems.length > 0) {
    console.error(`::error::${base} does not answer as expected: ${problems.join("; ")}`)
    process.exit(1)
  }
}
