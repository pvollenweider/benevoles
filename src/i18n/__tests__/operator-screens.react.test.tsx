/**
 * @vitest-environment jsdom
 */
// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import type { ReactNode } from "react"
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react"
import type { AutoApprovalView } from "@/lib/auto-approval"
import type { OperatorLoadData } from "@/lib/operator-load"
import { textsIn, textsOf } from "../testing"
import type { Messages } from "../messages"
import { outside, PSEUDO } from "./organiser-texts"

const DAY = 24 * 60 * 60 * 1000
const NOW = new Date("2031-07-10T10:00:00Z")
const db = vi.hoisted(() => ({ organization: { findMany: vi.fn(), findUnique: vi.fn(), count: vi.fn() }, operatorLog: { findMany: vi.fn() }, videoFeedback: { groupBy: vi.fn() }, releaseCheckState: { findUnique: vi.fn() }, adminUser: { findUnique: vi.fn() }, platformSetting: { findUnique: vi.fn(async () => null), findMany: vi.fn(async () => []) } }))
const load = vi.hoisted(() => ({ report: vi.fn(), exempt: vi.fn(), deactivated: vi.fn(), health: vi.fn(), activity: vi.fn(), past: vi.fn(), session: vi.fn() }))

vi.mock("@/auth", () => ({ auth: load.session }))
vi.mock("@/lib/prisma", () => ({ prisma: db }))
vi.mock("next/navigation", () => ({ usePathname: () => "/super-admin/stats", useRouter: () => ({ refresh: vi.fn(), push: vi.fn() }), redirect: vi.fn(), notFound: vi.fn() }))
vi.mock("next/headers", () => ({ headers: async () => new Headers(), cookies: async () => ({ get: () => undefined }) }))
vi.mock("next-intl/server", () => ({ getLocale: async () => PSEUDO, getTranslations: async (view: keyof Messages) => textsOf(view, PSEUDO) }))
vi.mock("@/i18n/ViewTexts", () => ({ default: ({ children }: { children: React.ReactNode }) => children }))
vi.mock("@/lib/request-session", () => ({ requestSession: load.session }))
vi.mock("@/lib/beta-access", () => ({ readOpenBetaCapabilities: async () => [] }))
vi.mock("@/lib/health-data", () => ({ loadHealth: load.health }))
vi.mock("@/lib/usage-stats", () => ({ loadPlatformUsage: async () => ({ cumulative: [{ key: "events", value: 1 }], current: [{ key: "events_draft", value: 1 }] }), loadSignupFacts: async () => ({ validationDelays: [5_000_000] }), loadSignupSources: async () => [] }))
vi.mock("@/lib/past-event-retention-data", () => ({ observePastEvents: load.past }))
vi.mock("@/lib/operator-activity-data", () => ({ loadOperatorActivity: load.activity }))
vi.mock("@/lib/operator-load-data", () => ({ loadOperatorLoad: async () => LOAD }))
vi.mock("@/lib/org-inactivity-data", () => ({ SOON_DAYS: 90, loadInactivityReport: load.report, loadExemptOrganizations: load.exempt, loadDeactivatedForInactivity: load.deactivated }))

import { activityRows } from "@/lib/operator-activity"
import AdminNav from "@/components/admin/AdminNav"
import ProfileForm from "@/app/super-admin/profile/ProfileForm"
import SecondFactorCard from "@/app/super-admin/profile/SecondFactorCard"
import AutoApprovalSettings from "@/components/super-admin/AutoApprovalSettings"
import BetaCapabilitiesForm from "@/components/super-admin/BetaCapabilitiesForm"
import BlocklistManager from "@/components/super-admin/BlocklistManager"
import InactivityPanel from "@/components/super-admin/InactivityPanel"
import NewOrgForm from "@/components/super-admin/NewOrgForm"
import OperatorLoadChart from "@/components/super-admin/OperatorLoadChart"
import OrgDetail from "@/components/super-admin/OrgDetail"
import OrgsManager from "@/components/super-admin/OrgsManager"
import ProductUpdatesManager from "@/components/super-admin/ProductUpdatesManager"
import ReleaseBanner from "@/components/super-admin/ReleaseBanner"
import SignupSwitch from "@/components/super-admin/SignupSwitch"
import VideoFeedbackTable from "@/components/super-admin/VideoFeedbackTable"

