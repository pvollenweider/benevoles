/**
 * @vitest-environment jsdom
 */
// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { globSync, readFileSync } from "node:fs"
import { afterEach, expect, it, vi } from "vitest"
import type { ReactNode } from "react"
import { cleanup, render, screen, waitFor } from "@testing-library/react"
import AttentionList from "@/components/admin/AttentionList"
import DeleteEventSection from "@/components/admin/DeleteEventSection"
import EventAvailabilityOption from "@/components/admin/EventAvailabilityOption"
import EventForm from "@/components/admin/EventForm"
import EventKindOption from "@/components/admin/EventKindOption"
import EventSectorsOption from "@/components/admin/EventSectorsOption"
import EventShiftSwapsOption from "@/components/admin/EventShiftSwapsOption"
import EventWorkloadPolicyCard from "@/components/admin/EventWorkloadPolicyCard"
import MilestonesSection from "@/components/admin/MilestonesSection"
import OnboardingChecklist from "@/components/admin/OnboardingChecklist"
import PersonalLimitsEditor from "@/components/admin/PersonalLimitsEditor"
import PublishToggle from "@/components/admin/PublishToggle"
import { TEAM_NOTES_SETTING_HINT } from "@/lib/team-notes-copy"
import { serviceDayExamples } from "@/lib/workload-policy"
import type { AppLocale } from "../locales"
import { textsOutsideCatalogue } from "../outside-catalogue"
import { textsIn } from "../testing"

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }), usePathname: () => "/admin/events/e1/edit" }))

// The organisers' screens of an event (#1981), in the pseudo-language: a text without brackets is not in the catalogue.
const PSEUDO = "fr-x-pseudo" as AppLocale
const VALUES = { serviceDayStart: "08:00", maxContinuousMinutes: 360, minBreakMinutes: 30, maxDailyMinutes: 600, maxEventMinutes: 2400, minRestMinutes: 600, maxIdleGapMinutes: 120, offDay: { apply: false as const }, meal: { apply: false as const }, travel: { apply: false as const } }
const card = { eventId: "e1", initialIncomplete: false, initialFindings: [], timeZone: "Europe/Zurich", horizon: { firstDay: "2031-07-01", lastDay: "2031-07-06" } }

afterEach(() => { cleanup(); vi.unstubAllGlobals() })

/** A text the shared modules (src/lib) still prepare in French, word for word: those are for a later lot. */
const modules = globSync("src/lib/*.{ts,tsx}").map((f) => readFileSync(f, "utf8")).join("\n")
const outside = (known: string[]) => textsOutsideCatalogue(known).filter((text) => !modules.includes(text.replace(/^(aria-label|title|placeholder): /, "")))

/** Each screen, with what people wrote and the modules' assembled sentences. */
const screens: [string, ReactNode, string[]][] = [
  ["the form of a new event", <EventForm key="s" />, []],
  ["the form of an event", <EventForm key="s" initialData={{ id: "e1", title: "Fête", publicStatus: "published", overlapsAllowed: true }} hasRepeatedShifts />, ["Fête", TEAM_NOTES_SETTING_HINT]],
  ["the workload protection, off", <EventWorkloadPolicyCard key="s" {...card} initialEnabled={false} initialValues={null} />, []],
  ["the workload protection, on", <EventWorkloadPolicyCard key="s" {...card} initialEnabled initialValues={VALUES as never} />, serviceDayExamples("08:00")],
  ["the availability option", <EventAvailabilityOption key="s" eventId="e1" initial={{ enabled: true, deadline: null, deadlineInput: "", timeZone: "Europe/Zurich", open: true }} />, []],
  ["the swaps option", <EventShiftSwapsOption key="s" eventId="e1" initialEnabled initialApproval={false} />, []],
  ["the sectors option", <EventSectorsOption key="s" eventId="e1" initialEnabled adopted={false} />, []],
  ["the kind option", <EventKindOption key="s" eventId="e1" initialKind="benevolat" />, []],
  ["the deletion", <DeleteEventSection key="s" eventId="e1" title="Fête" counts={{ shifts: 2, registrations: 1, invitations: 0 } as never} exportUrl="/x" />, ["Fête"]],
  ["the milestones", <MilestonesSection key="s" eventId="e1" initialMilestones={[]} team={[]} timeZone="Europe/Zurich" />, []],
  ["the publication", <PublishToggle key="s" eventId="e1" currentStatus="draft" awaitingValidation />, []],
  ["what needs attention", <AttentionList key="s" items={[{ id: "a", severity: "high", eventTitle: "Fête", message: "Message", action: "Voir", href: "/x" } as never]} />, ["Fête", "Message", "Voir"]],
  ["the first steps", <OnboardingChecklist key="s" steps={[{ id: "a", label: "Étape", href: "/x", done: true }, { id: "b", label: "Suite", href: "/y", done: false }, { id: "c", label: "Suite", href: "/y", done: false, optional: true }] as never} viewerRole="owner" />, ["Étape", "Suite"]],
]
it.each(screens)("%s has no text outside the catalogue", (_name, ui, known) => {
  render(ui, { wrapper: textsIn(PSEUDO) })
  expect(outside(known)).toEqual([])
})

it("personal limits have no text outside the catalogue", async () => {
  vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({ limits: [], people: [], rows: [] }))))
  render(<PersonalLimitsEditor eventId="e1" event={{ maxContinuousMinutes: 360, maxDailyMinutes: 600, maxEventMinutes: 2400 } as never} />, { wrapper: textsIn(PSEUDO) })
  await waitFor(() => expect(screen.queryAllByRole("button").length).toBeGreaterThan(0))
  expect(outside([])).toEqual([])
})
