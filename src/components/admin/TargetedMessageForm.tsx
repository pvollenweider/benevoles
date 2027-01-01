"use client"

// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { dateLanguage } from "@/lib/dates"
import { useLocale, useTranslations } from "next-intl"
import { useEffect, useEffectEvent, useId, useRef, useState } from "react"
import { flushSync } from "react-dom"
import { useRouter } from "next/navigation"
import ModalShell from "./ModalShell"
import { MESSAGE_BODY_MAX, MESSAGE_SUBJECT_MAX, recipientCountFailure, recipientCountOutcome, type Audience, type RecipientCountOutcome } from "@/lib/targeted-message"
import { sendProblems, hasUnfilledPlaceholder, shownVariables } from "@/lib/message-template"
import { categoryName, filterTemplates, groupTemplatesByCategory, TEMPLATE_SEARCH_THRESHOLD } from "@/lib/message-template-category"
import { announce } from "@/lib/announce"
import type { NoteMessage } from "@/lib/team-notes"
import RequiredMark from "@/components/RequiredMark"
import { formatScheduledFor, localNow, scheduledInstant, scheduleProblem, SCHEDULE_DELAY_MINUTES, type ScheduleProblem } from "@/lib/scheduled-message"

type Props = {
  eventId: string
  roles: string[]
  shifts: { id: string; roleName: string; name: string }[]
  /**
   * The sector choices (#1170), active sectors then « Autres postes » (value « autres »); empty
   * when the event has not adopted sectors: no sector audience is offered then.
   */
  sectors?: { value: string; label: string }[]
  initialAudience: Audience
  /** The organisation's message templates (#482), grouped by category (#1414). */
  templates?: { id: string; name: string; category: string; subject: string; body: string }[]
  /** The organisation's time zone: a scheduled send (#1019) is chosen in it. */
  timeZone?: string
  /** « Programmer l'envoi » is offered (not on an archived event). */
  canSchedule?: boolean
  /**
   * A message draft an assistant prepared (#1742, lot 4), opened from « Brouillons préparés par un
   * assistant »: its text fills the fields and its id goes with the send, which consumes it.
   * `audienceGone` explains that the shift, poste or sector it named is gone: no audience is chosen
   * then, the organiser picks one (never a silent fallback to everyone).
   */
  draft?: { id: string; clientName: string; subject: string; message: string; audienceGone: string | null }
  /** Opened from a note of the organisation to a poste (#1928): same rules as a draft, nothing to consume. */
  note?: NoteMessage
}

type DryRun = { recipients: number; pushDevices?: number; waitlistOnly?: number; declinedExcluded?: number; audience: string; preview: { subject: string; html: string } | null; addressesToVerify?: number }

/** No answer from the server (network down, request cut): shown instead of a button that does nothing. */

/**
 * Subject, message, audience; a live recipient count; a preview; then a confirmation naming the
 * number of people written to (#396). Sending goes through the outbox on the server.
 */
