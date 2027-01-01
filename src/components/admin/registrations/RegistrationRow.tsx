"use client"

// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { colon, currentLocale } from "@/i18n/current"
import type { VolunteerAnswer } from "@/lib/event-questions"
import { dateText } from "@/lib/dates"
import { useTranslations } from "next-intl"
import StatusBadge from "../StatusBadge"
import { contactPhoneLines } from "@/lib/contact-phone"
import { workloadFactText } from "@/lib/workload-texts"
import type { WorkloadNotice } from "@/lib/workload-view"
import { availabilityLabel, hasAvailability } from "@/lib/availability"
import { spokenShortWhen } from "@/lib/spoken-time"
import { attendanceStateOf } from "@/lib/attendance-state"
import { personName, shiftName, shiftSpoken, type Registration } from "./types"
import type { ShiftRef } from "@/lib/registrations-list"
import { spokenShift } from "@/lib/spoken-time"

const SOURCES = ["public_form", "admin_manual", "admin_draft", "replacement_call"] as const
const isSource = (source: string): source is (typeof SOURCES)[number] => (SOURCES as readonly string[]).includes(source)

type Props = {
  reg: Registration
  timeZone: string
  selected: boolean
  onToggleSelected: () => void
  /** Opens the confirmation of the accept or refuse decision on a request (#484). */
  onDecision: (kind: "accept" | "refuse") => void
  /** Answers to the event's custom questions (#483) of this volunteer. */
  answers: VolunteerAnswer[]
  /** Workload warnings (#465) of this volunteer. */
  /** The person's workload notices (#465 warnings, or #1171 protection findings when `workloadBlocks`). */
  workload: WorkloadNotice[]
  /** The event's protection is on (#1171): the notices are limits the event enforces, not warnings. */
  workloadBlocks?: boolean
  /** The other shift of an overlap the rule lets through (#986, #1467), same wording for both causes. */
  overlapsWith?: ShiftRef
}

