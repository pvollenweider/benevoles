"use client"

import { useCallback, useEffect, useRef, useState } from "react"
import { flushSync } from "react-dom"
import { useParams } from "next/navigation"
import { fmtRange } from "@/lib/gantt-utils"
import { formatCalendarDay, slugify } from "@/lib/utils"
import PublicFooter from "@/components/PublicFooter"
import OrgUnavailableNotice from "@/components/public/OrgUnavailableNotice"
import { isOrgUnavailable, orgUnavailableContact } from "@/lib/org-lifecycle"
import { orgPageFooterSite } from "@/lib/urls"
import { spokenStaffingState, staffingStateText, type StaffingState } from "@/lib/staffing"
import { isTokenShaped, tokenPath } from "@/lib/token-path"
import { mailtoHref } from "@/lib/email-address"
import { telHref } from "@/lib/shift-info"
import SectorLeaderRoster, { type RosterRegistration, type RosterStaffing } from "@/components/public/SectorLeaderRoster"
import { leaderRosterCount } from "@/lib/leader-roster"
import { titleWithSiteName } from "@/lib/document-title"
import { announce } from "@/lib/announce"
import { availabilityLinkFailure } from "@/lib/availability-link-failure"
import LinksToPages from "@/components/ReadBeforeLinks"

type RegistrationItem = {
  id: string
  status: string
  comment: string | null
  volunteer: { firstName: string; lastName: string; email: string | null; phone: string; phones?: { phone: string; note: string | null }[] }
  shift: { label: string; date: string; startTime: string; endTime: string }
}

/** A shift of the role with a minimum of people (#949) and where it stands. */
type StaffingItem = {
  label: string; date: string; startTime: string; endTime: string
  capacity: number; minVolunteers: number; active: number; state: StaffingState
}

type PageData = {
  event: { title: string; slug: string }
  roleName: string
  /** Since #1169: one poste or one sector, the h1, and the postes of the scope. */
  scope?: { kind: "poste" | "sector"; name: string }
  heading?: string
  postes?: string[]
  leaderName: string
  /** Pages attached to a poste of the scope (#1324): title and URL only. */
  readBefore?: { title: string; url: string }[]
  registrations: RegistrationItem[]
  staffing?: StaffingItem[]
}

const shiftKey = (s: { label: string; date: string; startTime: string }) => `${s.label}__${s.date}__${s.startTime}`


/** The pages attached to the postes the leader covers (#1324), one link per page. */
function ReadBeforeLinks({ pages }: { pages?: { title: string; url: string }[] }) {
  if (!pages || pages.length === 0) return null
  return (
    <section aria-labelledby="leader-read-before" className="bg-white rounded-xl border border-gray-200 p-4">
      <h2 id="leader-read-before" className="text-sm font-semibold text-gray-900">À lire avant les créneaux</h2>
      <p className="text-xs text-gray-600 mt-0.5">{pages.length > 1 ? "Les bénévoles de vos postes reçoivent ces liens avec leur confirmation et leurs rappels." : "Les bénévoles de vos postes reçoivent ce lien avec leur confirmation et leurs rappels."}</p>
      <LinksToPages pages={pages} className="mt-1" />
    </section>
  )
}

/** « 2/4 · minimum atteint », « 1/4 · sous le minimum (2) » (#949), read « 2 inscrits sur 4, minimum atteint ». */
function StaffingLine({ s }: { s: StaffingItem }) {
  const text = staffingStateText(s, s.state)
  if (!text) return null
  const below = s.state === "below_minimum"
  return (
    <p className={`text-xs mt-0.5 ${below ? "font-semibold text-red-800" : "text-gray-700"}`}>
      <span aria-hidden="true">{below ? "⚠ " : ""}{s.active}/{s.capacity} · {text}</span>
      <span className="sr-only">{s.active} inscrit{s.active > 1 ? "s" : ""} sur {s.capacity}, {spokenStaffingState(s, s.state)}</span>
    </p>
  )
}

type ShiftGroup = {
  key: string
  label: string
  date: string
  startTime: string
  endTime: string
  registrations: RegistrationItem[]
}

