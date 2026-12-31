// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

/**
 * Reusable message templates (#482) and their variables. A template fills the subject and the
 * message of « Écrire aux bénévoles »; the text stays editable before each send. Variables are
 * replaced per recipient when the email is built; a literal brace is written `{{` or `}}`.
 * Unknown variables, or {poste} / {créneau} without a role or shift audience, are refused before
 * sending, never sent raw. Pure.
 */
import type { useTranslations } from "next-intl"
import { z } from "zod"
import { OTHER_CATEGORY, TEMPLATE_CATEGORIES } from "./message-template-category"

/** The sentences of messages/fr/communication/message-variables.json. */
type VariableTexts = ReturnType<typeof useTranslations<"messageVariables">>

export const TEMPLATE_LIMIT = 100
export const TEMPLATE_NAME_MAX = 60

/** The variables as they are written in a text, each with the key of its description (`names`). */
export const VARIABLES = {
  prénom: "firstName",
  événement: "event",
  poste: "poste",
  créneau: "shift",
} as const
export type VariableName = keyof typeof VARIABLES

export type VariableContext = { prénom: string; événement: string; poste?: string; créneau?: string }

const TOKEN = /\{\{|\}\}|\{([^{}\n]{1,30})\}/g
const norm = (v: string) => v.trim().toLocaleLowerCase("fr")

/** Names of the variables used in a text, as written (trimmed). */
export function variablesIn(text: string): string[] {
  const out: string[] = []
  for (const m of text.matchAll(TOKEN)) if (m[1] !== undefined) out.push(m[1].trim())
  return out
}

const isKnown = (variable: string) => norm(variable) in VARIABLES

const unknownText = (t: VariableTexts, variable: string) =>
  t("problems.unknown", { variable: `{${variable}}`, possible: Object.keys(VARIABLES).map((k) => `{${k}}`).join(", ") })

/** What is wrong with the variables of a text for this audience; empty when it can be sent. */
export function templateProblems(t: VariableTexts, text: string, audienceKind: string): string[] {
  const problems: string[] = []
  for (const v of new Set(variablesIn(text))) {
    const name = norm(v)
    if (!isKnown(v)) problems.push(unknownText(t, v))
    else if (name === "poste" && audienceKind !== "role" && audienceKind !== "shift") problems.push(t("problems.poste", { variable: "{poste}" }))
    else if (name === "créneau" && audienceKind !== "shift") problems.push(t("problems.shift", { variable: "{créneau}" }))
  }
  return problems
}

/** Unknown variables only, for the template editor (the audience isn't chosen yet there). */
export function unknownVariables(t: VariableTexts, text: string): string[] {
  return [...new Set(variablesIn(text))].filter((v) => !isKnown(v)).map((v) => unknownText(t, v))
}

/** A library placeholder the organiser has not replaced yet (#1414). */
const PLACEHOLDER = /\[\s*à\s+compléter/i

export function hasUnfilledPlaceholder(text: string): boolean {
  return PLACEHOLDER.test(text)
}

/** Placeholder problems of a text; a sibling of templateProblems() so the library can still be validated. */
export function placeholderProblems(t: VariableTexts, text: string): string[] {
  return hasUnfilledPlaceholder(text) ? [t("problems.placeholder")] : []
}

/**
 * Everything that blocks a send (#482, #1414): unknown or misplaced variables, and a `[à compléter]`
 * left in the text. The APIs, the scheduled dispatcher and the form all use this one rule.
 */
export function sendProblems(t: VariableTexts, text: string, audienceKind: string): string[] {
  return [...templateProblems(t, text, audienceKind), ...placeholderProblems(t, text)]
}

/** Replaces the variables for one recipient (text in, text out: the email escapes it). */
export function renderVariables(text: string, ctx: VariableContext): string {
  return text.replace(TOKEN, (match, name: string | undefined) => {
    if (match === "{{") return "{"
    if (match === "}}") return "}"
    const value = ctx[norm(name ?? "") as VariableName]
    return value ?? match
  })
}

export const templateSchema = z.object({
  name: z.string().trim().min(1, "Le nom est obligatoire.").max(TEMPLATE_NAME_MAX),
  subject: z.string().trim().min(1, "L'objet est obligatoire.").max(120),
  body: z.string().trim().min(1, "Le message est obligatoire.").max(2000),
  /**
   * Library category (#1414): one of the known categories, « Autres » for a template written by
   * hand or a client that omits it. Older rows may still hold another value; writes are restricted.
   */
  category: z.enum(TEMPLATE_CATEGORIES, { error: "Choisissez une catégorie dans la liste." }).default(OTHER_CATEGORY),
})

/** A fact the organiser still has to fill in, in a library template (#1414). */
export const PLACEHOLDER_PART = /\[à compléter[^\]]*\]/g

/** Text split around the `[à compléter : …]` parts, for a React renderer that marks them. */
export type PlaceholderPart = { text: string; placeholder: boolean }

export function splitPlaceholders(text: string): PlaceholderPart[] {
  const parts: PlaceholderPart[] = []
  let last = 0
  for (const match of text.matchAll(PLACEHOLDER_PART)) {
    const index = match.index ?? 0
    if (index > last) parts.push({ text: text.slice(last, index), placeholder: false })
    parts.push({ text: match[0], placeholder: true })
    last = index + match[0].length
  }
  if (last < text.length) parts.push({ text: text.slice(last), placeholder: false })
  return parts
}
