/**
 * @vitest-environment jsdom
 */
// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { afterEach, beforeEach, expect, it, vi } from "vitest"
import type { ReactNode } from "react"
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react"
import AcceptInvitePage from "@/app/admin/accept-invite/page"
import ForgotPasswordPage from "@/app/admin/forgot-password/page"
import LoginForm from "@/app/admin/login/LoginForm"
import ReactivatePage from "@/app/admin/reactivate/page"
import ResetPasswordPage from "@/app/admin/reset-password/page"
import ActivityLog from "@/components/admin/ActivityLog"
import AdminsManager from "@/components/admin/AdminsManager"
import ChangePasswordForm from "@/components/admin/ChangePasswordForm"
import InvalidKeepLink from "@/components/admin/InvalidKeepLink"
import InvalidReactivationLink from "@/components/admin/InvalidReactivationLink"
import KeepConfirm from "@/components/admin/KeepConfirm"
import McpAssistantsPanel from "@/components/admin/McpAssistantsPanel"
import McpConsentForm from "@/components/admin/McpConsentForm"
import MessageTemplatesManager from "@/components/admin/messages/MessageTemplatesManager"
import NotificationSettingsForm from "@/components/admin/NotificationSettingsForm"
import OrgBetaForm from "@/components/admin/OrgBetaForm"
import OrgCharterForm from "@/components/admin/OrgCharterForm"
import OrgEventKindDefaultForm from "@/components/admin/OrgEventKindDefaultForm"
import OrgHourRateForm from "@/components/admin/OrgHourRateForm"
import OrgLogoForm from "@/components/admin/OrgLogoForm"
import OrgNameForm from "@/components/admin/OrgNameForm"
import OrgPublicTitleForm from "@/components/admin/OrgPublicTitleForm"
import OrgRegistrantWordForm from "@/components/admin/OrgRegistrantWordForm"
import OrgRosterDefaultForm from "@/components/admin/OrgRosterDefaultForm"
import OrgSectorsDefaultForm from "@/components/admin/OrgSectorsDefaultForm"
import OrgShiftSwapsDefaultForm from "@/components/admin/OrgShiftSwapsDefaultForm"
import OrgSlugForm from "@/components/admin/OrgSlugForm"
import OrgTimeZoneForm from "@/components/admin/OrgTimeZoneForm"
import OrgWorkloadDefaultForm from "@/components/admin/OrgWorkloadDefaultForm"
import OutboxRetryButton from "@/components/admin/OutboxRetryButton"
import ReactivateConfirm from "@/components/admin/ReactivateConfirm"
import TeamCalendarCard from "@/components/admin/TeamCalendarCard"
import TwoFactorStep from "@/components/second-factor/TwoFactorStep"
import { DEFAULT_NOTIFICATION_SETTINGS } from "@/lib/notification-settings"
import activityLog from "../../../messages/fr/settings/activity-log.json"
import { textsIn } from "../testing"
import { outside, PSEUDO } from "./organiser-texts"

const link = vi.hoisted(() => ({ token: "" }))
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn(), refresh: vi.fn(), replace: vi.fn() }), useSearchParams: () => new URLSearchParams(link.token ? { token: link.token } : {}) }))
vi.mock("next-auth/react", () => ({ signIn: vi.fn(async () => ({ error: "CredentialsSignin" })), signOut: vi.fn() }))

// The settings, the account and the sign-in pages (#1981), in the pseudo-language: a text without
// brackets is not in the catalogue.
const names = ["Alix Roy", "Max Lo", "a@x.ch", "b@x.ch", "zed.ch", "Zed", "zed", "bar", "mot", "Europe/Zurich", "Europe/Paris", "CHF", "EUR", "ABCD EFGH"]
const show = (ui: ReactNode) => render(ui, { wrapper: textsIn(PSEUDO) })
const press = (name: string | RegExp) => fireEvent.click(screen.getAllByRole("button", { name })[0])
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } })
const answer = (body: unknown, status = 200) => vi.stubGlobal("fetch", vi.fn(async () => json(body, status)))

Element.prototype.scrollIntoView = vi.fn()
beforeEach(() => { link.token = ""; answer({}, 500) })
afterEach(() => { cleanup(); vi.unstubAllGlobals() })