// The super admin's screens (#1981) in the pseudo-language: a text without brackets is not in the
// catalogue. The value « mot » stands for what people wrote.
const names = ["Alix Roy", "a@x.ch", "zed", "Zed", "mot"]
const date = /^(\p{L}+ )?(1er|\d{1,2}) \p{L}+\.?( \d{2,4})?(, \d\d:\d\d)?$/u
/** The answers to « Comment avez-vous connu… », shared with the public sign-up form (signup-source.ts). */
const publicAnswers = /^(Moteur de recherche|Une autre association ou un bénévole|Réseau social|Article ou blog|Salon ou événement|Autre|Sans réponse)$/
const left = () => outside(names).filter((text) => !date.test(text) && !publicAnswers.test(text))
const show = (ui: ReactNode) => render(ui, { wrapper: textsIn(PSEUDO) })
const press = (name: RegExp) => fireEvent.click(screen.getAllByRole("button", { name })[0])
const answer = (body: unknown, status = 200) => vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } })))

beforeEach(() => {
  answer({}, 500)
  load.session.mockResolvedValue({ user: { id: "s", name: "mot", role: "super_admin" } })
})
afterEach(() => { cleanup(); vi.unstubAllGlobals(); vi.unstubAllEnvs() })

const LOAD: OperatorLoadData = {
  today: "2031-07-10",
  events: [{ id: "e1", title: "Zed", organizationName: "Zed", organizationSlug: "zed", startDate: "2031-07-10", endDate: "2031-07-10", archived: true, shifts: 2, capacity: 10, registrations: 1 }],
  days: [{ day: "2031-07-10", eventId: "e1", shifts: 2, capacity: 10, registrations: 1 }],
}
const org = (over: object = {}) => ({
  id: "o1", name: "Zed", slug: "zed", active: true, suspendedAt: null, suspensionReason: null, signupDescription: "mot", signupSource: null, signupSourceDetail: null, publicationApprovedAt: "2031-01-05T10:00:00Z", outboundEmailApprovedAt: "2031-01-05T10:00:00Z",
  autoApprovedAt: "2031-01-05T10:00:00Z", autoApprovalReviewedAt: null, createdAt: "2031-01-05T10:00:00Z", updatedAt: "2031-01-05T10:00:00Z", _count: { events: 2, admins: 1, volunteers: 3 },
  admins: [{ id: "a1", name: "Alix Roy", email: "a@x.ch", role: "mot", isActive: false, createdAt: "2031-01-05T10:00:00Z" }, { id: "a2", name: "Alix Roy", email: "a@x.ch", role: "mot", isActive: true, createdAt: "2031-01-05T10:00:00Z" }],
  ...over,
})
const hits = { key: "o1", name: "Zed", slug: "zed", queueStatus: "mot", stillHeld: 1, refusedTotal: 1, hits: [{ id: "h", label: "mot", kind: "mot", when: "mot", firstAt: "2031-01-05T10:00:00Z", lastAt: "2031-01-05T10:00:00Z", held: "mot", refused: "mot" }] }
const row = (over: object = {}) => ({ ...org(), createdLabel: "mot", activityLabel: "mot", activityTone: "soon" as const, activityRank: 1, ownerLabel: "mot", ownerAlert: true, ...over })
const approval = (over: Partial<AutoApprovalView> = {}): AutoApprovalView => ({
  state: "off", invalid: true, until: null, untilLabel: null, activatedAt: null, activatedAtLabel: null, activatedByLabel: null, budgetUsed: 0, budgetCeiling: 20, totalSinceActivation: 0, cutOffAt: null, cutOffLabel: null, cutOffUnseen: true,
  today: "2031-07-10", maxUntil: "2031-08-10", maxUntilLabel: "mot", ...over,
})
const send = { id: "s", subject: "mot", content: "mot", recipientCount: 2, successCount: 1, createdAt: "2031-01-05T10:00:00Z" }
const updates = { recipientCount: 3, initialSends: [send], drafts: [{ version: "3.0.0", date: "2031-01-05", dateLabel: "mot", subject: "mot", content: "mot" }] }

