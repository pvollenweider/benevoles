// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

const normalized = (text: string) => text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replace(/\be-mail\b/g, "email").replace(/[^a-z0-9]+/g, " ").trim()

function frenchSmallNumber(value: string): string {
  const n = Number(value)
  const units = ["zero", "un", "deux", "trois", "quatre", "cinq", "six", "sept", "huit", "neuf", "dix", "onze", "douze", "treize", "quatorze", "quinze", "seize"]
  if (n <= 16) return units[n]
  if (n < 20) return `dix ${units[n - 10]}`
  if (n >= 70) return value
  const tens = ["", "", "vingt", "trente", "quarante", "cinquante", "soixante"][Math.floor(n / 10)]
  return `${tens}${n % 10 === 1 ? " et" : ""}${n % 10 ? ` ${units[n % 10]}` : ""}`
}

/** Equivalent written/spoken notations used in the CSV demonstration, not a WER waiver. */
export function narrationWords(text: string): string[] {
  return text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase()
    .replace(/\be-mail\b/g, "email")
    // The unchanged demo address is spoken with « tiret »; ASR may split Montvert
    // and write the homophones « fête(s) » / « bénévole ». Normalize only this address.
    .replace(/\bfetes?-de-montvert\b|\bfetes? tiret de mont ?vert\b/g, "fetes de montvert")
    .replace(/\bbenevole? point app\b/g, "benevol point app")
    .replace(/\butf[-\s]?8\b/g, "utf huit")
    // Browser zoom levels: ASR often prints the exact spoken percentages as digits.
    .replace(/\b(100|200|400)\s*%/g, (_, value: string) => ({ "100": "cent pour cent", "200": "deux cents pour cent", "400": "quatre cents pour cent" })[value]!)
    .replace(/\+41\b/g, "plus quarante et un")
    .replace(/=\s*1\s*\+\s*1\b/g, "egal un plus un")
    // Recognition may use digits for small counts read aloud in French.
    .replace(/\b(?:[0-9]|[1-6][0-9])\b/g, frenchSmallNumber)
    .replace(/=/g, " egal ").replace(/\+/g, " plus ").replace(/@/g, " arobase ")
    .replace(/(^|[\s,])-(?=[\s,]|$)/g, "$1 moins ")
    .match(/[a-z0-9]+/g) ?? []
}

function wordDistance(a: string[], b: string[]) {
  let row = Array.from({ length: b.length + 1 }, (_, i) => i)
  for (let i = 1; i <= a.length; i++) {
    const next = [i]
    for (let j = 1; j <= b.length; j++) next[j] = Math.min(next[j - 1] + 1, row[j] + 1, row[j - 1] + Number(a[i - 1] !== b[j - 1]))
    row = next
  }
  return row[b.length]
}

/** Review substantially misplaced beginnings/endings even in a long, low-WER chapter. */
export function mismatchedNarrationEdges(expected: string, recognized: string): string[] {
  const reference = normalized(expected).split(" ").filter(Boolean)
  const heard = normalized(recognized).split(" ").filter(Boolean)
  const length = Math.min(8, reference.length)
  if (!length) return ["empty reference"]
  const tolerance = Math.floor(length * 0.375)
  return [
    ...(wordDistance(reference.slice(0, length), heard.slice(0, length)) > tolerance ? ["opening words displaced or missing"] : []),
    ...(wordDistance(reference.slice(-length), heard.slice(-length)) > tolerance ? ["ending words displaced or missing"] : []),
  ]
}

/** A small word-error rate can conceal a stage direction spoken by the TTS. */
export function unexpectedPauseInstructions(expected: string, recognized: string): string[] {
  const reference = ` ${normalized(expected)} `
  const heard = ` ${normalized(recognized)} `
  return ["un petit instant s il vous plait", "je passe", "courte pause", "short pause"]
    .filter(phrase => heard.includes(` ${phrase} `) && !reference.includes(` ${phrase} `))
}