export default function TargetedMessageForm({ eventId, roles, shifts, sectors = [], initialAudience, templates = [], timeZone = "Europe/Zurich", canSchedule = true, draft, note }: Props) {
  const t = useTranslations("writeMessage")
  const locale = useLocale()
  const tMessage = useTranslations("targetedMessage")
  const tVariables = useTranslations("messageVariables")
  const nameOfCategory = (category: string) => categoryName(tVariables, category)
  const audienceGone = draft?.audienceGone ?? (note?.gone ? t("audience.choose") : note?.posteGone ? t("audience.noteGone", { poste: note.roleName }) : null)
  const prefill = draft ?? (note && !note.gone ? note : undefined)
  const router = useRouter()
  // « Écrire un autre message » starts from nothing: the note's notice goes.
  const [noteDone, setNoteDone] = useState(false)
  const id = useId()
  // "" only for a draft or a note whose audience is gone: no radio checked until the organiser picks one.
  const [kind, setKind] = useState<Audience["kind"] | "">(audienceGone ? "" : initialAudience.kind)
  const [roleName, setRoleName] = useState(initialAudience.kind === "role" ? initialAudience.roleName : roles[0] ?? "")
  const [shiftId, setShiftId] = useState(initialAudience.kind === "shift" ? initialAudience.shiftId : shifts[0]?.id ?? "")
  const [sectorId, setSectorId] = useState(initialAudience.kind === "sector" ? initialAudience.sectorId : sectors[0]?.value ?? "")
  const [subject, setSubject] = useState(prefill?.subject ?? "")
  const [message, setMessage] = useState(prefill?.message ?? "")
  // Sent with the message, then forgotten: the draft is consumed by the send or the scheduling.
  const [draftId, setDraftId] = useState(draft?.id)
  const draftNoticeRef = useRef<HTMLDivElement>(null)
  // The count, tagged with the audience it was made for: a stale one means « counting ».
  const [dryFor, setDryFor] = useState<{ key: string; outcome: RecipientCountOutcome<DryRun> } | null>(null)
  // « Recompter les destinataires » after a failed count (#1558): asks again for the same audience.
  const [countAttempt, setCountAttempt] = useState(0)
  const countRef = useRef<HTMLParagraphElement>(null)
  const [showPreview, setShowPreview] = useState(false)
  const [confirming, setConfirming] = useState(false)
  const [sending, setSending] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [sent, setSent] = useState<{ sent: number; audience: string; pushDevices?: number; pushRequested?: boolean; declinedExcluded?: number } | null>(null)
  // Also a push notification (#468); the email always goes.
  const [push, setPush] = useState(false)
  const [templateNotice, setTemplateNotice] = useState("")
  // Choosing a template and applying it are two steps (#482), and the replaced text can come back.
  const [templateId, setTemplateId] = useState("")
  // A search field once the list is long (#1414): names, subjects and categories, accents ignored.
  const [templateQuery, setTemplateQuery] = useState("")
  // What the search found, announced ~500 ms after typing rather than on every keystroke.
  const [searchStatus, setSearchStatus] = useState("")
  const searchTyped = useRef(false)
  // Set when the search drops the chosen template: said with the count, in one announcement.
  const selectionCleared = useRef(false)
  const [beforeTemplate, setBeforeTemplate] = useState<{ subject: string; message: string } | null>(null)
  const [attempted, setAttempted] = useState(false)
  // Bumped on every attempt so the same summary alert is announced again.
  const [attempt, setAttempt] = useState(0)
  // « Quand l'envoyer ? » (#1019): now, or on a date and time of the organisation's zone.
  const [when, setWhen] = useState<"now" | "later">("now")
  const [date, setDate] = useState("")
  const [time, setTime] = useState("")
  // A date or time refused by the server (it can pass while the dialogs are open).
  const [serverWhen, setServerWhen] = useState<ScheduleProblem | null>(null)
  const [scheduled, setScheduled] = useState<{ when: string; audience: string; recipients: number } | null>(null)
  const errorRef = useRef<HTMLParagraphElement>(null)
  const cancelRef = useRef<HTMLButtonElement>(null)
  const resultRef = useRef<HTMLHeadingElement>(null)

  const audience: Audience | null =
    kind === "" ? null : kind === "role" ? { kind, roleName } : kind === "shift" ? { kind, shiftId } : kind === "sector" ? { kind, sectorId } : { kind }
  const audienceKey = audience ? JSON.stringify(audience) : ""
  const audienceMissing = audience === null
  // Template variables and `[à compléter]` (#482, #1414) checked as the text is typed, with the same rule as the server.
  const subjectProblems = sendProblems(tVariables, subject, kind)
  const messageProblems = sendProblems(tVariables, message, kind)
  // Fields whose text itself must be corrected (variable or `[à compléter]`), for the summary.
  const subjectMissing = subject.trim().length === 0
  const messageMissing = message.trim().length === 0
  const hasProblems = subjectProblems.length > 0 || messageProblems.length > 0
  // Every field to fix (missing or with a problem), in the order the focus goes: one list for the
  // alert and the focus, so they never disagree.
  const subjectToFix = subjectMissing || subjectProblems.length > 0
  const messageToFix = messageMissing || messageProblems.length > 0
  const fieldsToFix = [audienceMissing && t("fix.audience"), subjectToFix && t("fix.subject"), messageToFix && t("fix.message")].filter(Boolean).join(", ")
  const later = when === "later"
  // Checked with the same rule as the server, only once « Programmer l'envoi » is chosen (the
  // clock is read on the client then, never during the first render).
  const whenProblem: ScheduleProblem | null = later ? (serverWhen ?? scheduleProblem(tMessage, { date, time }, timeZone, new Date())) : null
  const dateProblem = attempted && whenProblem?.field === "date" ? whenProblem.message : null
  const timeProblem = attempted && whenProblem?.field === "time" ? whenProblem.message : null
  const whenLabel = later && !whenProblem ? `${formatScheduledFor(tMessage, scheduledInstant(date, time, timeZone), timeZone, new Date())} (${timeZone})` : ""

  // Recipient count for the chosen audience; the subject and message are placeholders here, the
  // count doesn't depend on them.
  const countKey = `${audienceKey}#${countAttempt}`
  useEffect(() => {
    if (!audienceKey) return
    let cancelled = false
    void fetch(`/api/admin/events/${eventId}/message`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ audience: JSON.parse(audienceKey), subject: "-", message: "-", dryRun: true }),
    })
      .then(async (r) => ({ ok: r.ok, body: await r.json().catch(() => null) as unknown }))
      .catch(() => null)
      // A refused count or one without an answer is a failure with its reason, never a zero (#1558).
      .then((response) => { if (!cancelled) setDryFor({ key: countKey, outcome: recipientCountOutcome<DryRun>(response) }) })
    return () => { cancelled = true }
  }, [eventId, audienceKey, countKey])
  const counting = !audienceMissing && dryFor?.key !== countKey
  const dry = !counting && dryFor?.outcome.ok ? dryFor.outcome.data : null
  const countFailure = !counting && dryFor && !dryFor.outcome.ok ? recipientCountFailure(t, dryFor.outcome.reason) : null

  // The picker (#1414): grouped by category, filtered by the search field once the list is long.
  const filteredTemplates = filterTemplates(templates, templateQuery, nameOfCategory)
  const filteredCount = filteredTemplates.length
  const templateGroups = groupTemplatesByCategory(filteredTemplates)
  const searchableTemplates = templates.length >= TEMPLATE_SEARCH_THRESHOLD
  // A filtered-out choice would leave the select blank: clear it instead.
  const clearsTemplateSelection = (query: string) => Boolean(templateId) && !filterTemplates(templates, query, nameOfCategory).some((t) => t.id === templateId)

  const [restartCount, setRestartCount] = useState(0)
  useEffect(() => { if (sent || scheduled) resultRef.current?.focus() }, [sent, scheduled])
  // Opened or closed from the drafts list (a link to #message-write): the notice, or the section
  // heading once closed, takes the focus, so the change is heard; never on a plain page load.
  // Once, on load: after a send the page refreshes without the draft and the result keeps the focus.
  useEffect(() => {
    if (window.location.hash !== "#message-write") return
    if (draftNoticeRef.current) draftNoticeRef.current.focus()
    else document.getElementById("message-write")?.focus()
  }, [])
  // After « Écrire un autre message » the clicked button is gone: land on the subject field.
  useEffect(() => { if (restartCount > 0) document.getElementById(`${id}-subject`)?.focus() }, [restartCount, id])
  const sayTemplates = useEffectEvent(() => {
    const count = filteredCount === 0
      ? t("templates.none")
      : t("templates.count", { count: filteredCount })
    setSearchStatus(`${selectionCleared.current ? t("templates.goneFromList") : ""}${count}`)
    selectionCleared.current = false
  })
  // The count of matching templates, debounced: one announcement while typing, never the query.
  useEffect(() => {
    if (!searchTyped.current) return
    const timer = setTimeout(() => sayTemplates(), 500)
    return () => clearTimeout(timer)
  }, [templateQuery, filteredCount])

  async function preview() {
    setAttempted(true)
    setAttempt((n) => n + 1)
    if (audienceMissing || subjectToFix || messageToFix) {
      document.getElementById(audienceMissing ? `${id}-kind-event` : subjectToFix ? `${id}-subject` : `${id}-message`)?.focus()
      return
    }
    if (whenProblem) {
      document.getElementById(whenProblem.field === "date" ? `${id}-date` : `${id}-time`)?.focus()
      return
    }
    if (counting || recipients === 0) return
    setError(null)
    const res = await fetch(`/api/admin/events/${eventId}/message`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ audience, subject, message, dryRun: true }),
    }).catch(() => null)
    // No answer, or an answer that is not JSON (a proxy error page): said, never a silent button.
    const d = res ? await res.json().catch(() => ({})) : {}
    if (!res || !res.ok) { setError(typeof d?.error === "string" ? d.error : res ? t("errors.preview") : t("errors.previewNoAnswer")); return }
    setDryFor({ key: countKey, outcome: { ok: true, data: d } })
    setShowPreview(true)
  }

  async function schedule() {
    if (sending) return
    setSending(true)
    setError(null)
    const res = await fetch(`/api/admin/events/${eventId}/scheduled-messages`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ audience, subject, message, push, date, time, draftId }),
    }).catch(() => null)
    const d = res ? await res.json().catch(() => ({})) : {}
    setSending(false)
    if (!res || !res.ok) {
      const text = typeof d?.error === "string" ? d.error : t("errors.schedule")
      // The time passed meanwhile, or the date is refused: back on the field, with the reason.
      if (d?.field === "date" || d?.field === "time") {
        flushSync(() => { setConfirming(false); setServerWhen({ field: d.field, message: text }) })
        document.getElementById(d.field === "date" ? `${id}-date` : `${id}-time`)?.focus()
        return
      }
      flushSync(() => { setConfirming(false); setError(text) })
      errorRef.current?.focus()
      return
    }
    setConfirming(false)
    setDraftId(undefined)
    setScheduled({ when: d.when, audience: d.audience, recipients: d.recipients })
    // « Messages programmés » below shows it, with « Annuler l'envoi »; client state is kept.
    router.refresh()
  }

  async function send() {
    if (sending) return
    if (later) return schedule()
    setSending(true)
    setError(null)
    const res = await fetch(`/api/admin/events/${eventId}/message`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ audience, subject, message, push, draftId }),
    }).catch(() => null)
    const d = res ? await res.json().catch(() => ({})) : {}
    setSending(false)
    if (!res || !res.ok) {
      // No answer: the message may have left anyway, so the text points to the list before a retry.
      const text = typeof d?.error === "string" ? d.error : res ? t("errors.send") : t("errors.sendNoAnswer")
      // As in schedule(): the dialog closes and the error takes the focus, so it is read instead of
      // being cut off by the focus going back to the opener.
      flushSync(() => { setConfirming(false); setError(text) })
      errorRef.current?.focus()
      return
    }
    setConfirming(false)
    setDraftId(undefined)
    setSent({ ...d, pushRequested: push })
    // The « Messages envoyés » list below (#467) shows the new message; client state is kept.
    router.refresh()
  }

  const recipients = dry?.recipients ?? 0
  const pushDevices = dry?.pushDevices ?? 0
  // What goes out, in one phrase for the preview and the confirmation.
  const pushPart = push ? (pushDevices > 0 ? t("push.part", { count: pushDevices }) : t("push.partNone")) : ""
  // Invités sans créneau (#558) : les personnes pas disponibles ne sont pas dans le compte ci-dessus.
  const declinedExcluded = kind === "invited_without_shift" ? (dry?.declinedExcluded ?? 0) : 0
  const waitlistOnly = kind === "invited_without_shift" ? (dry?.waitlistOnly ?? 0) : 0
  const waitingPart = waitlistOnly > 0 ? t("audience.waitingPart", { count: waitlistOnly }) : ""
  const declinedPart = declinedExcluded > 0 ? t("audience.declinedPart", { count: declinedExcluded }) : ""
  // Adresses à vérifier (#599) : avertit seulement, n'empêche jamais l'envoi — l'adresse peut avoir
  // été corrigée côté destinataire depuis le dernier refus.
  const addressesToVerify = dry?.addressesToVerify ?? 0
  const addressesToVerifyWarning = addressesToVerify > 0
    ? t("addressesToVerify", { count: addressesToVerify })
    : null
  const restart = () => { setNoteDone(true); setSent(null); setScheduled(null); setSubject(""); setMessage(""); setPush(false); setTemplateId(""); setTemplateQuery(""); setTemplateNotice(""); setBeforeTemplate(null); setSearchStatus(""); searchTyped.current = false; setAttempted(false); setWhen("now"); setDate(""); setTime(""); setServerWhen(null); setRestartCount((n) => n + 1) }
  const inputClass = (missing: boolean, hasProblems = false) => `input ${(attempted && missing) || hasProblems ? "!border-red-600" : ""}`
  // « Partir d'un modèle » is one label on the select while the list is short; from 8 templates it
  // becomes the group legend, the search gets its own hint, and the select is labelled « Modèle ».
  const templatePicker = (
    <>
      {searchableTemplates && (
        <div className="mb-2">
          <label htmlFor={`${id}-template-search`} className="block text-xs font-medium text-gray-600 mb-1">{t("templates.search")}</label>
          <input
            id={`${id}-template-search`}
            type="search"
            value={templateQuery}
            aria-controls={`${id}-template`}
            aria-describedby={`${id}-template-search-hint ${id}-template-search-status`}
            onChange={(e) => {
              const next = e.target.value
              searchTyped.current = true
              setTemplateQuery(next)
              if (clearsTemplateSelection(next)) {
                setTemplateId("")
                selectionCleared.current = true
              }
            }}
            className="input"
          />
          <p id={`${id}-template-search-hint`} className="text-xs text-gray-600 mt-1">{t("templates.searchHint")}</p>
          <p id={`${id}-template-search-status`} role="status" className="text-xs text-gray-700 mt-1">{searchStatus}</p>
        </div>
      )}
      <label htmlFor={`${id}-template`} className="block text-sm font-medium text-gray-800 mb-1">{searchableTemplates ? t("templates.label") : t("templates.start")}</label>
      <div className="flex flex-wrap items-center gap-2">
        <select id={`${id}-template`} value={templateId} onChange={(e) => setTemplateId(e.target.value)} aria-describedby={`${id}-template-hint`} className="input flex-1 min-w-48">
          <option value="">{t("templates.choose")}</option>
          {templateGroups.map((group) => (
            <optgroup key={group.category} label={nameOfCategory(group.category)}>
              {group.items.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
            </optgroup>
          ))}
        </select>
        <button
          type="button"
          onClick={() => {
            const template = templates.find((x) => x.id === templateId)
            if (!template) return
            setBeforeTemplate(subject.trim() || message.trim() ? { subject, message } : null)
            setSubject(template.subject)
            setMessage(template.body)
            const placeholder = hasUnfilledPlaceholder(template.subject) || hasUnfilledPlaceholder(template.body)
            announce(setTemplateNotice, t(placeholder ? "templates.appliedToComplete" : "templates.applied", { name: template.name }))
          }}
          aria-disabled={!templateId || undefined}
          className={`text-sm font-medium text-blue-700 underline underline-offset-2 hover:text-blue-900 rounded px-1 py-1 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 ${templateId ? "" : "opacity-60 cursor-not-allowed"}`}
        >
          {t("templates.use")}
        </button>
        {beforeTemplate && (
          <button
            type="button"
            onClick={() => { setSubject(beforeTemplate.subject); setMessage(beforeTemplate.message); setBeforeTemplate(null); announce(setTemplateNotice, t("templates.restored")) }}
            className="text-sm text-gray-700 underline underline-offset-2 hover:text-gray-900 rounded px-1 py-1 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600"
          >
            {t("templates.restore")}
          </button>
        )}
      </div>
      <p id={`${id}-template-hint`} className="text-xs text-gray-600 mt-1">{t(searchableTemplates ? "templates.replacesSearch" : "templates.replaces")}</p>
      <p role="status" className="text-xs text-gray-700 mt-1">{templateNotice}</p>
    </>
  )

  if (scheduled) {
    return (
      <section aria-labelledby={`${id}-done`} className="bg-white rounded-2xl border border-green-200 p-5 space-y-3">
        <h3 id={`${id}-done`} ref={resultRef} tabIndex={-1} className="font-semibold text-gray-900 focus:outline-none">
          {t("scheduled.title", { date: scheduled.when })}
        </h3>
        <p className="text-sm text-gray-700">
          {t.rich("scheduled.detail", { audience: scheduled.audience, count: scheduled.recipients, minutes: String(SCHEDULE_DELAY_MINUTES), link: (chunks) => <a href="#scheduled-messages-heading" className="font-medium text-blue-700 underline underline-offset-2 hover:text-blue-900">{chunks}</a> })}
        </p>
        <button
          type="button"
          onClick={restart}
          className="text-sm font-medium text-blue-700 underline underline-offset-2 hover:text-blue-900 rounded focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600"
        >
          {t("again")}
        </button>
      </section>
    )
  }

  if (sent) {
    return (
      <section aria-labelledby={`${id}-done`} className="bg-white rounded-2xl border border-green-200 p-5 space-y-3">
        <h3 id={`${id}-done`} ref={resultRef} tabIndex={-1} className="font-semibold text-gray-900 focus:outline-none">
          {t("sent.title", { count: sent.sent })}
        </h3>
        <p className="text-sm text-gray-700">{t("sent.detail", { audience: sent.audience })}</p>
        {(sent.declinedExcluded ?? 0) > 0 && (
          <p className="text-sm text-gray-700">{t("sent.declined", { count: sent.declinedExcluded ?? 0 })}</p>
        )}
        {sent.pushRequested && ((sent.pushDevices ?? 0) > 0
          ? <p className="text-sm text-gray-700">{t("sent.push", { count: sent.pushDevices ?? 0 })}</p>
          : <p className="text-sm text-gray-700">{t("sent.noPush")}</p>)}
        <button
          type="button"
          onClick={restart}
          className="text-sm font-medium text-blue-700 underline underline-offset-2 hover:text-blue-900 rounded focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600"
        >
          {t("again")}
        </button>
      </section>
    )
  }

  return (
    <form noValidate onSubmit={(e) => { e.preventDefault(); void preview() }} className="bg-white rounded-2xl border border-gray-200 p-5 space-y-5">
      {(draft || (note && !noteDone)) && (
        <div ref={draftNoticeRef} tabIndex={-1} className="rounded-xl border border-blue-200 bg-blue-50 p-3 text-sm text-gray-900 focus:outline-none focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600">
          <p>
            {draft
              ? <>{t("draft.assistant", { name: draft.clientName })}</>
              : note?.gone
                ? t("draft.noteGone")
                : <>{t("draft.note", { poste: note?.roleName ?? "" })}</>}
          </p>
          <a href={`/admin/events/${eventId}/message#message-write`} className="mt-1 inline-block font-medium text-blue-700 underline underline-offset-2 hover:text-blue-900 rounded focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600">
            {draft ? t("draft.close") : t("draft.restart")}
          </a>
        </div>
      )}
      <p aria-hidden="true" className="text-xs text-gray-600">{t("required")}</p>
      <fieldset className="space-y-2" aria-describedby={audienceGone && !noteDone ? `${id}-audience-gone` : undefined}>
        <legend className="text-sm font-medium text-gray-800">{t("audience.title")}</legend>
        {audienceGone && !noteDone && <p id={`${id}-audience-gone`} className="text-sm text-amber-900">{audienceGone}</p>}
        {([
          ["event", t("audience.all")],
          ["sector", t("audience.sector")],
          ["role", t("audience.poste")],
          ["shift", t("audience.shift")],
          ["waitlist", t("audience.waitlist")],
          ["invited_without_shift", t("audience.invited")],
        ] as const).filter(([k]) => k !== "sector" || sectors.length > 0).map(([k, label]) => (
          <div key={k}>
            <div className="flex items-center gap-2 min-h-8">
              <input id={`${id}-kind-${k}`} type="radio" name={`${id}-kind`} value={k} checked={kind === k} onChange={() => setKind(k)} disabled={(k === "role" && roles.length === 0) || (k === "shift" && shifts.length === 0)} className="h-4 w-4 text-blue-600 focus:ring-2 focus:ring-blue-500" />
              <label htmlFor={`${id}-kind-${k}`} className="text-sm text-gray-800">
                {label}
                {((k === "role" && roles.length === 0) || (k === "shift" && shifts.length === 0)) && <span className="text-gray-600"> {t("audience.noShift")}</span>}
              </label>
            </div>
            {/* Each choice's field right under its radio (#1170 review): read in that order. */}
            {k === "sector" && kind === "sector" && (
              <div className="pl-6 pb-1">
                <label htmlFor={`${id}-sector`} className="block text-xs font-medium text-gray-600 mb-1">{t("audience.sectorField")}</label>
                <select id={`${id}-sector`} value={sectorId} onChange={(e) => setSectorId(e.target.value)} className="input">
                  {sectors.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
                </select>
              </div>
            )}
            {k === "role" && kind === "role" && (
              <div className="pl-6 pb-1">
                <label htmlFor={`${id}-role`} className="block text-xs font-medium text-gray-600 mb-1">{t("audience.posteField")}</label>
                <select id={`${id}-role`} value={roleName} onChange={(e) => setRoleName(e.target.value)} className="input">
                  {roles.map((r) => <option key={r} value={r}>{r}</option>)}
                </select>
              </div>
            )}
            {k === "shift" && kind === "shift" && (
              <div className="pl-6 pb-1">
                <label htmlFor={`${id}-shift`} className="block text-xs font-medium text-gray-600 mb-1">{t("audience.shiftField")}</label>
                <select id={`${id}-shift`} value={shiftId} onChange={(e) => setShiftId(e.target.value)} className="input">
                  {shifts.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
                </select>
              </div>
            )}
          </div>
        ))}
        <p ref={countRef} tabIndex={-1} id={`${id}-count`} aria-live="polite" aria-atomic="true" className={`text-sm pt-1 rounded focus:outline-none focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 ${countFailure ? "text-red-700" : "text-gray-700"}`}>
          {countFailure}
          {audienceMissing ? t("audience.chooseFirst") : null}
          {!counting && dry ? (recipients === 0 ? t("audience.nobody") : later
            ? t("audience.today", { count: recipients, waiting: waitingPart })
            : t("audience.willReceive", { count: recipients, waiting: waitingPart })) : ""}
          {!counting && dry && declinedExcluded > 0 ? t("audience.declined", { count: declinedExcluded }) : ""}
        </p>
        {counting && <p aria-hidden="true" className="text-sm text-gray-600">{t("audience.counting")}</p>}
        {countFailure && (
          <button
            type="button"
            // The button leaves with the failure: the focus goes to the line the new count fills,
            // once the old failure is out of it (a screen reader would read it again otherwise).
            onClick={() => { flushSync(() => setCountAttempt((n) => n + 1)); countRef.current?.focus() }}
            className="text-sm font-medium text-blue-700 underline underline-offset-2 hover:text-blue-900 px-1 py-1 -mx-1 rounded focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600"
          >
            {t("audience.recount")}
          </button>
        )}
      </fieldset>

      {templates.length > 0 && (searchableTemplates ? (
        <fieldset className="space-y-2">
          <legend className="text-sm font-medium text-gray-800">{t("templates.start")}</legend>
          {templatePicker}
        </fieldset>
      ) : (
        <div>{templatePicker}</div>
      ))}

      <div>
        <label htmlFor={`${id}-subject`} className={`block text-sm font-medium mb-1 ${attempted && subjectMissing ? "text-red-700" : "text-gray-800"}`}>{t("subject.label")}<RequiredMark /></label>
        <input id={`${id}-subject`} type="text" value={subject} maxLength={MESSAGE_SUBJECT_MAX} required aria-invalid={subjectProblems.length > 0 || (attempted && subjectMissing) ? true : undefined} aria-describedby={`${id}-subject-hint${subjectProblems.length > 0 ? ` ${id}-subject-problems` : ""}`} onChange={(e) => setSubject(e.target.value)} className={inputClass(subjectMissing, subjectProblems.length > 0)} />
        <p id={`${id}-subject-hint`} className="text-xs text-gray-600 mt-1">{t("subject.hint", { count: subject.length, max: MESSAGE_SUBJECT_MAX })}</p>
        {subjectProblems.length > 0 && (
          <ul id={`${id}-subject-problems`} role="list" className="text-xs text-red-700 mt-1 space-y-0.5">
            {subjectProblems.map((p) => <li key={p}>{p}</li>)}
          </ul>
        )}
      </div>

      <div>
        <label htmlFor={`${id}-message`} className={`block text-sm font-medium mb-1 ${attempted && messageMissing ? "text-red-700" : "text-gray-800"}`}>{t("body.label")}<RequiredMark /></label>
        <textarea id={`${id}-message`} rows={6} value={message} maxLength={MESSAGE_BODY_MAX} required aria-invalid={messageProblems.length > 0 || (attempted && messageMissing) ? true : undefined} aria-describedby={`${id}-message-hint${messageProblems.length > 0 ? ` ${id}-message-problems` : ""}`} onChange={(e) => setMessage(e.target.value)} className={inputClass(messageMissing, messageProblems.length > 0)} />
        <p id={`${id}-message-hint`} className="text-xs text-gray-600 mt-1">
          {t("body.hint", { count: message.length, max: String(MESSAGE_BODY_MAX), variables: shownVariables().join(", ") })}
        </p>
        {messageProblems.length > 0 && (
          <ul id={`${id}-message-problems`} role="list" className="text-xs text-red-700 mt-1 space-y-0.5">
            {messageProblems.map((p) => <li key={p}>{p}</li>)}
          </ul>
        )}
      </div>

      <div className="flex items-start gap-2">
        <input id={`${id}-push`} type="checkbox" checked={push} onChange={(e) => setPush(e.target.checked)} aria-describedby={`${id}-push-hint`} className="mt-0.5 h-4 w-4 rounded border-gray-500 text-blue-600 focus:ring-2 focus:ring-blue-500" />
        <div>
          <label htmlFor={`${id}-push`} className="text-sm font-medium text-gray-800">{t("push.label")}</label>
          <p id={`${id}-push-hint`} className="text-xs text-gray-600 mt-0.5">
            {t("push.hint", {
              devices: counting || !dry ? "" : pushDevices > 0 ? t("push.devices", { count: pushDevices }) : t("push.noDevice"),
            })}
          </p>
        </div>
      </div>

      {canSchedule && (
        <fieldset className="space-y-2">
          <legend className="text-sm font-medium text-gray-800">{t("when.question")}</legend>
          {([["now", t("when.now")], ["later", t("when.later")]] as const).map(([k, label]) => (
            <div key={k} className="flex items-center gap-2 min-h-8">
              <input id={`${id}-when-${k}`} type="radio" name={`${id}-when`} value={k} checked={when === k} onChange={() => setWhen(k)} className="h-4 w-4 text-blue-600 focus:ring-2 focus:ring-blue-500" />
              <label htmlFor={`${id}-when-${k}`} className="text-sm text-gray-800">{label}</label>
            </div>
          ))}
          {later && (
            <div className="pl-6 space-y-3">
              <div className="flex flex-wrap gap-4">
                <div>
                  <label htmlFor={`${id}-date`} className={`block text-xs font-medium mb-1 ${dateProblem ? "text-red-700" : "text-gray-600"}`}>{t("when.date")}<RequiredMark /></label>
                  <input
                    id={`${id}-date`} type="date" lang={dateLanguage(locale)} value={date} required min={localNow(new Date(), timeZone).date}
                    onChange={(e) => { setDate(e.target.value); setServerWhen(null) }}
                    aria-invalid={dateProblem ? true : undefined}
                    aria-describedby={`${id}-when-hint${dateProblem ? ` ${id}-date-error` : ""}`}
                    className={`input ${dateProblem ? "!border-red-600" : ""}`}
                  />
                  {dateProblem && <p id={`${id}-date-error`} className="text-xs text-red-700 mt-1">{dateProblem}</p>}
                </div>
                <div>
                  <label htmlFor={`${id}-time`} className={`block text-xs font-medium mb-1 ${timeProblem ? "text-red-700" : "text-gray-600"}`}>{t("when.time", { zone: timeZone })}<RequiredMark /></label>
                  <input
                    id={`${id}-time`} type="time" lang={dateLanguage(locale)} value={time} required
                    onChange={(e) => { setTime(e.target.value); setServerWhen(null) }}
                    aria-invalid={timeProblem ? true : undefined}
                    aria-describedby={`${id}-when-hint${timeProblem ? ` ${id}-time-error` : ""}`}
                    className={`input ${timeProblem ? "!border-red-600" : ""}`}
                  />
                  {timeProblem && <p id={`${id}-time-error`} className="text-xs text-red-700 mt-1">{timeProblem}</p>}
                </div>
              </div>
              <p id={`${id}-when-hint`} className="text-xs text-gray-600">
                {t("when.hint", { minutes: String(SCHEDULE_DELAY_MINUTES) })}
              </p>
            </div>
          )}
        </fieldset>
      )}

      {attempted && fieldsToFix && !hasProblems ? (
        <p key={`missing-${attempt}`} role="alert" className="text-sm text-red-700">{t("fix.missing", { fields: fieldsToFix })}</p>
      ) : attempted && fieldsToFix ? (
        // A variable or `[à compléter]` left in a field (with any missing one): every field to fix,
        // in focus order, announced on every attempt.
        <p key={`problems-${attempt}`} role="alert" className="text-sm text-red-700">{t("fix.toCorrect", { fields: fieldsToFix })}</p>
      ) : attempted && whenProblem ? (
        // The reason is under the field; the summary names the field, like the missing ones.
        <p key={`when-${attempt}`} role="alert" className="text-sm text-red-700">{t("fix.toCorrect", { fields: t(whenProblem.field === "date" ? "fix.date" : "fix.time") })}</p>
      ) : null}
      {error && <p ref={errorRef} tabIndex={-1} role="alert" className="bg-red-50 border border-red-200 rounded-xl p-3 text-sm text-red-700 focus:outline-none">{error}</p>}

      <div className="flex gap-3 flex-wrap">
        <button
          type="submit"
          aria-disabled={counting || recipients === 0}
          aria-describedby={`${id}-count`}
          className={`bg-blue-600 text-white px-4 py-2 rounded-xl text-sm font-medium hover:bg-blue-700 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 ${counting || recipients === 0 ? "opacity-50 cursor-not-allowed" : ""}`}
        >
          {later ? t("preview.openSchedule") : t("preview.openSend")}
        </button>
      </div>

      {showPreview && dry?.preview && (
        <ModalShell title={t("preview.title")} onClose={() => setShowPreview(false)} panelClassName="max-w-2xl" closeOnBackdrop={false} initialFocusRef={cancelRef} describedBy={addressesToVerifyWarning ? `${id}-preview-warning` : undefined}>
          <div className="space-y-3">
            <p className="text-sm text-gray-700">{t("preview.first")}</p>
            <p className="text-sm"><span className="font-medium">{t("preview.subject")}</span> {dry.preview.subject}</p>
            <iframe title={t("preview.content")} sandbox="" srcDoc={dry.preview.html} className="w-full h-[50vh] max-h-[28rem] border border-gray-200 rounded-lg bg-white" />
            {later
              ? <p className="text-sm text-gray-800">{t.rich("preview.schedule", { date: whenLabel, count: recipients, audience: dry.audience, declined: declinedPart, push: pushPart, strong: (chunks) => <strong>{chunks}</strong> })}</p>
              : <p className="text-sm text-gray-800">{t.rich("preview.send", { count: recipients, audience: dry.audience, declined: declinedPart, push: pushPart, strong: (chunks) => <strong>{chunks}</strong> })}</p>}
            {addressesToVerifyWarning && (
              <p id={`${id}-preview-warning`} className="text-sm text-amber-900 bg-amber-50 border border-amber-300 rounded-lg px-3 py-2 forced-colors:border-[CanvasText]">
                <span aria-hidden="true">⚠ </span>{t("stillPossible", { warning: addressesToVerifyWarning })}
              </p>
            )}
            <div className="flex gap-3 justify-end">
              <button ref={cancelRef} type="button" onClick={() => setShowPreview(false)} className="text-sm text-gray-700 px-3 py-2 rounded hover:text-gray-900 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600">{t("preview.back")}</button>
              <button
                type="button"
                onClick={() => { setShowPreview(false); setConfirming(true) }}
                className="bg-blue-600 text-white px-4 py-2 rounded-xl text-sm font-medium hover:bg-blue-700 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600"
              >
                {later ? t("preview.scheduleButton", { count: recipients }) : t("preview.sendButton", { count: recipients })}
              </button>
            </div>
          </div>
        </ModalShell>
      )}

      {confirming && (
        <ModalShell
          title={later ? t("confirm.title") : t("confirm.sendTitle")}
          onClose={() => { if (!sending) setConfirming(false) }}
          busy={sending}
          initialFocusRef={cancelRef}
          describedBy={addressesToVerifyWarning ? `${id}-confirm-text ${id}-confirm-warning` : `${id}-confirm-text`}
          closeOnBackdrop={false}
        >
          <div className="space-y-4" aria-busy={sending}>
            {later ? (
              <p id={`${id}-confirm-text`} className="text-sm text-gray-800">
                {t.rich("confirm.schedule", { subject, date: whenLabel, count: recipients, audience: dry?.audience ?? "", declined: declinedPart, push: pushPart, strong: (chunks) => <strong>{chunks}</strong> })}
              </p>
            ) : (
              <p id={`${id}-confirm-text`} className="text-sm text-gray-800">
                {t.rich("confirm.send", { subject, count: recipients, audience: dry?.audience ?? "", declined: declinedPart, push: pushPart, strong: (chunks) => <strong>{chunks}</strong> })}
              </p>
            )}
            {addressesToVerifyWarning && (
              <p id={`${id}-confirm-warning`} className="text-sm text-amber-900 bg-amber-50 border border-amber-300 rounded-lg px-3 py-2 forced-colors:border-[CanvasText]">
                <span aria-hidden="true">⚠ </span>{t("stillPossible", { warning: addressesToVerifyWarning })}
              </p>
            )}
            <div className="flex gap-3 justify-end">
              <button ref={cancelRef} type="button" aria-disabled={sending} onClick={() => { if (!sending) setConfirming(false) }} className="text-sm text-gray-700 px-3 py-2 rounded hover:text-gray-900 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600">{t("cancel")}</button>
              <button type="button" aria-disabled={sending} onClick={send} className={`bg-blue-600 text-white px-4 py-2 rounded-xl text-sm font-medium hover:bg-blue-700 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 ${sending ? "opacity-50" : ""}`}>
                {later ? (sending ? t("confirm.scheduling") : t("confirm.title")) : (sending ? t("sending") : t("confirm.sendTitle"))}
              </button>
            </div>
          </div>
        </ModalShell>
      )}
    </form>
  )
}
