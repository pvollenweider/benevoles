// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { describe, it, expect } from "vitest"
import { parse, TYPE, type MessageFormatElement } from "@formatjs/icu-messageformat-parser"
import { globSync } from "node:fs"
import { communicationActivity, communicationViews } from "../domains/communication"
import { emailsActivity } from "../domains/emails"
import { eventsActivity, eventsViews } from "../domains/events"
import { personalActivity } from "../domains/personal"
import { planningActivity, planningViews } from "../domains/planning"
import { publicActivity } from "../domains/public"
import { registrationsActivity, registrationsViews } from "../domains/registrations"
import { sharedActivity } from "../domains/shared"
import { signupActivity } from "../domains/signup"
import { siteViews } from "../domains/site"
import { activityChanges, messagesFor, organiserViews } from "../messages"

/** « Activité » (#2049): a course or a workshop, whose texts never speak of volunteering. */

const flat = (o: object, path = ""): [string, string][] =>
  Object.entries(o).flatMap(([k, v]) => (typeof v === "string" ? [[`${path}${k}`, v] as [string, string]] : flat(v, `${path}${k}.`)))

const NOT_FOR_AN_ACTIVITY = /bénévol|volontaire|mission|(?<!\p{L})postes?(?!\p{L})|engagement|coup de main|besoin de toi|cherche (encore )?du monde|un grand (merci|m e r c i)|grosse bise|merci d'avance|dépann/iu

/** The texts an activity never shows. Each entry must still match a text: a stale one fails. */
const NEVER_SHOWN: Record<string, string> = {
  "notFound.": "the page not found, which belongs to no event",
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
  "maintenance.picture.": "the picture of the whole service's page, whatever the event",
  "cancelDeadline.refused.": "answer of the API: the pages say withdrawal.failure instead",
}

/** The same on the organisers' screens of one event, domain by domain as they get their words (#1981). */
const ORGANISER_NEVER_SHOWN: Record<string, string> = {
  "messageVariables.audiences.": "the message library, in the settings: common to all events",
  "places.": "places of the missions, for the workload limits, hidden for an activity",
  "shiftEditor.place.": "places of the missions, hidden for an activity",
  "shiftEditor.options.mealHint": "« Repas sur le pouce », hidden for an activity",
  "posteSettings.meal.": "« Repas sur le pouce », hidden for an activity",
  "posteSettings.tasks.": "tasks, hidden for an activity",
  "workloadAnswers.": "workload limits, hidden for an activity",
  "logNames.actors.volunteer": "the log has one vocabulary for every event",
  "logValues.scope.": "kept in the log, word for word since before activities",
  "logValues.workload.": "workload limits, hidden for an activity",
  "proposalAnswers.preflight.nobody_eligible": "a proposal needs the workload protection, which an activity does not have",
  "proposalAnswers.config.preferAndAvoid": "the form refuses it first, in the event's words",
  "planningAnswers.shift.roleRequired": "the form refuses it first, in the event's words",
  "planningAnswers.leader.choose": "a request the form never sends",
  "callReplacements.": "replacement calls, hidden for an activity",
  "dayOf.note": "notes between teams, hidden for an activity",
  "writeMessage.audience.noteGone": "a note between teams sent by email, hidden for an activity",
  "writeMessage.draft.note": "a note between teams sent by email, hidden for an activity",
  "writeMessage.noteSubject.poste": "a note between teams sent by email, hidden for an activity",
  "manualAdd.fields.outsideHint": "« Hors bénévolat », hidden for an activity",
  "registrationList.row.selectOutside": "« Hors bénévolat », hidden for an activity",
  "registrationList.bulk.": "« Hors bénévolat », hidden for an activity",
  "registrationList.actions.": "« Hors bénévolat », hidden for an activity",
  "registrationList.said.outside": "« Hors bénévolat », hidden for an activity",
  "assistantAnswers.": "said to the assistant too, which has one vocabulary for every event",
  "assistantReview.event.cancel": "the page of an event that does not exist yet",
  "attendanceExport.outside": "« Hors bénévolat », hidden for an activity",
  "printSheets.attendance.outside": "« Hors bénévolat », hidden for an activity",
  "documents.summary.value": "the estimated value of the volunteer hours, hidden for an activity",
  "eventActions.kind.choices.": "the choice between the two kinds",
  "eventConfirmations.eventKind.": "the choice between the two kinds",
  "eventForm.teamNotes.": "notes between teams, hidden for an activity",
  "eventForm.replacements.": "replacement calls, hidden for an activity",
  "eventList.": "the list of all the events",
  "newEvent.template.": "the page of an event that does not exist yet",
  "eventLogEntries.actions.registration.marked_outside_volunteering": "« Hors bénévolat », hidden for an activity",
  "eventLogEntries.actions.registration.counted_as_volunteering": "« Hors bénévolat », hidden for an activity",
  "eventLogEntries.fields.outsideVolunteering": "« Hors bénévolat », hidden for an activity",
  "eventLogEntries.actions.postetasks.": "tasks, hidden for an activity",
  "eventLogEntries.fields.posteTasks": "tasks, hidden for an activity",
  "eventLogEntries.actions.teamnote.": "notes between teams, hidden for an activity",
  "eventLogEntries.values.kind.benevolat": "the name of the other kind",
  "eventLogEntries.values.swapReason.workload_": "workload limits, hidden for an activity",
  "workloadProtection.": "workload limits, hidden for an activity",
  "emailLog.kinds.": "the organisation's own page, for all its events",
  "sendBatches.kinds.": "the organisation's own page, for all its events",
}
const organiserDomains = { communication: [communicationViews, communicationActivity], events: [eventsViews, eventsActivity], planning: [planningViews, planningActivity], registrations: [registrationsViews, registrationsActivity] } as const
const ofOneEvent = Object.assign({}, ...Object.values(organiserDomains).map(([views]) => views)) as object
const ORGANISER_WORDS = /bénévol|volontaire|mission|(?<!\p{L})postes?(?!\p{L})/iu
/** The words of a sentence, without the names of its values: « {poste} ». */
const words = (text: string) => text.replace(/\{\w+/g, "")

const forOrganisers = (key: string) => key.split(".")[0] in organiserViews

/** The public site presents the service, whose word is « bénévoles ». */
const ofTheSite = (key: string) => key.split(".")[0] in siteViews
const people = (texts: [string, string][]) => new Map(texts.filter(([key]) => !forOrganisers(key) && !ofTheSite(key)))
const usual = people(flat(messagesFor("fr")))
const activity = people(flat(messagesFor("fr", "activite")))
const changes = flat(activityChanges)
const allUsual = new Map(flat(messagesFor("fr")))
const allActivity = new Map(flat(messagesFor("fr", "activite")))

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
    expect(changes.filter(([key, text]) => !allUsual.has(key) || allUsual.get(key) === text)).toEqual([])
    expect([...allActivity.keys()]).toEqual([...allUsual.keys()])
  })
  it("use the values and tags the page already gives", () => {
    // Given with the pages of an activity: « Préviens directement {association} ».
    const added: Record<string, string[]> = { "withdrawal.failure.started": ["team"], "withdrawal.failure.deadline": ["team"], "invitationEmails.member.lead": ["organizationName"] }
    for (const [key, text] of changes) {
      const known = names(allUsual.get(key)!)
      expect([...names(text)].filter((name) => !known.has(name)), key).toEqual(added[key] ?? [])
    }
  })
  it("keep every other text, and leave volunteering untouched", () => {
    const changed = new Set(changes.map(([key]) => key))
    expect([...allActivity].filter(([key, text]) => !changed.has(key) && text !== allUsual.get(key))).toEqual([])
    for (const [key, text] of changes) expect(allActivity.get(key), key).toBe(text)
    expect(messagesFor("fr", "benevolat")).toBe(messagesFor("fr"))
    expect(usual.get("registrationEmails.confirmed.thanks")).toContain("Un grand M E R C I")
  })
  it("are marked whole in the pseudo-language", () => {
    expect(messagesFor("fr-x-pseudo", "activite").signupFields.visibility.anonymous).toBe("[Personne anonyme]")
  })
})