const admin = (id: string, over: object = {}) => ({ id, name: "Alix Roy", email: "a@x.ch", role: "admin", isActive: true, createdAt: "2031-01-05T10:00:00.000Z", pending: false, ...over })
const template = { id: "t1", name: "mot", category: "zed", subject: "mot", body: "mot" }
const grant = (id: string, over: object = {}) => ({ id, clientName: "Zed", clientHost: "zed.ch", rights: ["mot"], grantedBy: "Alix Roy", mine: true, createdLabel: "mot", lastUsedLabel: null, ...over })
const address = { https: "mot", webcal: "mot" }
const enrol = { mode: "enrol", email: "a@x.ch", destination: "/", secret: "ABCDEFGH", secretFormatted: "ABCD EFGH", uri: "otpauth:x", qrSvg: "<svg></svg>" } as const

/** What each screen shows, and the buttons that open its panels. */
const screens: [string, ReactNode, RegExp[]][] = [
  ["the organisation's name", <OrgNameForm key="s" initialName="Zed" />, [/Enregistrer/]],
  ["the logo", <OrgLogoForm key="s" initialLogo={{ url: "/logo", width: 10, height: 10 } as never} organizationName="Zed" />, [/Retirer/]],
  ["no logo", <OrgLogoForm key="s" initialLogo={null} organizationName="Zed" />, []],
  ["the public title", <OrgPublicTitleForm key="s" initialTitle="mot" defaultTitle="Zed" />, [/Enregistrer/, /Rétablir/]],
  ["the address", <OrgSlugForm key="s" initialSlug="zed" initialHistory={[{ slug: "bar", createdAt: "2031-01-05T10:00:00.000Z" }]} initialHasPublishedEvents baseDomain="zed.ch" />, [/Modifier/, /Supprimer/]],
  ["the time zone", <OrgTimeZoneForm key="s" initialTimeZone="" defaultTimeZone="Europe/Zurich" choices={["Europe/Zurich", "Europe/Paris"]} />, [/Enregistrer/]],
  ["the volunteers' agreement", <OrgCharterForm key="s" initialCharter="mot" initialHasOrgInsurance={false} initialVolunteerConventionEnabled />, []],
  ["the word for the people", <OrgRegistrantWordForm key="s" initialValue="benevole" />, [/Enregistrer/]],
  ["the type of the new events", <OrgEventKindDefaultForm key="s" initialValue="benevolat" />, [/Enregistrer/]],
  ["who is signed up", <OrgRosterDefaultForm key="s" initialValue />, [/Enregistrer/]],
  ["the hourly rate", <OrgHourRateForm key="s" initial={{ cents: 2850, currency: "CHF", setAt: "2031-01-05T10:00:00.000Z" }} timeZone="Europe/Zurich" />, [/Enregistrer/]],
  ["the shift swaps", <OrgShiftSwapsDefaultForm key="s" initialValue />, [/Enregistrer/]],
  ["the workload", <OrgWorkloadDefaultForm key="s" initial={{ enabled: true, values: {} as never }} />, [/Reprendre/, /Retirer/]],
  ["the sectors", <OrgSectorsDefaultForm key="s" initialValue available={false} />, [/Enregistrer/]],
  ["the beta", <OrgBetaForm key="s" initial={{ optedIn: true, optedInAt: "2031-01-05T10:00:00.000Z", optedInByName: "Alix Roy" }} capabilities={[]} timeZone="Europe/Zurich" contact="a@x.ch" />, []],
  ["the team", <AdminsManager key="s" initialAdmins={[admin("a1"), admin("a2", { name: "Max Lo", email: "b@x.ch", role: "organizer", pending: true })]} currentEmail="a@x.ch" canManage canInvite />, [/Inviter/, /invitation/]],
  ["the team for an organiser", <AdminsManager key="s" initialAdmins={[admin("a1")]} currentEmail="b@x.ch" canManage={false} canInvite={false} />, []],
  ["the emails' settings", <NotificationSettingsForm key="s" initialSettings={DEFAULT_NOTIFICATION_SETTINGS} initialReplyTo="a@x.ch" adminEmail="a@x.ch" />, [/Enregistrer/, /test/]],
  ["the emails' settings without an address", <NotificationSettingsForm key="s" initialSettings={DEFAULT_NOTIFICATION_SETTINGS} initialReplyTo={null} adminEmail={null} />, []],
  ["an email to send again", <OutboxRetryButton key="s" id="o1" recipient="a@x.ch" canRetry />, [/Renvoyer/]],
  ["the message templates", <MessageTemplatesManager key="s" initialTemplates={[template]} libraryPreviews={{}} />, [/Nouveau modèle/, /Enregistrer/, /Annuler/, /^.?Modifier/, /^.?Supprimer/]],
  ["no message template", <MessageTemplatesManager key="s" initialTemplates={[]} libraryPreviews={{}} />, []],
  ["the assistants", <McpAssistantsPanel key="s" enabled personalData isOwner grants={[grant("g1"), grant("g2", { lastUsedLabel: "mot" })]} />, [/Désactiver/]],
  ["the assistants off", <McpAssistantsPanel key="s" enabled={false} personalData={false} isOwner grants={[]} offer="join_beta" />, []],
  ["the assistants not open yet", <McpAssistantsPanel key="s" enabled={false} personalData={false} isOwner={false} grants={[]} offer="unavailable" contact="a@x.ch" />, []],
  ["the consent of an assistant", <McpConsentForm key="s" params={{}} clientName="Zed" returnHost="zed.ch" />, [/Autoriser/]],
  ["the password", <ChangePasswordForm key="s" email="a@x.ch" />, [/Changer/]],
  ["the organisation's calendar", <TeamCalendarCard key="s" initialAddress={address} />, [/Nouvelle adresse/, /Annuler/, /Arrêter/]],
  ["no calendar yet", <TeamCalendarCard key="s" initialAddress={null} />, [/Créer/]],
  ["the second factor", <TwoFactorStep key="s" mode="verify" email="a@x.ch" destination="/" />, [/Valider/, /code de secours/]],
  ["the second factor to turn on", <TwoFactorStep key="s" {...enrol} />, [/Copier/]],
  ["the second factor after too long", <TwoFactorStep key="s" mode="signin" email="a@x.ch" destination="/" />, []],
  ["the sign-in", <LoginForm key="s" showSignupLink />, [/Se connecter/]],
  ["a forgotten password", <ForgotPasswordPage key="s" />, [/Envoyer/]],
  ["a new password without its link", <ResetPasswordPage key="s" />, []],
  ["an invitation without its link", <AcceptInvitePage key="s" />, []],
  ["a space to reactivate", <ReactivatePage key="s" />, [/Recevoir/]],
  ["the reactivation", <ReactivateConfirm key="s" secret="mot" organizationName="Zed" />, [/Réactiver/]],
  ["a spent reactivation link", <InvalidReactivationLink key="s" />, []],
  ["a space to keep", <KeepConfirm key="s" secret="mot" organizationName="Zed" />, [/Conserver/]],
  ["a spent link to keep a space", <InvalidKeepLink key="s" />, []],
]