// ── One row of the registrations table ──────────────────────────────────────
export default function RegistrationRow({ reg, timeZone, selected, onToggleSelected, onDecision, answers, workload, workloadBlocks = false, overlapsWith }: Props) {
  const tShared = useTranslations("organiserCommon")
  const t = useTranslations("registrationList")
  const tCommon = useTranslations("common")
  const tWorkload = useTranslations("workload")
  // Presence, absence and an early departure are shown for confirmed people only (#399, #1141).
  const attendance = reg.status === "active" ? attendanceStateOf(reg) : "expected"
  return (
    <tr className={`hover:bg-gray-50 ${selected ? "bg-blue-50/60" : ""}`}>
      <td className="px-4 py-3">
        <label className="sr-only" htmlFor={`reg-select-${reg.id}`}>
          {/* The shift and time tell apart two rows of the same person (#582). */}
          {t(reg.outsideVolunteering ? "row.selectOutside" : "row.select", { name: personName(reg), shift: shiftSpoken(tCommon, reg) })}
        </label>
        <input
          id={`reg-select-${reg.id}`}
          type="checkbox"
          checked={selected}
          onChange={onToggleSelected}
          className="rounded border-gray-500"
        />
      </td>
      <td className="px-4 py-3">
        <p className="font-medium text-gray-900 flex flex-wrap items-center gap-1.5">
          {reg.volunteer.firstName} {reg.volunteer.lastName}
          {reg.isLeader && (
            <span className="inline-flex items-center rounded-full bg-amber-50 px-1.5 py-0.5 text-[10px] font-semibold text-amber-800">
              {/* The role in words, not in a title only a mouse can show (#582). */}
              {t.rich("row.leader", { poste: reg.shift.roleName, span: (chunks) => <span className="sr-only">{chunks}</span> })}
            </span>
          )}
          {reg.series && (
            <span className="inline-flex items-center rounded-full bg-blue-50 px-1.5 py-0.5 text-xs font-semibold text-blue-800">
              {t.rich("row.series", { series: reg.series, span: (chunks) => <span className="sr-only">{chunks}</span> })}
            </span>
          )}
          {reg.outsideVolunteering && (
            // A classification, not a state: neutral grey, told by its words (#1929).
            <span className="inline-flex items-center rounded-full bg-gray-100 px-1.5 py-0.5 text-xs font-semibold text-gray-700">
              {tShared("outsideVolunteering")}
            </span>
          )}
          {attendance === "present" && reg.checkedInAt && (
            <span className="inline-flex items-center rounded-full bg-green-50 px-1.5 py-0.5 text-xs font-semibold text-green-800">
              <span aria-hidden="true">✓ </span>{t.rich("row.present", { time: dateText(new Date(reg.checkedInAt), currentLocale(), { timeZone, hour: "2-digit", minute: "2-digit" }), span: (chunks) => <span className="sr-only">{chunks}</span> })}
            </span>
          )}
          {attendance === "absent" && (
            // Amber, never the red pair (an absence is a fact, not an error); the sign differs from « ✓ ».
            <span className="inline-flex items-center rounded-full bg-amber-100 px-1.5 py-0.5 text-xs font-semibold text-amber-900">
              <span aria-hidden="true">✗ </span>{t("row.absent")}
            </span>
          )}
          {attendance === "left_early" && (
            // The blue pair of « Complet » (#1141 a11y pre-review), not the purple of « Place proposée ».
            // The arrow is decorative: the words carry the state, never the colour nor the glyph alone.
            <span className="inline-flex items-center rounded-full bg-blue-100 px-1.5 py-0.5 text-xs font-semibold text-blue-700">
              <span aria-hidden="true">→ </span>{t("row.leftEarly")}
            </span>
          )}
          {overlapsWith && (
            // Two shifts at the same hours for this person (#986, #1467), whatever let it through; the
            // other shift is named for screen readers.
            <span className="inline-flex items-center rounded-full bg-amber-50 px-1.5 py-0.5 text-[10px] font-semibold text-amber-900">
              {t.rich("row.overlaps", { overlapsWith: spokenShift(tCommon, overlapsWith), span: (chunks) => <span className="sr-only">{chunks}</span> })}
            </span>
          )}
        </p>
        <p className="text-xs text-gray-500">{reg.volunteer.email}</p>
        {reg.status === "requested" && (
          <div className="mt-1.5 flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center rounded-full bg-amber-100 px-2 py-0.5 text-xs font-medium text-amber-900">{t("row.request")}</span>
            <button
              type="button"
              data-decision-accept=""
              onClick={() => onDecision("accept")}
              className="text-xs font-medium text-white bg-green-700 hover:bg-green-800 rounded-full px-3 py-1 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-green-700"
            >
              {t.rich("row.accept", { name: personName(reg), shift: shiftSpoken(tCommon, reg), span: (chunks) => <span className="sr-only">{chunks}</span> })}
            </button>
            <button
              type="button"
              onClick={() => onDecision("refuse")}
              className="text-xs font-medium text-red-800 border border-red-300 bg-white hover:bg-red-50 rounded-full px-3 py-1 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-700"
            >
              {t.rich("row.refuse", { name: personName(reg), shift: shiftSpoken(tCommon, reg), span: (chunks) => <span className="sr-only">{chunks}</span> })}
            </button>
          </div>
        )}
        {answers.length > 0 && (
          <ul role="list" className="text-xs text-gray-700 mt-0.5">
            {answers.map((a) => <li key={a.label}><span className="text-gray-600">{a.archived ? t("archivedQuestion", { label: a.label }) : a.label}{colon().trimEnd()}</span> {a.text}</li>)}
          </ul>
        )}
        {(reg.status === "active" || (workloadBlocks && reg.status === "requested")) && workload.filter((w) => w.shiftIds.includes(reg.shift.id)).map((w) => (
          workloadBlocks
            ? <p key={w.key} className="text-xs text-red-700 mt-0.5"><span className="font-semibold">{t("row.overLimit")}</span> {workloadFactText(w.fact, tWorkload, "organiser")}</p>
            : <p key={w.key} className="text-xs text-amber-900 mt-0.5"><span className="font-semibold">{t("row.heavy")}</span> {workloadFactText(w.fact, tWorkload, "organiser")}</p>
        ))}
        {contactPhoneLines(reg).map((l) => (
          <p key={l.phone} className="text-xs text-gray-700">{l.note ? `${t(`phoneNotes.${l.note}`)}${colon()}` : ""}{l.phone}</p>
        ))}
        {hasAvailability(reg.volunteer) && <p className="text-xs text-gray-700"><span className="sr-only">{t("row.available")} </span><span aria-hidden="true">🕒 </span>{availabilityLabel(tShared, reg.volunteer)}</p>}
        {reg.comment && <p className="text-xs text-gray-700 italic mt-0.5">{t("row.comment", { comment: reg.comment })}</p>}
        {reg.charterAcceptance && <p className="text-xs text-gray-500 mt-0.5">{reg.charterAcceptance}</p>}
      </td>
      <td className="px-4 py-3 hidden sm:table-cell">
        {/* In words, as read aloud: no « · » nor en dash (#582). */}
        <p className="text-gray-700">{shiftName(reg)}</p>
        <p className="text-xs text-gray-500">{spokenShortWhen(tCommon, reg.shift)}</p>
      </td>
      <td className="px-4 py-3 hidden md:table-cell">
        <span className="text-xs text-gray-500">{isSource(reg.source) ? t(`source.${reg.source}`) : reg.source}</span>
      </td>
      <td className="px-4 py-3 hidden md:table-cell">
        {reg.status === "requested"
          ? <span className="text-xs text-amber-900">{t("row.request")}</span>
          : reg.status !== "active" && <StatusBadge status={reg.status} />}
        {reg.status === "unconfirmed" && reg.confirmationDeadline && (
          <span className="block text-xs text-gray-600 mt-0.5">{t("row.until", { date: reg.confirmationDeadline })}</span>
        )}
        {reg.status === "waiting" && reg.waitingPosition != null && (
          <span className="ml-1 text-xs text-gray-500">{t("row.position", { position: reg.waitingPosition })}</span>
        )}
      </td>
    </tr>
  )
}