const forms: [string, ReactNode, RegExp[]][] = [
  ["the profile", <ProfileForm key="s" currentEmail="a@x.ch" />, [/Enregistrer/]],
  ["the second factor", <SecondFactorCard key="s" enabledLabel="mot" recoveryCodesLeft={1} email="a@x.ch" />, [/Créer/]],
  ["the second factor, no code left", <SecondFactorCard key="s" enabledLabel={null} recoveryCodesLeft={0} email="a@x.ch" />, []],
  ["the automatic validation, off", <AutoApprovalSettings key="s" initial={approval()} />, [/Masquer/, /Activer/]],
  ["the automatic validation, on", <AutoApprovalSettings key="s" initial={approval({ state: "on", until: "2031-07-20", untilLabel: "mot", invalid: false })} />, [/Désactiver/, /Modifier/, /Enregistrer la date/, /^.?Enregistrer\]?$/]],
  ["the beta", <BetaCapabilitiesForm key="s" capabilities={[{ id: "a", label: "mot", description: "mot", shipped: true }, { id: "b", label: "mot", description: "mot", shipped: false }]} initialOpen={[]} />, [/Enregistrer/]],
  ["the block list", <BlocklistManager key="s" initialBlocks={[{ id: "b", kind: "email", label: "a@x.ch", reason: "mot", expiresAt: null, createdAt: "2031-01-05T10:00:00Z" }]} />, [/Ajouter/, /Retirer/]],
  ["an empty block list", <BlocklistManager key="s" initialBlocks={[]} />, []],
  ["the inactivity check", <InactivityPanel key="s" orgId="o" status="mot" postponed exempt={false} applies />, [/^.?Reporter/, /Annuler/, /Ne jamais/]],
  ["the inactivity check, excluded", <InactivityPanel key="s" orgId="o" status="mot" postponed={false} exempt applies />, [/Rétablir/]],
  ["a new organisation", <NewOrgForm key="s" />, [/Créer/]],
  ["no organisation", <OrgsManager key="s" initialOrgs={[]} />, []],
  ["the organisations", <OrgsManager key="s" initialOrgs={[row(), row({ id: "o2", active: false })]} limitHits={[hits]} limitHitsZone="mot" />, [/Désactiver l'organisation/]],
  ["the organisations to reread", <OrgsManager key="s" initialOrgs={[]} filter />, []],
  ["the organisations with an event soon", <OrgsManager key="s" initialOrgs={[row()]} activityFilter />, []],
  ["the communications", <ProductUpdatesManager key="s" {...updates} />, [/Envoyer un test/, /Préremplir/, /Envoyer un test/, /Envoyer \(/]],
  ["no communication yet", <ProductUpdatesManager key="s" recipientCount={1} initialSends={[]} />, []],
  ["a new version", <ReleaseBanner key="s" currentVersion="3.0.0" latestVersion="3.1.0" releaseUrl="/x" dismissedVersion={null} />, [/Masquer/]],
  ["the sign-up switch", <SignupSwitch key="s" initial={{ open: true, closedBy: null }} />, [/Fermer/]],
  ["the sign-up switch, closed", <SignupSwitch key="s" initial={{ open: false, closedBy: "operator" }} />, [/Rouvrir/]],
  ["the sign-up switch, closed by the server", <SignupSwitch key="s" initial={{ open: false, closedBy: "config" }} />, []],
  ["the videos", <VideoFeedbackTable key="s" rows={[{ videoId: "zed", title: null, revision: 1, current: false, yes: 0, no: 0, total: 0 }, { videoId: "zed", title: "mot", revision: 2, current: true, yes: 1, no: 1, total: 2 }]} initialSort={{ col: null, dir: "asc" }} />, []],
  ["an organisation", <OrgDetail key="s" org={org()} cumulative={[{ key: "events", value: 2 }]} frontDeskCount={2} zone="mot" limitHits={{ group: hits, zone: "mot", truncated: false }} recentBatches={[{ id: "b", line: "mot", createdAt: "2031-01-05T10:00:00Z", heldSentence: "mot", failed: false }]} adminEmails={{ rows: [{ dateTime: "2031-01-05", dateLabel: "mot", kindLabel: "mot", accepted: 1, failed: 1 }], days: 30, zone: "mot" }} />, [/Marquer/, /Renvoyer/, /^.?Désactiver/, /Annuler/, /Suspendre/, /^.?Suspendre\]?$/]],
  ["an organisation to validate", <OrgDetail key="s" org={org({ publicationApprovedAt: null, outboundEmailApprovedAt: null, autoApprovedAt: null, admins: [] })} cumulative={[]} />, [/Refuser/]],
  ["a suspended organisation", <OrgDetail key="s" org={org({ active: false, suspendedAt: "2031-01-05T10:00:00Z", suspensionReason: "mot", autoApprovalReviewedAt: "2031-01-05T10:00:00Z" })} cumulative={[]} />, [/Lever/]],
  ["the load of the days to come", <OperatorLoadChart key="s" data={LOAD} />, [/^.?Zed/, /Revenir/, /6 mois/, /^.?Zed/, /Revenir/]],
  ["the navigation", <AdminNav key="s" userName="mot" role="super_admin" pendingSpaces={2} />, [/Rechercher/, /Super Admin/, /^mot/, /Menu/]],
  ["no load", <OperatorLoadChart key="s" data={{ ...LOAD, events: [], days: [] }} />, []],
]

describe("the super admin's forms and tables have no text outside the catalogue", () => {
  it.each(forms)("%s", async (_name, ui, buttons) => {
    show(ui)
    const seen = [left()]
    for (const button of buttons) {
      press(button)
      seen.push(left())
      await waitFor(() => expect(screen.queryByRole("button", { name: /…\]$/ })).toBeNull())
      seen.push(left())
    }
    expect(seen).toEqual(seen.map(() => []))
  })
})

