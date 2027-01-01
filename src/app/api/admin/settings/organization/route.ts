// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { NextResponse } from "next/server"
import { serverTexts } from "@/i18n/answers"
import { notFoundResponse } from "@/lib/api-error"
import { requireOrgSession } from "@/lib/auth-guard"
// Organization itself isn't tenant-scoped, and the slug checks look at other orgs on purpose.
// eslint-disable-next-line no-restricted-imports
import { prisma } from "@/lib/prisma"
import { isValidTimeZone } from "@/lib/time-zone"
import { isUniqueViolation } from "@/lib/registration-capacity"
import { orgBaseUrl } from "@/lib/urls"
import { isReservedOrgSlug } from "@/lib/org-subdomain"
import { parseHourRateInput } from "@/lib/volunteer-hour-value"
import { canAdoptBeta } from "@/lib/beta-access"
import { SWAPS_NOT_ADOPTABLE } from "@/lib/shift-swap-data"
import { WORKLOAD_NOT_ADOPTABLE } from "@/lib/workload-policy-data"
import { checkPolicyValues, WRITE_SECTIONS } from "@/lib/workload-policy"
import { answeredProblems } from "@/lib/workload-policy-answer"
import { Prisma } from "@/generated/prisma/client"
import { tooLong } from "@/lib/text-limit-answer"
import { MARKDOWN_TEXT_MAX } from "@/lib/text-limits"
import { adminActor, logOrgEvent } from "@/lib/org-log"
import { DEFAULT_LOCALE, OFFERED_LANGUAGES } from "@/i18n/locales"
import { loadOfferedLanguages } from "@/lib/offered-languages-data"
import { reportError } from "@/lib/report-error"
import { EVENT_KINDS, REGISTRANT_WORDS, type RegistrantWord } from "@/lib/statuses"
import type { EventKind } from "@/lib/event-kind"
import { LOGGED_ORGANIZATION_SETTINGS, organizationSettingsChanges } from "@/lib/org-settings-log"
import { hourRateRefusal } from "@/lib/hour-rate-answer"

const common = serverTexts("commonAnswers")
const say = serverTexts("settingsAnswers")
const planning = serverTexts("planningAnswers")

const SLUG_RE = /^[a-z0-9]([a-z0-9-]*[a-z0-9])?$/

