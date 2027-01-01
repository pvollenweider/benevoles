"use client"

// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { useTranslations } from "next-intl"
import { useId, useState } from "react"
import { useRouter } from "next/navigation"
import { findTemplate, templateRhythm, templatesFor, templateShiftCount, templateSummary, type EventStart } from "@/lib/event-templates"
import { OPEN_WEEKS_DEFAULT, openWeeksPayload, type OpenWeeksForm } from "@/lib/open-weeks-form"
import OpenWeeksFields, { NewEventOpenWeeks, OPEN_WEEKS_COUNT_ID } from "@/components/admin/OpenWeeksFields"

const STARTS: EventStart[] = ["one_off", "regular"]

/** One radio drawn as a card. */
function ChoiceCard({ group, value, checked, name, description, onChoose }: { group: string; value: string; checked: boolean; name: string; description: string; onChoose: () => void }) {
  return (
    <label className={`relative block rounded-xl border p-3 pl-9 cursor-pointer ${checked ? "border-blue-600 bg-blue-50" : "border-gray-300 bg-white hover:bg-gray-50"}`}>
      <input type="radio" name={group} value={value} checked={checked} onChange={onChoose} className="absolute top-3.5 left-3 h-4 w-4 text-blue-600 focus:ring-2 focus:ring-blue-500" />
      <span className="block text-sm font-medium text-gray-900">{name}</span>
      <span className="block text-xs text-gray-600 mt-0.5">{description}</span>
    </label>
  )
}

/**
 * The start of the new-event page. First a one-off event or a regular activity (#1918): it chooses
 * the templates listed and, for a regular activity, proposes the rolling window; nothing is stored
 * but the settings themselves. Then « Partir d'un modèle » (#395): a blank form (children) or one of the
 * starter templates, which only needs a title and a start date. The template is a pre-filled
 * draft: everything is editable afterwards.
 */
