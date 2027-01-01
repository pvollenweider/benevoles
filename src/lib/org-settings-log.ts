// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

/**
 * What an owner's change to the organisation's settings writes to the activity log
 * (`organization.settings_updated`): one entry per save, with each changed field from and to. The
 * values are the organisation's own settings, never a person's data. The charter is a long text:
 * only its length is kept, enough to tell it was written, cleared or rewritten. Bookkeeping fields
 * (first-run checklist, the rate's date) are left out: they follow the others.
 */
export const LOGGED_ORGANIZATION_SETTINGS = {
  name: true,
  slug: true,
  publicTitle: true,
  timeZone: true,
  volunteerCharter: true,
  hasOrgInsurance: true,
  volunteerConventionEnabled: true,
  shiftRosterDefault: true,
  registrantWord: true,
  eventKindDefault: true,
  sectorsDefault: true,
  shiftSwapsDefault: true,
  languages: true,
  defaultLanguage: true,
  volunteerHourRateCents: true,
  volunteerHourRateCurrency: true,
  workloadPolicyDefault: true,
} as const

export type LoggedOrganizationSettings = { [K in keyof typeof LOGGED_ORGANIZATION_SETTINGS]?: unknown }

function logged(field: string, value: unknown): unknown {
  if (field === "volunteerCharter") return typeof value === "string" ? { length: value.length } : null
  return value ?? null
}

export function organizationSettingsChanges(before: LoggedOrganizationSettings, after: LoggedOrganizationSettings): Record<string, { from: unknown; to: unknown }> | null {
  const changes: Record<string, { from: unknown; to: unknown }> = {}
  for (const field of Object.keys(LOGGED_ORGANIZATION_SETTINGS) as (keyof LoggedOrganizationSettings)[]) {
    if (!(field in after)) continue
    const from = before[field] ?? null
    const to = after[field] ?? null
    if (JSON.stringify(from) === JSON.stringify(to)) continue
    changes[field] = { from: logged(field, from), to: logged(field, to) }
  }
  return Object.keys(changes).length > 0 ? changes : null
}