/** A date, and a sentence put together by a shared module (beta-capabilities.ts). */
const prepared = [
  // Said in the time of the computer that shows it: CI runs in UTC.
  new Date("2031-01-05T10:00:00.000Z").toLocaleDateString("fr-FR", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }),
  "Votre organisation participe à la bêta depuis le 5 janvier 2031 (activée par Alix Roy).",
]
const left = () => outside([...prepared, ...names])

it.each(screens)("%s: no text outside the catalogue, panel by panel", async (_name, ui, buttons) => {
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

it("the sign-in links lead to forms and results in the catalogue", async () => {
  link.token = "mot"
  answer({ valid: true })
  for (const [ui, submit] of [[<ResetPasswordPage key="r" />, /Mettre à jour/], [<AcceptInvitePage key="i" />, /Créer/]] as const) {
    const { container, unmount } = show(ui)
    const button = await screen.findByRole("button", { name: submit })
    const seen = [left()]
    fireEvent.click(button)
    seen.push(left())
    for (const field of container.querySelectorAll("input")) fireEvent.change(field, { target: { value: "bar" } })
    seen.push(left())
    press(submit)
    await screen.findByRole("heading", { level: 2 })
    seen.push(left())
    expect(seen).toEqual([[], [], [], []])
    unmount()
  }
})

it("the activity log reads each kind of action in the catalogue", async () => {
  const actions = Object.entries(activityLog.actions).flatMap(([entity, labels]) => Object.keys(labels).map((action) => `${entity}.${action}`))
  const batch = { eventId: "e1", kind: "member_invite", eventTitle: "Zed", delivery: { recipients: 3, sent: 1, heldSent: 1, heldNow: 2, maxHeldWaitSec: 185, failed: 2, pending: 0, cancelled: 1 } }
  const entries = actions.map((action, i) => ({ id: `l${i}`, actorId: null, actorLabel: "Alix Roy", action, entityType: "Member", entityId: "m", changes: null, createdAt: "2031-01-05T10:00:00.000Z", batch: i === 0 ? batch : null }))
  answer({ entries, nextCursor: "c" })
  show(<ActivityLog />)
  await screen.findAllByRole("listitem")
  await waitFor(() => expect(screen.getAllByRole("status")[0].textContent).toMatch(/entrées/))
  expect(left()).toEqual([])
})