function groupByShift(registrations: RegistrationItem[]): ShiftGroup[] {
  const groups = new Map<string, ShiftGroup>()
  for (const reg of registrations) {
    const key = shiftKey(reg.shift)
    let group = groups.get(key)
    if (!group) {
      group = { key, label: reg.shift.label, date: reg.shift.date, startTime: reg.shift.startTime, endTime: reg.shift.endTime, registrations: [] }
      groups.set(key, group)
    }
    group.registrations.push(reg)
  }
  return Array.from(groups.values())
}

/**
 * Why the page could not be shown (#1593). Only a 404 means the link is dead: too many attempts,
 * a server error or a lost connection keep the link and offer to try again.
 */
type Failure = { kind: "not_found"; message: string | null } | { kind: "too_many" | "unavailable" | "offline" }
type Loaded = { data: PageData } | { failure: Failure } | { orgUnavailable: { contact: string | null } }

const FAILURE_TITLE: Record<Failure["kind"], string> = {
  not_found: "Lien introuvable",
  too_many: "Trop de tentatives",
  unavailable: "Page indisponible pour le moment",
  offline: "Connexion impossible",
}

const FAILURE_TEXT: Record<Exclude<Failure["kind"], "not_found">, string> = {
  too_many: "Ce lien a été ouvert trop de fois en peu de temps. Attendez quelques minutes, puis réessayez.",
  unavailable: "La page n'a pas pu être chargée. Le problème ne vient pas de votre lien, gardez-le\u00a0: réessayez dans quelques minutes.",
  offline: "La page n'a pas pu être chargée : vérifiez votre connexion à internet, puis réessayez.",
}

