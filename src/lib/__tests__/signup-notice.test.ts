// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { describe, it, expect, vi } from "vitest"

vi.mock("../prisma", () => ({ prisma: {} }))
vi.mock("../rate-limit", () => ({ rateLimit: async () => ({ ok: true }) }))
vi.mock("../notifications/outbox", () => ({ deliverAfterResponse: vi.fn(), enqueueNotifications: vi.fn() }))

import { render } from "../notifications/templates"
import { signupNotice } from "../signup-notice"

/** The database answers with the asked columns only, as Prisma does: a `kind` not selected is missing. */
const dbFor = (kind: string) => {
  const event: Record<string, unknown> = { title: "Cours du mardi", kind, organizationId: "org-1", organization: { slug: "club" } }
  return {
    volunteer: { findFirst: async () => ({ email: "lea@example.org", firstName: "Léa", lastName: "Rochat" }) },
    event: { findFirst: async ({ select }: { select: object }) => Object.fromEntries(Object.keys(select).map((key) => [key, event[key]])) },
    registration: { findFirst: async () => null, updateMany: vi.fn() },
  } as unknown as Parameters<typeof signupNotice>[0]
}

describe("the email of a sign-up over the limit of shifts", () => {
  it.each([
    ["benevolat", "pour le poste « Yoga »"],
    ["activite", "pour l'activité « Yoga »"],
  ])("uses the words of the event's kind (%s)", async (kind, words) => {
    const payload = await signupNotice(dbFor(kind), { volunteerId: "v1", eventId: "e1", conflict: { kind: "role_limit", roleName: "Yoga", max: 2 } })
    expect(render(payload!).text).toContain(`cette demande dépasserait la limite de 2 créneaux ${words}.`)
  })
})
