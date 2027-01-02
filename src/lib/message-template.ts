// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

/**
 * Reusable message templates (#482) and their variables. A template fills the subject and the
 * message of « Écrire aux bénévoles »; the text stays editable before each send. Variables are
 * replaced per recipient when the email is built; a literal brace is written `{{` or `}}`.
 * Unknown variables, or {poste} / {créneau} without a role or shift audience, are refused before
 * sending, never sent raw. Pure.
 */
import type { InEachLanguage } from "@/i18n/locales"
import type { useTranslations } from "next-intl"
import { readerTexts } from "@/i18n/current"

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

/**
 * The same variables in each language. All are understood whatever the language of the screen: an
 * association can have templates and organisers in several languages.
 */
const SHOWN: InEachLanguage<Record<VariableName, string>> = {
  fr: { prénom: "prénom", événement: "événement", poste: "poste", créneau: "créneau" },
  en: { prénom: "first name", événement: "event", poste: "role", créneau: "shift" },
}
/** Also understood: the words of an « Activité ». */
const SYNONYMS: InEachLanguage<Record<string, VariableName>> = { fr: {}, en: { activity: "poste", session: "créneau" } }
const UNDERSTOOD: Record<string, VariableName> = Object.fromEntries([
  ...Object.values(SYNONYMS).flatMap((names) => Object.entries(names)),
  ...Object.values(SHOWN).flatMap((names) => (Object.keys(names) as VariableName[]).map((name) => [names[name], name] as const)),
])

/** The variables as the screen shows them, in its language: « {prénom} » or « {first name} ». */
export const shownVariable = (name: VariableName): string => `{${readerTexts(SHOWN)[name]}}`
/** The one shown as an example. */
export const exampleVariable = (): string => shownVariable("prénom")
export const shownVariables = (): string[] => (Object.keys(VARIABLES) as VariableName[]).map(shownVariable)

export type VariableContext = { prénom: string; événement: string; poste?: string; créneau?: string }

const TOKEN = /\{\{|\}\}|\{([^{}\n]{1,30})\}/g
const norm = (v: string) => {
  const name = v.trim().toLocaleLowerCase("fr")
  return Object.hasOwn(UNDERSTOOD, name) ? UNDERSTOOD[name] : name
}

/** Names of the variables used in a text, as written (trimmed). */
export function variablesIn(text: string): string[] {
  const out: string[] = []
  for (const m of text.matchAll(TOKEN)) if (m[1] !== undefined) out.push(m[1].trim())
  return out
}

const isKnown = (variable: string) => Object.hasOwn(VARIABLES, norm(variable))

const unknownText = (t: VariableTexts, variable: string) =>
  t("problems.unknown", { variable: `{${variable}}`, possible: shownVariables().join(", ") })

/** What is wrong with the variables of a text for this audience; empty when it can be sent. */
export function templateProblems(t: VariableTexts, text: string, audienceKind: string): string[] {
  const problems: string[] = []
  for (const v of new Set(variablesIn(text))) {
    const name = norm(v)
    if (!isKnown(v)) problems.push(unknownText(t, v))
    else if (name === "poste" && audienceKind !== "role" && audienceKind !== "shift") problems.push(t("problems.poste", { variable: shownVariable("poste") }))
    else if (name === "créneau" && audienceKind !== "shift") problems.push(t("problems.shift", { variable: shownVariable("créneau") }))
  }
  return problems
}

/** Unknown variables only, for the template editor (the audience isn't chosen yet there). */
export function unknownVariables(t: VariableTexts, text: string): string[] {
  return [...new Set(variablesIn(text))].filter((v) => !isKnown(v)).map((v) => unknownText(t, v))
}

/** A library placeholder the organiser has not replaced yet (#1414). */
const PLACEHOLDER = /\[\s*(?:à\s+compléter|to\s+fill\s+in)/i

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

/** A fact the organiser still has to fill in, in a library template (#1414). */
export const PLACEHOLDER_PART = /\[(?:à compléter|to fill in)[^\]]*\]/g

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