export default function SectorLeaderPage() {
  const params = useParams()
  const token = params.token as string

  const [data, setData] = useState<PageData | null>(null)
  // Not shaped like a token: no request, the page says the link is invalid straight away.
  const [loading, setLoading] = useState(() => isTokenShaped(token))
  const [failure, setFailure] = useState<Failure | null>(null)
  // The organisation is deactivated or suspended: a page of its own, without any of the roster.
  const [orgUnavailable, setOrgUnavailable] = useState<{ contact: string | null } | null>(null)
  const [retrying, setRetrying] = useState(false)
  const [retryStatus, setRetryStatus] = useState("")
  const [retried, setRetried] = useState(false)
  const failureTitleRef = useRef<HTMLHeadingElement>(null)
  const url = tokenPath("/api/public/leader", token)

  /** What the link gives: the page, or why not (#1593); nothing is set here, so it can run from an effect. */
  const fetchPage = useCallback(async (): Promise<Loaded> => {
    try {
      const r = await fetch(url!)
      const d = await r.json().catch(() => ({}))
      if (isOrgUnavailable(d)) return { orgUnavailable: { contact: orgUnavailableContact(d) } }
      if (!r.ok || d.error) {
        const kind = r.ok ? "not_found" : availabilityLinkFailure(r.status)
        return { failure: kind === "not_found" ? { kind, message: typeof d.error === "string" ? d.error : null } : { kind } }
      }
      return { data: d as PageData }
    } catch {
      return { failure: { kind: "offline" } }
    }
  }, [url])

  const apply = useCallback((loaded: Loaded) => {
    if ("data" in loaded) { setFailure(null); setData(loaded.data) }
    else if ("failure" in loaded) setFailure(loaded.failure)
    else setOrgUnavailable(loaded.orgUnavailable)
    setLoading(false)
  }, [])

  useEffect(() => {
    if (!url) return
    let live = true
    void fetchPage().then((loaded) => { if (live) apply(loaded) })
    return () => { live = false }
  }, [url, fetchPage, apply])

  useEffect(() => {
    if (data) document.title = titleWithSiteName(data.heading ?? `Responsable · ${data.roleName}`)
    else if (failure) document.title = titleWithSiteName(FAILURE_TITLE[failure.kind])
  }, [data, failure])

  async function retry() {
    if (retrying) return
    setRetrying(true)
    setRetried(true)
    setRetryStatus("")
    const loaded = await fetchPage()
    // Rendered now, so the focus below finds the new page's title.
    flushSync(() => { apply(loaded); setRetrying(false) })
    const ok = !("failure" in loaded) || loaded.failure.kind === "not_found"
    // The page that replaced the button (the roster, a dead link): focus on its title.
    if (ok) {
      const title = failureTitleRef.current ?? document.querySelector<HTMLElement>("main h1")
      if (title && !title.hasAttribute("tabindex")) title.setAttribute("tabindex", "-1")
      title?.focus()
      return
    }
    announce(setRetryStatus, "Toujours impossible de charger la page. Réessayez dans un moment.")
  }

  if (loading) return <div role="status" className="flex items-center justify-center min-h-screen text-gray-500">Chargement…</div>

  if (orgUnavailable) return <OrgUnavailableNotice audience="leader" contact={orgUnavailable.contact} focusHeading={retried} />

  if (failure || !data) {
    // A value that is not a token makes no request: the link is invalid straight away.
    const f: Failure = failure ?? { kind: "not_found", message: null }
    return (
      <main className="min-h-screen bg-gray-50 flex items-center justify-center px-4">
        <div className="max-w-md w-full bg-white rounded-2xl border border-gray-200 p-8 text-center space-y-3" data-leader-failure={f.kind}>
          <h1 ref={failureTitleRef} tabIndex={-1} className="text-lg font-semibold text-gray-700 outline-none">{FAILURE_TITLE[f.kind]}</h1>
          {f.kind === "not_found" ? (
            <p className="text-sm text-gray-500">{f.message ?? "Ce lien n'est plus valide."}</p>
          ) : (
            <>
              <p className="text-sm text-gray-700">{FAILURE_TEXT[f.kind]}</p>
              <button
                type="button"
                onClick={() => void retry()}
                aria-disabled={retrying || undefined}
                className="min-h-11 rounded-xl bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700 aria-disabled:cursor-wait focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600"
              >
                {retrying ? "Nouvelle tentative…" : "Réessayer"}
              </button>
              <p role="status" className={retryStatus ? "text-sm text-gray-800" : "sr-only"}>{retryStatus}</p>
            </>
          )}
        </div>
      </main>
    )
  }

  // A sector leader (#1169): every poste of the sector, grouped by poste, with a day filter.
  if (data.scope?.kind === "sector") {
    return (
      <>
      <main className="flex-1 bg-gray-50 px-4 py-10">
        <SectorLeaderRoster
          heading={data.heading ?? `Responsable · ${data.roleName}`}
          eventTitle={data.event.title}
          postes={data.postes ?? []}
          registrations={data.registrations as unknown as RosterRegistration[]}
          staffing={(data.staffing ?? []) as unknown as RosterStaffing[]}
          readBefore={data.readBefore}
        />
      </main>
      <div className="px-4"><PublicFooter site={orgPageFooterSite()} /></div>
      </>
    )
  }

  const groups = groupByShift(data.registrations)
  const staffingByKey = new Map((data.staffing ?? []).map((s) => [shiftKey(s), s]))
  const belowMinimum = (data.staffing ?? []).filter((s) => s.state === "below_minimum")
  // People, not registrations (#1594): one person on two shifts counts once, as in the sector view;
  // people on a waiting list count too, as they do there.
  const peopleCount = leaderRosterCount(data.registrations)

  return (
    <>
    <main className="flex-1 bg-gray-50 px-4 py-10">
      <div className="max-w-lg mx-auto space-y-4">
        <div>
          <p className="text-sm text-gray-500">{data.event.title}</p>
          <h1 className="text-xl font-bold text-gray-900">{data.heading ?? `Responsable · ${data.roleName}`}</h1>
          <p className="text-sm text-gray-600 mt-1">
            {peopleCount} bénévole{peopleCount > 1 ? "s" : ""} inscrit{peopleCount > 1 ? "s" : ""}
          </p>
        </div>

        <ReadBeforeLinks pages={data.readBefore} />

        {/* Shifts below their minimum (#949), those without anyone included: what to fill first. */}
        {belowMinimum.length > 0 && (
          <section aria-labelledby="below-minimum-heading" className="bg-white rounded-xl border border-red-200 p-4">
            <h2 id="below-minimum-heading" className="font-medium text-gray-900 text-sm">
              <span aria-hidden="true">⚠ </span>{belowMinimum.length > 1 ? `${belowMinimum.length} créneaux sous leur minimum` : "1 créneau sous son minimum"}
            </h2>
            <p className="text-xs text-gray-600 mt-0.5">Sous ce nombre de personnes, le créneau ne peut pas tourner.</p>
            <ul role="list" className="mt-2 space-y-1 text-sm text-gray-900">
              {belowMinimum.map((s) => (
                <li key={shiftKey(s)}>
                  {s.label}, {formatCalendarDay(s.date)} · {fmtRange(s.startTime, s.endTime)}
                  <StaffingLine s={s} />
                </li>
              ))}
            </ul>
          </section>
        )}

        {groups.length === 0 ? (
          <div className="bg-white rounded-2xl border border-gray-200 p-8 text-center text-gray-500 text-sm">
            Personne n&apos;est encore inscrit·e sur ce poste.
          </div>
        ) : (
          <div className="space-y-4">
            {groups.map((group) => {
              const date = formatCalendarDay(group.date)
              // Shift labels are free text — HTML ids can't contain whitespace, hence slugify().
              const headingId = `shift-${slugify(group.key) || "creneau"}`
              return (
                <section key={group.key} className="bg-white rounded-xl border border-gray-200 p-4" aria-labelledby={headingId}>
                  <h2 id={headingId} className="font-medium text-gray-900 text-sm">{group.label}</h2>
                  <p className={`text-xs text-gray-500 mt-0.5 ${staffingByKey.has(group.key) ? "" : "mb-3"}`}>{date} · {fmtRange(group.startTime, group.endTime)}</p>
                  {staffingByKey.has(group.key) && <div className="mb-3"><StaffingLine s={staffingByKey.get(group.key)!} /></div>}
                  <ul className="space-y-2" role="list">
                    {group.registrations.map((reg) => (
                      <li key={reg.id} className="border-t border-gray-100 pt-2 first:border-t-0 first:pt-0">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-sm text-gray-900">{reg.volunteer.firstName} {reg.volunteer.lastName}</span>
                          {reg.status === "waiting" && (
                            <span className="text-xs text-amber-700 bg-amber-50 border border-amber-200 rounded-full px-2 py-0.5 flex-shrink-0">Liste d&apos;attente</span>
                          )}
                        </div>
                        <div className="text-xs text-gray-500 mt-0.5 flex flex-wrap gap-x-3">
                          {mailtoHref(reg.volunteer.email) ? (
                            <a href={mailtoHref(reg.volunteer.email)!} className="hover:text-blue-600 underline-offset-2 hover:underline">{reg.volunteer.email}</a>
                          ) : reg.volunteer.email && <span>{reg.volunteer.email}</span>}
                          {(reg.volunteer.phones ?? (reg.volunteer.phone ? [{ phone: reg.volunteer.phone, note: null }] : [])).map((l) => (
                            <span key={l.phone} className="text-gray-700">
                              {l.note ? `${l.note} : ` : ""}
                              {telHref(l.phone) !== "tel:" ? (
                                <a href={telHref(l.phone)} className="inline-block py-1 underline-offset-2 hover:text-blue-600 hover:underline">{l.phone}</a>
                              ) : l.phone}
                            </span>
                          ))}
                        </div>
                        {reg.comment && <p className="text-xs text-gray-700 mt-1 italic">Commentaire écrit lors de l’inscription : « {reg.comment} »</p>}
                      </li>
                    ))}
                  </ul>
                </section>
              )
            })}
          </div>
        )}
      </div>
    </main>
    {/* After </main>: a footer inside main loses its contentinfo role. */}
    <div className="px-4"><PublicFooter site={orgPageFooterSite()} /></div>
    </>
  )
}
