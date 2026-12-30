// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { eventKindOf } from "@/lib/event-kind"
import { eventSlugFromTitle } from "@/lib/event-slug"
import { newEventShiftSwapsEnabled } from "@/lib/shift-swap-data"
import { newEventWorkload } from "@/lib/workload-policy-data"
import { newEventSectorsEnabled } from "@/lib/sector-adoption"

/**
 * Creating an event, shared by the event form (POST /api/admin/events) and by an event an MCP
 * assistant proposed and the organiser applied (#1742, lot 5b). Always a draft, listed: a new
 * event has no shift yet, and publication is a deliberate later step. The organisation's defaults
 * for new events (roster, sectors, swaps, workload) are copied as the form does.
 */

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Db = any

export type NewEventData = {
  title: string
  startDate: string
  endDate: string
  shiftRosterEnabled?: boolean
  kind?: string
  showSchedule?: unknown[]
  [field: string]: unknown
}

export type OrgEventDefaults = { shiftRosterDefault: boolean | null; sectorsDefault: boolean | null; shiftSwapsDefault: boolean | null; eventKindDefault: string | null; timeZone: string | null; [field: string]: unknown }

/** The organisation's defaults for a new event: whether its sectors would be on, for a proposal's checks too. */
export async function newEventDefaults(db: Db, organizationId: string): Promise<{ org: OrgEventDefaults | null; sectorsEnabled: boolean }> {
  const org: OrgEventDefaults | null = await db.organization.findUnique({ where: { id: organizationId }, select: { shiftRosterDefault: true, sectorsDefault: true, shiftSwapsDefault: true, workloadPolicyDefault: true, eventKindDefault: true, timeZone: true } })
  // Sectors (#1147): the organisation's default, only while the organisation is available.
  return { org, sectorsEnabled: await newEventSectorsEnabled(organizationId, org?.sectorsDefault) }
}

/**
 * Writes the event through `db` (the organisation-scoped client or a transaction). A title whose
 * slug is one of the site's own addresses is refused (src/lib/event-slug.ts); a slug already taken
 * gets a suffix.
 */
export async function createEventRecord(db: Db, organizationId: string, data: NewEventData): Promise<{ ok: true; event: { id: string; slug: string; title: string } & Record<string, unknown> } | { ok: false; error: string }> {
  const slugged = eventSlugFromTitle(data.title)
  if ("error" in slugged) return { ok: false, error: slugged.error }
  let slug = slugged.slug
  // The slug is unique per organisation; named here too, since a transaction on the base client
  // (a proposed new event, #1759) is not scoped and would see every organisation's events.
  const existing = await db.event.findFirst({ where: { slug, organizationId } })
  if (existing) slug = `${slug}-${Date.now()}`

  const { org, sectorsEnabled } = await newEventDefaults(db, organizationId)
  // Shift swaps (#1174, beta): the organisation's default, only while the capability can be adopted.
  const shiftSwapsEnabled = await newEventShiftSwapsEnabled(organizationId, org?.shiftSwapsDefault)
  // Workload protection (#1171, beta): the organisation's values copied, only while it can be adopted.
  const workload = await newEventWorkload(organizationId, org)
  const event = await db.event.create({
    data: {
      ...data,
      ...workload,
      // « Qui est inscrit » (#1068): what the form sent, else the organisation's default for new events.
      shiftRosterEnabled: data.shiftRosterEnabled ?? org?.shiftRosterDefault ?? true,
      // The kind (#2049): what the form sent, else the organisation's default for new events.
      kind: eventKindOf(data.kind ?? org?.eventKindDefault),
      sectorsEnabled,
      shiftSwapsEnabled,
      slug,
      organizationId,
      startDate: new Date(data.startDate),
      endDate: new Date(data.endDate),
      publicStatus: "draft",
      isListed: true,
      showSchedule: data.showSchedule ?? [],
    },
  })
  return { ok: true, event }
}