export async function PATCH(req: Request) {
  const guard = await requireOrgSession("owner")
  if (guard instanceof NextResponse) return guard
  const { organizationId, session } = guard

  const body = await req.json().catch(() => null)
  // Anything but a JSON object (`null`, a number, a list, a body that does not parse) holds no change.
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return NextResponse.json({ error: common("noChange") }, { status: 400 })
  }
  const updates: { name?: string; slug?: string; volunteerCharter?: string | null; hasOrgInsurance?: boolean; volunteerConventionEnabled?: boolean; shiftRosterDefault?: boolean; registrantWord?: RegistrantWord; eventKindDefault?: EventKind; sectorsDefault?: boolean; shiftSwapsDefault?: boolean; languages?: string[]; defaultLanguage?: string | null; publicTitle?: string | null; timeZone?: string | null; onboardingDismissedAt?: Date | null; volunteerHourRateCents?: number | null; volunteerHourRateCurrency?: string | null; volunteerHourRateSetAt?: Date | null; workloadPolicyDefault?: Prisma.InputJsonValue | typeof Prisma.DbNull } = {}
  let oldSlug: string | null = null

  if (typeof body.name === "string") {
    const name = body.name.trim()
    if (name.length < 2 || name.length > 100) {
      return NextResponse.json({ error: say("name") }, { status: 400 })
    }
    updates.name = name
  }

  if (typeof body.slug === "string") {
    const slug = body.slug.trim().toLowerCase()
    if (!SLUG_RE.test(slug) || slug.length < 2 || slug.length > 40) {
      return NextResponse.json(
        { error: say("slug.invalid") },
        { status: 400 },
      )
    }
    if (isReservedOrgSlug(slug)) return NextResponse.json({ error: say("slug.reservedByService") }, { status: 400 })

    const current = await prisma.organization.findUnique({
      where: { id: organizationId },
      select: { slug: true },
    })
    if (!current) return notFoundResponse(common("orgUnknown"))

    if (current.slug !== slug) {
      const taken = await prisma.organization.findFirst({ where: { slug, id: { not: organizationId } } })
      if (taken) return NextResponse.json({ error: say("slug.taken") }, { status: 409 })

      // Deliberately cross-tenant: is this slug reserved by *another* organization's history?
      const inHistory = await prisma.orgSlugHistory.findFirst({
        where: { slug, organizationId: { not: organizationId } },
      })
      if (inHistory) return NextResponse.json({ error: say("slug.reserved") }, { status: 409 })

      oldSlug = current.slug
      updates.slug = slug
    }
  }

  if ("volunteerCharter" in body) {
    const charter = typeof body.volunteerCharter === "string" ? body.volunteerCharter.trim() : ""
    if (charter.length > MARKDOWN_TEXT_MAX) {
      return NextResponse.json({ error: tooLong("charter", MARKDOWN_TEXT_MAX) }, { status: 400 })
    }
    updates.volunteerCharter = charter || null
  }

  if (typeof body.hasOrgInsurance === "boolean") {
    updates.hasOrgInsurance = body.hasOrgInsurance
  }

  // « Demander aux bénévoles d'accepter une convention » (#1468): on by default, off means the
  // public sign-up asks only for the data consent. A value of another type is refused rather than
  // silently ignored.
  if ("volunteerConventionEnabled" in body) {
    if (typeof body.volunteerConventionEnabled !== "boolean") {
      return NextResponse.json({ error: say("charter") }, { status: 400 })
    }
    updates.volunteerConventionEnabled = body.volunteerConventionEnabled
  }

  // « Qui est inscrit » (#1068): the value of the organisation's next new events; none changes now.
  if (typeof body.shiftRosterDefault === "boolean") {
    updates.shiftRosterDefault = body.shiftRosterDefault
  }

  // The word for the people who sign up (#1919): one of the two, anything else is refused.
  if (body.registrantWord !== undefined) {
    if (!(REGISTRANT_WORDS as readonly unknown[]).includes(body.registrantWord)) {
      return NextResponse.json({ error: say("word") }, { status: 400 })
    }
    updates.registrantWord = body.registrantWord as RegistrantWord
  }

  // The kind a new event starts with (#2049); no existing event changes.
  if (body.eventKindDefault !== undefined) {
    if (!(EVENT_KINDS as readonly unknown[]).includes(body.eventKindDefault)) {
      return NextResponse.json({ error: say("eventKind") }, { status: 400 })
    }
    updates.eventKindDefault = body.eventKindDefault as EventKind
  }

  // Sectors for the next new events (#1147): turning it on needs the organisation available;
  // turning it off is always possible. No existing event changes.
  if (typeof body.sectorsDefault === "boolean") {
    if (body.sectorsDefault && !(await canAdoptBeta(organizationId, "sectors"))) {
      return NextResponse.json({ error: planning("sector.closed") }, { status: 403 })
    }
    updates.sectorsDefault = body.sectorsDefault
  }

  // Shift swaps for the next new events (#1174, beta): on needs the capability open for the
  // organisation (and shipped); off is always possible. No existing event changes.
  if (typeof body.shiftSwapsDefault === "boolean") {
    if (body.shiftSwapsDefault && !(await canAdoptBeta(organizationId, "shiftSwaps"))) {
      return NextResponse.json({ error: SWAPS_NOT_ADOPTABLE() }, { status: 403 })
    }
    updates.shiftSwapsDefault = body.shiftSwapsDefault
  }

  // The languages offered besides French (#1981, beta): adding one needs the capability open for the
  // organisation; keeping or removing one is always possible.
  if (body.languages !== undefined) {
    const wanted: unknown[] | null = Array.isArray(body.languages) ? body.languages : null
    if (!wanted || !wanted.every((l) => (OFFERED_LANGUAGES as readonly unknown[]).includes(l))) {
      return NextResponse.json({ error: common("invalidRequest") }, { status: 400 })
    }
    const languages = OFFERED_LANGUAGES.filter((l) => wanted.includes(l))
    const current = await prisma.organization.findUnique({ where: { id: organizationId }, select: { languages: true } })
    if (languages.some((l) => !current?.languages.includes(l)) && !(await canAdoptBeta(organizationId, "languages"))) {
      return NextResponse.json({ error: say("languages") }, { status: 403 })
    }
    updates.languages = languages
  }

  // The language for who reads none of those offered (#1981): one of the languages offered after this
  // save. French is stored as null, and an association back to French only has no default left.
  if (body.defaultLanguage !== undefined || updates.languages?.length === 0) {
    const offered = updates.languages ?? (await prisma.organization.findUnique({ where: { id: organizationId }, select: { languages: true } }))?.languages ?? []
    const wanted = body.defaultLanguage ?? DEFAULT_LOCALE
    if (wanted !== DEFAULT_LOCALE && !offered.includes(wanted)) return NextResponse.json({ error: common("invalidRequest") }, { status: 400 })
    updates.defaultLanguage = wanted === DEFAULT_LOCALE ? null : wanted
  }

  // Workload protection for the next new events (#1171, beta): `{ enabled, values }` copied to each
  // new event, every value required; null removes it. Setting one needs the capability open for the
  // organisation (and shipped); removing it is always possible. No existing event changes.
  if ("workloadPolicyDefault" in body) {
    const value = body.workloadPolicyDefault
    if (value === null) {
      updates.workloadPolicyDefault = Prisma.DbNull
    } else {
      if (!(await canAdoptBeta(organizationId, "workloadProtection"))) {
        return NextResponse.json({ error: WORKLOAD_NOT_ADOPTABLE() }, { status: 403 })
      }
      const checked = checkPolicyValues(value?.values, WRITE_SECTIONS)
      if (typeof value?.enabled !== "boolean" || !checked.ok) {
        return NextResponse.json(checked.ok ? { error: say("protected"), problems: [] } : answeredProblems(checked.problems), { status: 400 })
      }
      // Dates mean nothing before an event exists: a default's meal rule applies every day.
      if (checked.values.meal?.apply && checked.values.meal.days !== "all") {
        return NextResponse.json(answeredProblems([{ field: "mealDays", say: { key: "mealEveryDay" } }]), { status: 400 })
      }
      updates.workloadPolicyDefault = { enabled: value.enabled, values: checked.values }
    }
  }

  // Headline of the public events page. Empty means "use the default" (Bénévoles).
  if ("publicTitle" in body) {
    const title = typeof body.publicTitle === "string" ? body.publicTitle.trim() : ""
    if (title.length === 0) {
      updates.publicTitle = null
    } else if (title.length < 2 || title.length > 100) {
      return NextResponse.json({ error: say("title") }, { status: 400 })
    } else {
      updates.publicTitle = title
    }
  }

  // Time zone of the organization's events (#344). Empty means the deployment default.
  if ("timeZone" in body) {
    const timeZone = typeof body.timeZone === "string" ? body.timeZone.trim() : ""
    if (!timeZone) {
      updates.timeZone = null
    } else if (!isValidTimeZone(timeZone)) {
      return NextResponse.json({ error: say("timeZone") }, { status: 400 })
    } else {
      updates.timeZone = timeZone
    }
  }

  // Hourly rate for valuing volunteer work (#867): set with its currency, or cleared (empty) with it.
  if ("volunteerHourRate" in body) {
    const parsed = parseHourRateInput(body.volunteerHourRate, body.volunteerHourRateCurrency)
    if (parsed.kind === "error") return NextResponse.json({ error: hourRateRefusal(parsed.problem), field: parsed.field }, { status: 400 })
    if (parsed.kind === "clear") {
      updates.volunteerHourRateCents = null
      updates.volunteerHourRateCurrency = null
      updates.volunteerHourRateSetAt = null
    } else {
      updates.volunteerHourRateCents = parsed.cents
      updates.volunteerHourRateCurrency = parsed.currency
      updates.volunteerHourRateSetAt = new Date()
    }
  }

  // First-run checklist hidden (true) or shown again (false) for the whole organization (#369).
  if (typeof body.onboardingDismissed === "boolean") {
    updates.onboardingDismissedAt = body.onboardingDismissed ? new Date() : null
  }

  if (Object.keys(updates).length === 0) {
    return NextResponse.json({ error: common("noChange") }, { status: 400 })
  }

  const saved = await prisma.$transaction(async (tx) => {
    const before = await tx.organization.findUnique({ where: { id: organizationId }, select: LOGGED_ORGANIZATION_SETTINGS })
    if (oldSlug && updates.slug) {
      // If the org previously used the new slug as an alias, remove it first
      await tx.orgSlugHistory.deleteMany({ where: { slug: updates.slug, organizationId } })
      // Archive the current slug
      await tx.orgSlugHistory.create({ data: { slug: oldSlug, organizationId } })
    }
    const org = await tx.organization.update({
      where: { id: organizationId },
      data: updates,
      select: { ...LOGGED_ORGANIZATION_SETTINGS, volunteerHourRateSetAt: true },
    })
    return { org, before }
  }).catch((e: unknown) => {
    // Another organisation took the slug between the checks above and this write (#1858): the
    // unique index refuses it, answered like the check would have been rather than a 500.
    if (updates.slug && isUniqueViolation(e)) return null
    throw e
  })
  if (!saved) return NextResponse.json({ error: say("slug.taken") }, { status: 409 })
  const { org, before } = saved
  // The pages change language at once on this server, without waiting for the list's next reading.
  if (updates.languages || updates.defaultLanguage !== undefined || updates.slug) await loadOfferedLanguages().catch(reportError("offered-languages"))

  // Who changed what (S-1): with several owners, the slug, the time zone or the charter must not
  // change without a trace. Only the fields this save touched are compared.
  const sent = Object.fromEntries(Object.keys(updates).filter((k) => k in LOGGED_ORGANIZATION_SETTINGS).map((k) => [k, org[k as keyof typeof LOGGED_ORGANIZATION_SETTINGS]]))
  const changes = organizationSettingsChanges(before ?? {}, sent)
  if (changes) {
    await logOrgEvent({ organizationId, actor: adminActor(session), action: "organization.settings_updated", entityType: "Organization", entityId: organizationId, changes })
  }

  const adminUrl = oldSlug ? `${orgBaseUrl(org.slug)}/admin/settings/admins` : null
  return NextResponse.json({ name: org.name, slug: org.slug, publicTitle: org.publicTitle, timeZone: org.timeZone, shiftRosterDefault: org.shiftRosterDefault, registrantWord: org.registrantWord, sectorsDefault: org.sectorsDefault, shiftSwapsDefault: org.shiftSwapsDefault,
    volunteerHourRateCents: org.volunteerHourRateCents, volunteerHourRateCurrency: org.volunteerHourRateCurrency,
    volunteerHourRateSetAt: org.volunteerHourRateSetAt?.toISOString() ?? null,
    adminUrl,
  })
}
