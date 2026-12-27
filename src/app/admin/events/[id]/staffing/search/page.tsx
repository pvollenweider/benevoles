// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import type { Metadata } from "next"
import Link from "next/link"
import { notFound, redirect } from "next/navigation"
import { getOrgContext } from "@/lib/auth-guard"
import { loadOpenShiftsContext } from "@/lib/open-shifts-data"
import { acceptsRegistrations, formatDay } from "@/lib/registration-window"
import ReplacementCallPanel from "@/components/admin/ReplacementCallPanel"
import OpenShiftsFinder from "@/components/admin/OpenShiftsFinder"
import { replacementShiftViews } from "@/lib/replacement-send-server"
import HelpLink from "@/components/admin/HelpLink"
import { localDay } from "@/lib/day-of"
import { orgTimeZone } from "@/lib/time-zone"

export const dynamic = "force-dynamic"
export const metadata: Metadata = { title: "Chercher des bénévoles" }

const linkClass =
  "font-medium text-blue-700 underline underline-offset-2 hover:text-blue-900 rounded focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600"

/**
 * « Chercher des bénévoles » (#566): from the underfilled shifts of « Où manque-t-il du monde ? »,
 * the members to write to, picked by hand, and one email each listing the open shifts.
 */
export default async function OpenShiftsSearchPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ shift?: string | string[] }> }) {
  const ctx = await getOrgContext()
  if (!ctx) redirect("/admin/login")
  const { id } = await params
  const q = await searchParams

  const data = await loadOpenShiftsContext(ctx.db, id)
  if (!data) notFound()
  const { event } = data
  const asked = new Set(Array.isArray(q.shift) ? q.shift : q.shift ? [q.shift] : [])
  const initialShiftIds = data.openShifts.filter((s) => asked.has(s.id)).map((s) => s.id)
  const base = `/admin/events/${event.id}`
  const timeZone = orgTimeZone(event.organization)
  // Shifts of roles assigned by the organisation only (#1145), left out: where they went, with a way to act.
  const leftOut = data.assignedOnlyLeftOut
  const assignedOnlyNote = leftOut > 0 && (
    <p role="note" className="text-sm text-gray-700">
      {leftOut > 1
        ? `${leftOut} créneaux de postes attribués par l'organisation ne sont pas proposés ici : `
        : "1 créneau d'un poste attribué par l'organisation n'est pas proposé ici : "}
      ajoutez les personnes à la main depuis les <Link href={`${base}/registrations`} className={linkClass}>inscriptions</Link>.
    </p>
  )

  // Shifts beyond the rolling window (#1922), left out: nobody could take them yet.
  const windowNote = data.beyondWindow && (
    <p role="note" className="text-sm text-gray-700">
      {data.beyondWindow.count > 1
        ? `${data.beyondWindow.count} créneaux après le ${formatDay(data.beyondWindow.horizon)} ne sont pas proposés ici : `
        : `1 créneau après le ${formatDay(data.beyondWindow.horizon)} n'est pas proposé ici : `}
      les créneaux ouvrent aux inscriptions {data.beyondWindow.weeks} semaine{data.beyondWindow.weeks > 1 ? "s" : ""} à l&apos;avance.
    </p>
  )

  const calls = event.replacementCallsEnabled && event.publicStatus === "published" ? await replacementShiftViews(ctx.db, data) : null
  // Its own list: a call may name a shift beyond the rolling window, which the finder leaves out.
  const calledFor = calls?.filter((s) => asked.has(s.id))
  const finderIntro = (
    <p className="text-sm text-gray-700 mt-1">
      Choisissez les créneaux à compléter, puis cochez les membres à qui les proposer. Personne n&apos;est coché d&apos;avance et rien ne part sans votre confirmation. Chaque personne reçoit un seul email avec les créneaux qui la concernent et son lien pour s&apos;inscrire.
    </p>
  )

  return (
    <div className="space-y-6 max-w-3xl">
      <div>
        <h1 id="page-heading" tabIndex={-1} className="text-2xl font-bold text-gray-900 focus:outline-none">Chercher des bénévoles</h1>
        <HelpLink route="/admin/events/[id]/staffing/search" />
        {!calls && finderIntro}
      </div>

      {/* Always at this place in the tree: its result survives a refresh that leaves no open shift. */}
      {calls && (
        <ReplacementCallPanel
          eventId={event.id}
          shifts={calls}
          poolSize={data.replacementPool.length}
          initialShiftId={calledFor?.length === 1 ? calledFor[0].id : undefined}
          timeZone={timeZone}
        />
      )}
      {calls && data.openShifts.length > 0 && (
        <div>
          <h2 className="text-lg font-semibold text-gray-900">Choisir vous-même à qui écrire</h2>
          {finderIntro}
        </div>
      )}

      {data.openShifts.length === 0 ? (
        leftOut > 0 || data.beyondWindow ? (
          <>
            <p className="text-sm text-gray-700">Aucun créneau à proposer ici.</p>
            {assignedOnlyNote}
            {windowNote}
          </>
        ) : (
          <p className="text-sm text-gray-700">Aucun créneau à compléter pour l&apos;instant : tous les créneaux ouverts sont complets.</p>
        )
      ) : (
        <>
          {assignedOnlyNote}
          {windowNote}
          {!acceptsRegistrations(event) && (
            <p role="note" className="text-sm text-amber-900 bg-amber-50 border border-amber-300 rounded-lg px-3 py-2 forced-colors:border-[CanvasText]">
              Les inscriptions ne sont pas ouvertes pour cet événement : vous pouvez préparer votre choix, mais l&apos;envoi sera refusé tant qu&apos;elles ne le sont pas.{" "}
              <Link href={`${base}/edit`} className={linkClass}>Modifier les informations de l&apos;événement</Link>
            </p>
          )}
          <OpenShiftsFinder
            eventId={event.id}
            shifts={data.openShifts}
            eventShifts={data.eventShifts}
            members={data.members}
            registrations={data.registrations}
            invites={data.invites}
            declines={data.declines}
            absences={data.absences}
            tags={data.tags}
            initialShiftIds={initialShiftIds}
            today={localDay(new Date(), timeZone)}
            timeZone={timeZone}
            eventOverlapsAllowed={event.overlapsAllowed}
            nested={!!calls}
          />
        </>
      )}
    </div>
  )
}