export default function EventTemplatePicker({ children }: { children: React.ReactNode }) {
  const t = useTranslations("newEvent")
  const id = useId()
  const router = useRouter()
  const [start, setStart] = useState<EventStart>("one_off")
  // Kept when going back to a one-off event, where it does not apply.
  const [openWeeks, setOpenWeeks] = useState<OpenWeeksForm>({ on: true, weeks: String(OPEN_WEEKS_DEFAULT) })
  const [templateId, setTemplateId] = useState("")
  // Said once a starting point is chosen, never on arrival: the lists below change with it.
  const [startAnnounced, setStartAnnounced] = useState("")
  // The template's title until the organizer types one.
  const [typedTitle, setTypedTitle] = useState<string | null>(null)
  const [startDate, setStartDate] = useState("")
  const [attempted, setAttempted] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const regular = start === "regular"
  const template = templateId ? findTemplate(templateId) : undefined
  const title = typedTitle ?? template?.defaultTitle ?? ""
  const dateMissing = !/^\d{4}-\d{2}-\d{2}$/.test(startDate)
  // Recurring templates (#866): the count depends on the start date (public holidays not counted).
  const recurring = Boolean(template?.recurrences?.length)
  const shiftCount = template ? templateShiftCount(template, dateMissing ? undefined : startDate) : 0

  async function create() {
    if (saving) return
    setAttempted(true)
    if (!template || dateMissing) {
      document.getElementById(`${id}-date`)?.focus()
      return
    }
    if (regular && openWeeksPayload(openWeeks) === undefined) {
      document.getElementById(OPEN_WEEKS_COUNT_ID)?.focus()
      return
    }
    setSaving(true)
    setError(null)
    const res = await fetch("/api/admin/events/from-template", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ templateId: template.id, title, startDate, ...(regular ? { openWeeksAhead: openWeeksPayload(openWeeks) } : {}) }),
    })
    const data = await res.json().catch(() => ({}))
    setSaving(false)
    if (!res.ok) { setError(typeof data?.error === "string" ? data.error : t("error")); return }
    router.push(`/admin/events/${data.id}/shifts?wizard=1`)
    router.refresh()
  }

  return (
    <div className="space-y-6">
      <fieldset className="space-y-2">
        <legend className="text-sm font-medium text-gray-800 mb-1">{t("start.title")}</legend>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          {STARTS.map((s) => (
            <ChoiceCard key={s} group={`${id}-start`} value={s} checked={start === s} name={t(`start.${s}.name`)} description={t(`start.${s}.description`)}
              onChoose={() => { setStart(s); setTemplateId(""); setStartAnnounced(t(`start.${s}.announced`)) }} />
          ))}
        </div>
      </fieldset>

      <fieldset className="space-y-2">
        <legend className="text-sm font-medium text-gray-800 mb-1">{t("template.title")}</legend>
        <p className="text-xs text-gray-600">{t("template.intro")}</p>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          {[{ id: "", name: t("template.blank.name"), description: t("template.blank.description") }, ...templatesFor(start)].map((choice) => (
            <ChoiceCard key={choice.id || "blank"} group={`${id}-template`} value={choice.id} checked={templateId === choice.id} name={choice.name} description={choice.description} onChoose={() => setTemplateId(choice.id)} />
          ))}
        </div>
      </fieldset>

      {regular && (
        <section aria-labelledby={`${id}-regular`} className="bg-white rounded-2xl border border-gray-200 p-5">
          <h2 id={`${id}-regular`} className="text-sm font-semibold text-gray-900">{t("regular.title")}</h2>
          <p className="text-xs text-gray-600 mt-0.5 mb-3">{t("regular.intro")}</p>
          <OpenWeeksFields value={openWeeks} onChange={setOpenWeeks} />
        </section>
      )}

      {/* Arrow keys browse the radios: focus stays in the group, the choice is announced. */}
      <p className="sr-only" aria-live="polite">{template ? t("template.selected", { name: template.name }) : startAnnounced}</p>

      {template ? (
        <section aria-labelledby={`${id}-details`} className="bg-white rounded-2xl border border-blue-200 p-5 space-y-4">
          <h2 id={`${id}-details`} className="font-semibold text-gray-900">{template.name}</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor={`${id}-title`} className="block text-xs font-medium text-gray-600 mb-1">{t("draft.title")}</label>
              <input id={`${id}-title`} type="text" value={title} maxLength={200} onChange={(e) => setTypedTitle(e.target.value)} className="input" />
            </div>
            <div>
              <label htmlFor={`${id}-date`} className={`block text-xs font-medium mb-1 ${attempted && dateMissing ? "text-red-700" : "text-gray-600"}`}>
                {template.days > 1 ? t("draft.firstDay") : t("draft.date")} <span className="font-normal">{t("draft.required")}</span>
              </label>
              <input
                id={`${id}-date`} type="date" value={startDate} required
                aria-invalid={attempted && dateMissing ? true : undefined}
                aria-describedby={`${id}-date-hint${attempted && dateMissing ? ` ${id}-date-error` : ""}`}
                onChange={(e) => setStartDate(e.target.value)}
                className={`input ${attempted && dateMissing ? "!border-red-600" : ""}`}
              />
              <p id={`${id}-date-hint`} className="text-xs text-gray-600 mt-1">
                {recurring
                  ? template.days >= 364 ? t("draft.year") : t("draft.weeks", { count: Math.round(template.days / 7) })
                  : template.days > 1 ? t("draft.days", { days: template.days }) : t("draft.oneDay")}
              </p>
            </div>
          </div>

          <div>
            <h3 className="text-sm font-medium text-gray-800">{t("draft.created")}</h3>
            <ul className="mt-1 text-sm text-gray-700 space-y-0.5">
              {recurring
                ? templateRhythm(t, template).map((line) => <li key={line}>{line}</li>)
                : templateSummary(template).map((r) => (
                  <li key={r.roleName}>
                    {t.rich("draft.role", { role: r.roleName, shifts: r.shiftCount, places: r.capacity, span: (chunks) => <span className="font-medium">{chunks}</span> })}
                  </li>
                ))}
            </ul>
            {recurring && <p className="text-xs text-gray-600 mt-2">{t("draft.recurring")}</p>}
            <p className="text-xs text-gray-600 mt-2">{t("draft.note")}</p>
          </div>

          {attempted && dateMissing && <p id={`${id}-date-error`} role="alert" className="text-sm text-red-700">{t(template.days > 1 ? "draft.firstDayMissing" : "draft.dateMissing")}</p>}
          {error && <p role="alert" className="bg-red-50 border border-red-200 rounded-xl p-3 text-sm text-red-700">{error}</p>}

          <button
            type="button"
            onClick={create}
            aria-disabled={saving}
            className={`bg-blue-600 text-white px-4 py-2 rounded-xl text-sm font-medium hover:bg-blue-700 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 ${saving ? "opacity-50" : ""}`}
          >
            {saving ? t("draft.creating") : shiftCount > 0 ? t("draft.createWithShifts", { count: shiftCount }) : t("draft.create")}
          </button>
        </section>
      ) : (
        <NewEventOpenWeeks.Provider value={regular ? openWeeks : null}>{children}</NewEventOpenWeeks.Provider>
      )}
    </div>
  )
}