describe("the super admin's pages have no text outside the catalogue", () => {
  const check = async (page: Promise<ReactNode>) => {
    show(await page)
    expect(left()).toEqual([])
    cleanup()
  }

  it("the frame, with spaces to validate", async () => {
    db.organization.count.mockResolvedValue(2)
    const { default: Layout } = await import("@/app/super-admin/layout")
    await check(Layout({ children: null }))
  })

  it("the beta, the journal, the videos and another organisation's link", async () => {
    const [beta, journal, videos, useOrg] = await Promise.all([import("@/app/super-admin/beta/page"), import("@/app/super-admin/journal/page"), import("@/app/super-admin/video-feedback/page"), import("@/app/super-admin/use-org/[id]/page")])
    db.organization.findMany.mockResolvedValueOnce([])
    await check(beta.default())
    db.operatorLog.findMany.mockResolvedValueOnce([])
    await check(journal.default())
    db.operatorLog.findMany.mockResolvedValueOnce([{ id: "l", createdAt: NOW, action: "mot", target: "mot", detail: null, actorLabel: null }])
    await check(journal.default())
    db.videoFeedback.groupBy.mockResolvedValueOnce([])
    show(await videos.default({ searchParams: Promise.resolve({}) }))
    expect(left().filter((text) => /[Aa]vis|réponse|[Vv]idéo régénérée/.test(text))).toEqual([])
    cleanup()
    db.organization.findUnique.mockResolvedValueOnce({ id: "o", name: "Zed" })
    await check(useOrg.default({ params: Promise.resolve({ id: "o" }), searchParams: Promise.resolve({}) }))
  })

  it("the health of the service", async () => {
    const { default: Page } = await import("@/app/super-admin/health/page")
    for (const gitSha of [null, "0123456789"]) {
      load.health.mockResolvedValueOnce({ items: [{ id: "database", label: "mot", level: "ok", detail: "mot" }], version: "3.0.0", gitSha, migrations: null, checkedAt: NOW })
      await check(Page())
    }
  })

  it("the statistics", async () => {
    const { default: Page } = await import("@/app/super-admin/stats/page")
    const event = { id: "e", organizationName: "Zed", organizationSlug: "zed", title: "Zed", startDate: NOW, endDate: NOW, situation: "now", roles: 1, shifts: 1, registrations: 1, capacity: 0, fillPercent: null }
    for (const nextEvents of [[event], []]) {
      load.activity.mockResolvedValueOnce({ generatedAt: NOW, counts: { now: 1, startingWithin7: 1, startingWithin30: 1, registrationsOpenNow: 1, registrationOpeningsNext7Days: 1 }, activity: { rows: activityRows({ lastHour: 1, previousHour: 0, last24h: 1, previous24h: 2, last7d: 3, previous7d: 3 }), busiestHour: nextEvents.length ? { hour: "2031-07-09T18", count: 2 } : null, outboxWaiting: 0 }, nextEvents })
      load.past.mockResolvedValueOnce([{ organizationId: "o", organizationName: "Zed", events: 1, registrations: 1, members: 1, membersOnlyOld: 1, answers: 1, invites: 1, sectorLeaders: 1 }])
      await check(Page())
    }
  })

  it("the inactive organisations, checked or only observed", async () => {
    const { default: Page } = await import("@/app/super-admin/inactivity/page")
    const at = (days: number) => new Date(Date.now() + days * DAY)
    const base = { slug: "zed", name: "Zed", lastActivityAt: null, lastEventEnd: at(-900), everUsed: false, activeAdmins: 0, reachability: { active: 0, toVerify: 0 }, noticeAt: null, stepCount: 0, timeZone: "Europe/Paris", procedure: null }
    const due = { state: "due", step: "first", firstEmailAt: at(-3), nextStep: null }
    const step = { step: "first", queuedAt: at(-3), confirmedAt: at(-3), recipients: 1, plannedAt: at(90) }
    const procedure = { due: true, noticeAt: at(-3), steps: [step], waiting: 0, plannedAt: at(90), timeZone: "Europe/Paris" }
    const rows = [
      { ...base, id: "4", postponedUntil: null, reachability: { active: 2, toVerify: 1 }, assessment: due, procedure },
      { ...base, id: "5", postponedUntil: null, reachability: { active: 1, toVerify: 1 }, assessment: due, procedure: { ...procedure, steps: [] } },
      { ...base, id: "1", postponedUntil: at(30), assessment: { state: "active", firstEmailAt: at(3) } },
      { ...base, id: "2", postponedUntil: null, assessment: due },
      { ...base, id: "3", postponedUntil: null, assessment: { ...due, nextStep: { key: "second", at: at(20) } } },
    ]
    for (const [mode, listed] of [["on", rows], ["report", rows], ["report", []], ["off", []]] as const) {
      vi.stubEnv("ORG_INACTIVITY", mode)
      load.report.mockResolvedValueOnce(listed)
      load.exempt.mockResolvedValueOnce([{ id: "x", slug: "zed", name: "Zed" }])
      load.deactivated.mockResolvedValueOnce([{ id: "d", slug: "zed", name: "Zed", inactivityDeactivatedAt: at(-400) }, { id: "e", slug: "zed", name: "Zed", inactivityDeactivatedAt: at(-1) }])
      await check(Page())
    }
  })
})
