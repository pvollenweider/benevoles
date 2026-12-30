"use client"

// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { useId, useState } from "react"
import { useRouter } from "next/navigation"
import { findTemplate, templateRhythm, templatesFor, templateShiftCount, templateSummary, type EventStart } from "@/lib/event-templates"
import { OPEN_WEEKS_DEFAULT, openWeeksError, openWeeksPayload, type OpenWeeksForm } from "@/lib/open-weeks-form"
import OpenWeeksFields, { NewEventOpenWeeks, OPEN_WEEKS_COUNT_ID } from "@/components/admin/OpenWeeksFields"

const STARTS: { id: EventStart; name: string; description: string; announced: string }[] = [
  { id: "one_off", name: "Événement ponctuel", description: "Une fête, un festival, une course : un ou quelques jours.", announced: "Modèles d'événement ponctuel affichés, page blanche sélectionnée." },
  { id: "regular", name: "Permanences régulières", description: "Une épicerie, une permanence, un repair café : une saison ou toute l'année.", announced: "Modèles de permanences régulières et réglage proposé affichés, page blanche sélectionnée." },
]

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
    if (regular && openWeeksError(openWeeks)) {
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
    if (!res.ok) { setError(typeof data?.error === "string" ? data.error : "Erreur lors de la création."); return }
    router.push(`/admin/events/${data.id}/shifts?wizard=1`)
    router.refresh()
  }

  return (
    <div className="space-y-6">
      <fieldset className="space-y-2">
        <legend className="text-sm font-medium text-gray-800 mb-1">Que préparez-vous ?</legend>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          {STARTS.map((s) => (
            <ChoiceCard key={s.id} group={`${id}-start`} value={s.id} checked={start === s.id} name={s.name} description={s.description}
              onChoose={() => { setStart(s.id); setTemplateId(""); setStartAnnounced(s.announced) }} />
          ))}
        </div>
      </fieldset>

      <fieldset className="space-y-2">
        <legend className="text-sm font-medium text-gray-800 mb-1">Comment commencer ?</legend>
        <p className="text-xs text-gray-600">Un modèle crée un brouillon déjà rempli (postes, créneaux, horaires) que vous ajustez ensuite.</p>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          {[{ id: "", name: "Page blanche", description: "Vous créez l'événement puis ses créneaux vous-même." }, ...templatesFor(start)].map((t) => (
            <ChoiceCard key={t.id || "blank"} group={`${id}-template`} value={t.id} checked={templateId === t.id} name={t.name} description={t.description} onChoose={() => setTemplateId(t.id)} />
          ))}
        </div>
      </fieldset>

      {regular && (
        <section aria-labelledby={`${id}-regular`} className="bg-white rounded-2xl border border-gray-200 p-5">
          <h2 id={`${id}-regular`} className="text-sm font-semibold text-gray-900">Réglage proposé pour des permanences régulières</h2>
          <p className="text-xs text-gray-600 mt-0.5 mb-3">Déjà coché, à garder ou à changer. Il se retrouve ensuite dans les paramètres de l&apos;événement.</p>
          <OpenWeeksFields value={openWeeks} onChange={setOpenWeeks} />
        </section>
      )}

      {/* Arrow keys browse the radios: focus stays in the group, the choice is announced. */}
      <p className="sr-only" aria-live="polite">{template ? `Modèle ${template.name} sélectionné.` : startAnnounced}</p>

      {template ? (
        <section aria-labelledby={`${id}-details`} className="bg-white rounded-2xl border border-blue-200 p-5 space-y-4">
          <h2 id={`${id}-details`} className="font-semibold text-gray-900">{template.name}</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor={`${id}-title`} className="block text-xs font-medium text-gray-600 mb-1">Titre</label>
              <input id={`${id}-title`} type="text" value={title} maxLength={200} onChange={(e) => setTypedTitle(e.target.value)} className="input" />
            </div>
            <div>
              <label htmlFor={`${id}-date`} className={`block text-xs font-medium mb-1 ${attempted && dateMissing ? "text-red-700" : "text-gray-600"}`}>
                {template.days > 1 ? "Premier jour" : "Date"} <span className="font-normal">(obligatoire)</span>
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
                  ? `${template.days >= 364 ? "Un an" : `${Math.round(template.days / 7)} semaines`} à partir de cette date ; la période se modifie ensuite avec l'événement.`
                  : template.days > 1 ? `${template.days} jours à partir de cette date.` : "Un seul jour."}
              </p>
            </div>
          </div>

          <div>
            <h3 className="text-sm font-medium text-gray-800">Ce qui sera créé</h3>
            <ul className="mt-1 text-sm text-gray-700 space-y-0.5">
              {recurring
                ? templateRhythm(template).map((line) => <li key={line}>{line}</li>)
                : templateSummary(template).map((r) => (
                  <li key={r.roleName}>
                    <span className="font-medium">{r.roleName}</span> : {r.shiftCount} créneau{r.shiftCount > 1 ? "x" : ""}, {r.capacity} place{r.capacity > 1 ? "s" : ""}
                  </li>
                ))}
            </ul>
            {recurring && <p className="text-xs text-gray-600 mt-2">Des permanences récurrentes : chaque date est créée, jours fériés exclus selon le pays de l&apos;organisation. Vous pouvez les modifier ou les arrêter à partir d&apos;une date.</p>}
            <p className="text-xs text-gray-600 mt-2">Brouillon, non publié. Chaque créneau se modifie ou se supprime ensuite ; les horaires et effectifs sont des points de départ.</p>
          </div>

          {attempted && dateMissing && <p id={`${id}-date-error`} role="alert" className="text-sm text-red-700">Champ obligatoire manquant : {template.days > 1 ? "premier jour" : "date"}.</p>}
          {error && <p role="alert" className="bg-red-50 border border-red-200 rounded-xl p-3 text-sm text-red-700">{error}</p>}

          <button
            type="button"
            onClick={create}
            aria-disabled={saving}
            className={`bg-blue-600 text-white px-4 py-2 rounded-xl text-sm font-medium hover:bg-blue-700 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 ${saving ? "opacity-50" : ""}`}
          >
            {saving ? "Création…" : shiftCount > 0 ? `Créer le brouillon (${shiftCount} créneau${shiftCount > 1 ? "x" : ""})` : "Créer le brouillon"}
          </button>
        </section>
      ) : (
        <NewEventOpenWeeks.Provider value={regular ? openWeeks : null}>{children}</NewEventOpenWeeks.Provider>
      )}
    </div>
  )
}
