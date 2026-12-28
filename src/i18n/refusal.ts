// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

/**
 * Why a request was refused, for a converted page (#648): a code the page has its own text for, or,
 * for a refusal it does not know, the server's sentence, which is in French.
 */
export type Refusal<C extends string> = { code: C } | { french: string }

export function refusalOf<C extends string>(data: { code?: unknown; error?: unknown } | null, codes: readonly C[], fallback: C): Refusal<C> {
  const code = codes.find((c) => c === data?.code)
  if (code) return { code }
  return typeof data?.error === "string" && data.error ? { french: data.error } : { code: fallback }
}
