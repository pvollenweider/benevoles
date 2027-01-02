// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import type { InEachLanguage } from "@/i18n/locales"
import english from "@/i18n/ready-made/en/postes.json"
import french from "@/i18n/ready-made/fr/postes.json"
import type { ColorKey } from "./roles"

/**
 * Poste families (#poste-categories): a poste is a free-text name (`Shift.roleName`), so its
 * default colour is read from the name instead of being drawn at random. Each family names a
 * `ColorKey` from the closed palette of `COLOR_OPTIONS` (all checked for WCAG AA with white
 * text); an organiser's explicit `Shift.colorKey` still wins (see `getBarClasses` /
 * `getRoleAccent`).
 *
 * Pure module, no Prisma import: client components use it too.
 *
 * Matching: lower case, accents removed, spaces collapsed. A keyword only matches at the start
 * of a word (never inside one), and a three-letter keyword or shorter must be a whole word or
 * its plural, so « bar » matches « Bar » and « Bars » but not « Barbecue », « Barbe à papa » or
 * « Barrières ». Longer keywords may carry a suffix, so « Crêpes » matches « crêpe » and
 * « Sonorisation » matches « sono ». Some keywords are whole words only: « loge » matches
 * « Loge » and « Loges », never « logement ».
 *
 * Some keywords are weak: they describe the action rather than the type of poste
 * (« Préparation », « Stand », « Service »…). A strong keyword anywhere in the name wins over a
 * weak one, even later, so « Préparation des crêpes » is Restauration; weak keywords only decide
 * when no strong keyword matches, so « Préparation » is Installation and « Stand » is Vente.
 *
 * When several families match (« Accueil / buvette », « Installation buvette »), the keyword
 * whose match starts first in the name wins. At the same start, the longest keyword wins, so
 * « Contrôle des accès » is Sécurité (not Accueil via « contrôle ») and « Courses » is
 * Logistique (not Course et sport via « course »).
 */

/** The words of each family are in src/i18n/ready-made, one file per language. */
const FAMILIES = [
  { key: "accueil", colorKey: "blue" },
  { key: "boissons", colorKey: "amber" },
  { key: "restauration", colorKey: "orange" },
  { key: "installation", colorKey: "teal" },
  { key: "demontage", colorKey: "stone" },
  { key: "securite", colorKey: "yellow" },
  { key: "secours", colorKey: "red" },
  { key: "course", colorKey: "emerald" },
  { key: "animation", colorKey: "pink" },
  { key: "vente", colorKey: "rose" },
  { key: "logistique", colorKey: "cyan" },
  { key: "image", colorKey: "violet" },
] as const satisfies readonly { key: keyof typeof french.families; colorKey: ColorKey }[]

/** `weakKeywords`: action words, only used when no strong keyword matches anywhere in the name. */
export type PosteCategory = (typeof FAMILIES)[number] & { keywords: readonly string[]; weakKeywords: readonly string[] }

const familiesIn = (words: typeof french): readonly PosteCategory[] => FAMILIES.map((family) => ({ ...family, ...words.families[family.key] }))

export const POSTE_CATEGORIES = familiesIn(french)

/**
 * A poste keeps its colour whoever looks at it: its name is read in every language, not in the
 * reader's. French first, so a name it knows never changes family.
 */
const IN_OTHER_LANGUAGES: Omit<InEachLanguage<readonly PosteCategory[]>, "fr"> = { en: familiesIn(english) }

type NameWord = { text: string; start: number }

/** Lower case, accents removed, spaces collapsed. Exported for tests and other pure helpers. */
export function normalizePosteName(name: string): string {
  return name
    .replace(/œ/gi, "oe")
    .replace(/æ/gi, "ae")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim()
}

/** The words of a normalized name, with their character offset (for the first-match rule). */
function wordsOf(normalized: string): NameWord[] {
  return [...normalized.matchAll(/[a-z0-9]+/g)].map((match) => ({ text: match[0], start: match.index ?? 0 }))
}

/** Keywords that must be a whole word (or its plural), even when longer than three letters. */
const WHOLE_WORD_KEYWORDS = new Set(["loge"])

/**
 * One keyword word against one name word: at the start of the word. A short keyword (3 letters
 * or fewer), or a keyword listed as a whole word, must be the whole word or its plural, which
 * keeps « bar » out of « barbecue » and « loge » out of « logement ».
 */
function wordMatches(nameWord: string, keywordWord: string): boolean {
  if (!nameWord.startsWith(keywordWord)) return false
  const rest = nameWord.slice(keywordWord.length)
  if (rest === "") return true
  if (WHOLE_WORD_KEYWORDS.has(keywordWord)) return rest === "s"
  if (keywordWord.length <= 3) return rest === "s" || rest === "x"
  return true
}

/** True when `keywordWords` matches consecutive name words starting at `index`. */
function phraseMatchesAt(words: readonly NameWord[], index: number, keywordWords: readonly NameWord[]): boolean {
  if (index + keywordWords.length > words.length) return false
  return keywordWords.every((keywordWord, offset) => wordMatches(words[index + offset].text, keywordWord.text))
}

type KeywordMatch = { category: PosteCategory; start: number; length: number }

/**
 * The best strong (or weak) keyword match. The first keyword encountered in the name wins; at
 * the same position, the longest keyword wins.
 */
function bestKeywordMatch(words: readonly NameWord[], families: readonly PosteCategory[], weak: boolean): KeywordMatch | null {
  let best: KeywordMatch | null = null
  for (const category of families) {
    for (const keyword of weak ? category.weakKeywords : category.keywords) {
      const keywordWords = wordsOf(normalizePosteName(keyword))
      if (keywordWords.length === 0) continue
      for (let index = 0; index < words.length; index++) {
        if (!phraseMatchesAt(words, index, keywordWords)) continue
        const candidate = {
          category,
          start: words[index].start,
          length: keywordWords.reduce((total, word) => total + word.text.length, 0),
        }
        if (!best || candidate.start < best.start || (candidate.start === best.start && candidate.length > best.length)) {
          best = candidate
        }
        break
      }
    }
  }
  return best
}

/**
 * The family of a poste name, or null when no keyword matches. The first strong keyword
 * encountered in the name wins; weak keywords only count when no strong keyword matches.
 */
export function posteCategory(name: string): PosteCategory | null {
  const normalized = normalizePosteName(name)
  if (!normalized) return null
  const words = wordsOf(normalized)
  for (const families of [POSTE_CATEGORIES, ...Object.values(IN_OTHER_LANGUAGES)]) {
    const match = bestKeywordMatch(words, families, false) ?? bestKeywordMatch(words, families, true)
    if (match) return match.category
  }
  return null
}