describe("the organisers' screens of an activity", () => {
  it("never speak of volunteers, missions or postes, except in what an activity never shows", () => {
    const exceptions = Object.keys(ORGANISER_NEVER_SHOWN)
    const wrong = [...allActivity].filter(([key, text]) => key.split(".")[0] in ofOneEvent && ORGANISER_WORDS.test(words(text))).map(([key]) => key)
    expect(wrong.filter((key) => !exceptions.some((e) => key.startsWith(e)))).toEqual([])
    expect(exceptions.filter((e) => !wrong.some((key) => key.startsWith(e)))).toEqual([])
  })
  it("agree with « activité » and « personne »", () => {
    const masculine = /(?:\b(?:un|du|au|ce|cet|aucun|tout) (?:activité|personne)\b)|activité(?: «\u00a0\{\w+\}\u00a0»)? est (?:réservé|attribué|archivé|créé)(?!e)|activités (?:réservé|souhaité|concerné)s/iu
    expect("L'activité «\u00a0{role}\u00a0» est réservé aux membres").toMatch(masculine)
    expect(changes.filter(([, text]) => masculine.test(text))).toEqual([])
  })
  it("call the people and the postes by the event's words", () => {
    const planning = messagesFor("fr", "activite")
    expect(planning.sectors.manage.postes).toBe("Gérer les activités")
    expect(messagesFor("fr").sectors.manage.postes).toBe("Gérer les postes")
    expect(planning.shiftEditor.title.newPoste).toContain("Nouvelle activité")
  })
})

describe("the files of an activity's texts", () => {
  it("have one file per view, all in the index of their domain", () => {
    const ofOrganisers = Object.fromEntries(Object.entries(organiserDomains).map(([domain, [, given]]) => [domain, given]))
    const all: Record<string, object> = { ...ofOrganisers, emails: emailsActivity, personal: personalActivity, public: publicActivity, shared: sharedActivity, signup: signupActivity }
    expect([...new Set(globSync("messages/fr/activity/*/*.json").map((f) => f.split("/")[3]))].toSorted()).toEqual(Object.keys(all).toSorted())
    for (const [domain, given] of Object.entries(all)) {
      const files = globSync(`messages/fr/activity/${domain}/*.json`).map((f) => f.split("/")[4].replace(".json", "").replace(/-(\w)/g, (_, c: string) => c.toUpperCase()))
      expect(Object.keys(given).toSorted(), domain).toEqual(files.toSorted())
    }
  })
})
