// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { describe, it, expect } from "vitest"
import { parse, TYPE, type MessageFormatElement } from "@formatjs/icu-messageformat-parser"
import activityChanges from "../../../messages/fr/activity.json"
import { messagesFor, organiserViews } from "../messages"

/** « Activité » (#2049): a course or a workshop, whose texts never speak of volunteering. */

const flat = (o: object, path = ""): [string, string][] =>
  Object.entries(o).flatMap(([k, v]) => (typeof v === "string" ? [[`${path}${k}`, v] as [string, string]] : flat(v, `${path}${k}.`)))

const NOT_FOR_AN_ACTIVITY = /bénévol|volontaire|mission|(?<!\p{L})postes?(?!\p{L})|engagement|coup de main|besoin de toi|cherche (encore )?du monde|un grand (merci|m e r c i)|grosse bise|merci d'avance|dépann/iu

/** The texts an activity never shows. Each entry must still match a text: a stale one fails. */
const NEVER_SHOWN: Record<string, string> = {
  "workload.": "workload limits, hidden for an activity",
  "shiftSwaps.reason.workload_": "workload limits, hidden for an activity",
  "myPage.limits.": "workload limits, hidden for an activity",
  "replacementCall.": "replacement calls, hidden for an activity",
  "replacementPool.": "« Je peux dépanner », hidden for an activity",
  "volunteerEmails.replacement.": "replacement calls, hidden for an activity",
  "teamNotes.": "notes between teams, hidden for an activity",
  "signupForm.convention.": "« convention des bénévoles », hidden for an activity",
  "handover.convention.": "« convention des bénévoles », hidden for an activity",
  "signupErrors.form.charter": "« convention des bénévoles », hidden for an activity",
  "signupErrors.refusal.charter": "« convention des bénévoles », hidden for an activity",
  "registrationState.outsideVolunteering": "volunteer hours, hidden for an activity",
  "series.outsideVolunteering": "volunteer hours, hidden for an activity",
  "orgUnavailable.leader.": "page of the leaders, not of the people who sign up",
  "seriesEmails.handover.approval.": "email to the organisers",
  "volunteerAnswers.notRecorded.roleLimit": "email for every kind of event: its wording for an activity is still to choose",
  "cancelDeadline.refused.": "answer of the API: the pages say withdrawal.failure instead",
}

/** The organisers' screens speak of volunteers for every kind of event, for now (#1981). */
const forOrganisers = (key: string) => key.split(".")[0] in organiserViews

const people = (texts: [string, string][]) => new Map(texts.filter(([key]) => !forOrganisers(key)))
const usual = people(flat(messagesFor("fr")))
const activity = people(flat(messagesFor("fr", "activite")))
const changes = flat(activityChanges)

const values = (elements: MessageFormatElement[]): string[] => elements.flatMap((e) => {
  if (e.type === TYPE.literal || e.type === TYPE.pound) return []
  if (e.type === TYPE.tag) return [`<${e.value}>`, ...values(e.children)]
  if (e.type === TYPE.select || e.type === TYPE.plural) return [e.value, ...Object.values(e.options).flatMap((o) => values(o.value))]
  return [e.value]
})
const names = (message: string) => new Set(values(parse(message)))

describe("the texts of an activity", () => {
  it("finds the words that do not fit", () => {
    for (const text of ["Bénévole anonyme", "tes missions", "Ce poste est réservé", "Merci pour ton engagement"]) expect(text).toMatch(NOT_FOR_AN_ACTIVITY)
    for (const text of ["Courrier posté", "Ton inscription", "Personne anonyme"]) expect(text).not.toMatch(NOT_FOR_AN_ACTIVITY)
  })
  it("never speak of volunteering, missions or postes, except in what an activity never shows", () => {
    const exceptions = Object.keys(NEVER_SHOWN)
    const wrong = [...activity].filter(([, text]) => NOT_FOR_AN_ACTIVITY.test(text)).map(([key]) => key)
    expect(wrong.filter((key) => !exceptions.some((e) => key.startsWith(e)))).toEqual([])
    expect(exceptions.filter((e) => !wrong.some((key) => key.startsWith(e)))).toEqual([])
  })
  it("say « bénévole » or « membre » nowhere: the organisation's word is for volunteering", () => {
    const shown = [...activity].filter(([key]) => !Object.keys(NEVER_SHOWN).some((e) => key.startsWith(e)))
    expect(shown.filter(([, text]) => /\{word, select|(?<!\p{L})membres?(?!\p{L})/u.test(text)).map(([key]) => key)).toEqual([])
  })
  it("replace existing texts only, each by another one", () => {
    expect(changes.filter(([key, text]) => !usual.has(key) || usual.get(key) === text)).toEqual([])
    expect([...activity.keys()]).toEqual([...usual.keys()])
  })
  it("use the values and tags the page already gives", () => {
    // Given with the pages of an activity: « Préviens directement {association} ».
    const added: Record<string, string[]> = { "withdrawal.failure.started": ["team"], "withdrawal.failure.deadline": ["team"], "invitationEmails.member.lead": ["organizationName"] }
    for (const [key, text] of changes) {
      const known = names(usual.get(key)!)
      expect([...names(text)].filter((name) => !known.has(name)), key).toEqual(added[key] ?? [])
    }
  })
  it("keep every other text, and leave volunteering untouched", () => {
    const changed = new Set(changes.map(([key]) => key))
    expect([...activity].filter(([key, text]) => !changed.has(key) && text !== usual.get(key))).toEqual([])
    for (const [key, text] of changes) expect(activity.get(key), key).toBe(text)
    expect(messagesFor("fr", "benevolat")).toBe(messagesFor("fr"))
    expect(usual.get("registrationEmails.confirmed.thanks")).toContain("Un grand M E R C I")
  })
  it("are marked whole in the pseudo-language", () => {
    expect(messagesFor("fr-x-pseudo", "activite").signupFields.visibility.anonymous).toBe("[Personne anonyme]")
  })
})
