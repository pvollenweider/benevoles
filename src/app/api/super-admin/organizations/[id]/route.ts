// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { decideSuspension } from "@/lib/org-suspension-decision"
import { frenchTexts, serverTexts } from "@/i18n/answers"
import { isUniqueViolation } from "@/lib/registration-capacity"
import { cancelPendingOutboxForOrganization } from "@/lib/notifications/org-send-guard"
import { NextResponse } from "next/server"
import { logOperator, organizationTarget, type OperatorAction } from "@/lib/operator-log"
import { requireSuperAdmin } from "@/lib/auth-guard"
import { prisma } from "@/lib/prisma"
import { z } from "zod"
import { notFoundResponse, validationError } from "@/lib/api-error"
import { isReservedOrgSlug } from "@/lib/org-subdomain"
import { SUSPENSION_REASON_MAX } from "@/lib/org-suspension"
import { revokeMcpAccess } from "@/lib/mcp-oauth-store"

const common = serverTexts("commonAnswers")
const say = frenchTexts("operatorAnswers")

const SLUG_RE = /^[a-z0-9]([a-z0-9-]*[a-z0-9])?$/

const patchSchema = z.object({
  active: z.boolean().optional(),
  // Suspension for abuse (#810): with its reason; lifted with `suspended: false`.
  suspended: z.boolean().optional(),
  suspensionReason: z.string().max(SUSPENSION_REASON_MAX).optional(),
  name: z.string().min(2).max(100).optional(),
  slug: z.string().min(2).max(40).optional(),
})

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const guard = await requireSuperAdmin()
  if (guard instanceof NextResponse) return guard

  const { id } = await params

  const org = await prisma.organization.findUnique({
    where: { id },
    select: {
      id: true,
      name: true,
      slug: true,
      active: true,
      suspendedAt: true,
      suspensionReason: true,
      createdAt: true,
      updatedAt: true,
      _count: { select: { events: true, admins: true, volunteers: true } },
      admins: {
        select: { id: true, name: true, email: true, role: true, isActive: true, createdAt: true },
        orderBy: { createdAt: "asc" },
      },
    },
  })

  if (!org) return notFoundResponse(common("orgNotFound"))
  return NextResponse.json(org)
}

const deleteSchema = z.object({
  confirmSlug: z.string(),
})

export async function DELETE(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const guard = await requireSuperAdmin()
  if (guard instanceof NextResponse) return guard

  const { id } = await params

  const org = await prisma.organization.findUnique({
    where: { id },
    select: { id: true, name: true, slug: true, active: true },
  })
  if (!org) return notFoundResponse(common("orgNotFound"))
  if (org.active) {
    return NextResponse.json(
      { error: say("deactivateFirst") },
      { status: 409 },
    )
  }

  const body = await req.json().catch(() => ({}))
  const parsed = deleteSchema.safeParse(body)
  if (!parsed.success || parsed.data.confirmSlug !== org.slug) {
    return NextResponse.json(
      { error: say("wrongSlug") },
      { status: 400 },
    )
  }

  await prisma.$transaction(async (tx) => {
    // Events/Shifts/Registrations/MemberInvites/OrgSlugHistory cascade via
    // FK on organization delete. AdminUser and Volunteer only SET NULL
    // (kept orphaned on purpose elsewhere — invite tokens, audit trails) so
    // they're deleted explicitly here, scoped to this org's rows only.
    const [volunteers, admins] = await Promise.all([
      tx.volunteer.findMany({ where: { organizationId: id }, select: { id: true } }),
      tx.adminUser.findMany({ where: { organizationId: id }, select: { id: true } }),
    ])

    await tx.organization.delete({ where: { id } })

    await tx.volunteer.deleteMany({ where: { id: { in: volunteers.map((v) => v.id) } } })
    await tx.adminUser.deleteMany({ where: { id: { in: admins.map((a) => a.id) } } })
    await logOperator(tx, { action: "organization.deleted", actor: guard.session.user, entityType: "Organization", entityId: id, target: organizationTarget(org) })
  })

  return NextResponse.json({ success: true })
}

export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const guard = await requireSuperAdmin()
  if (guard instanceof NextResponse) return guard

  const { id } = await params
  const body = await req.json().catch(() => null)
  const parsed = patchSchema.safeParse(body)
  if (!parsed.success) {
    return validationError(parsed.error)
  }

  const existing = await prisma.organization.findUnique({ where: { id }, select: { id: true, name: true, slug: true, active: true, suspendedAt: true } })
  if (!existing) return notFoundResponse(common("orgNotFound"))

  // Activation, deactivation and suspension (#810): decided by src/lib/org-suspension.ts.
  const decision = decideSuspension(existing, parsed.data)
  if (!decision.ok) return NextResponse.json({ error: decision.error }, { status: decision.status })

  const updates: { active?: boolean; name?: string; slug?: string; suspendedAt?: Date | null; suspensionReason?: string | null; inactivityDeactivatedAt?: null } = { ...decision.update }
  // Reactivated by the operator: no longer a space deactivated for inactivity (#811).
  const reactivating = decision.update.active === true && !existing.active
  if (reactivating) updates.inactivityDeactivatedAt = null
  let oldSlug: string | null = null

  if (parsed.data.name !== undefined) updates.name = parsed.data.name.trim()

  if (parsed.data.slug !== undefined) {
    const slug = parsed.data.slug.trim().toLowerCase()
    if (!SLUG_RE.test(slug)) {
      return NextResponse.json(
        { error: say("slug.invalid") },
        { status: 400 },
      )
    }
    if (isReservedOrgSlug(slug)) return NextResponse.json({ error: say("slug.reservedByService") }, { status: 400 })
    if (slug !== existing.slug) {
      const taken = await prisma.organization.findFirst({ where: { slug, id: { not: id } } })
      if (taken) return NextResponse.json({ error: say("slug.taken") }, { status: 409 })

      const inHistory = await prisma.orgSlugHistory.findFirst({
        where: { slug, organizationId: { not: id } },
      })
      if (inHistory) return NextResponse.json({ error: say("slug.reserved") }, { status: 409 })

      oldSlug = existing.slug
      updates.slug = slug
    }
  }

  const result = await prisma.$transaction(async (tx) => {
    // Lock order: a suspension takes the `Organization` row only (`FOR NO KEY UPDATE`) and locks
    // no `AdminUser` row, so it cannot form a cycle with an account activation (which takes the
    // account's `AdminUser` row first, then the organisation). It serialises with the approval and
    // the refusal on the organisation row.
    // Decided again under the organisation's row lock (NO KEY UPDATE: the strength of the update itself), the one a self-service reactivation takes
    // too: a suspension committed since the read above is never undone by a reactivation decided
    // on the older state.
    await tx.$queryRaw`SELECT id FROM "Organization" WHERE id = ${id} FOR NO KEY UPDATE`
    const current = await tx.organization.findUnique({ where: { id }, select: { active: true, suspendedAt: true } })
    if (!current) return { refused: { status: 404, error: common("orgNotFound") } } as const
    const again = decideSuspension(current, parsed.data)
    if (!again.ok) return { refused: { status: again.status, error: again.error } } as const
    // Deactivation and suspension (#814, #810): queued emails cancelled with it, never sent later.
    if (decision.cancelQueuedEmails) await cancelPendingOutboxForOrganization(tx, id)
    // Deactivation and suspension delete the AI assistants' authorisations (audit A4): refused at
    // each call is not enough, they would work again at the reactivation without a new consent.
    if (again.update.active === false) await revokeMcpAccess(tx, { organizationId: id })
    if (decision.event) {
      await tx.orgLog.create({
        data: {
          organizationId: id,
          actorType: "admin",
          actorId: guard.session.user?.id ?? null,
          action: decision.event === "suspended" ? "organization.suspended" : "organization.suspension_lifted",
          entityType: "Organization",
          entityId: id,
        },
      })
    }
    const operatorAction: OperatorAction | null = decision.event === "suspended" ? "organization.suspended"
      : decision.event === "suspension_lifted" ? "organization.suspension_lifted"
      : decision.update.active === false && existing.active ? "organization.deactivated"
      : decision.update.active === true && !existing.active ? "organization.reactivated"
      : null
    if (operatorAction) {
      await logOperator(tx, {
        action: operatorAction,
        actor: guard.session.user,
        entityType: "Organization",
        entityId: id,
        target: organizationTarget(existing),
        detail: operatorAction === "organization.suspended" ? updates.suspensionReason : null,
      })
    }
    // Pending « Réactiver mon espace » links have nothing left to do (#811).
    if (reactivating) await tx.adminUser.updateMany({ where: { organizationId: id, orgReactivationTokenHash: { not: null } }, data: { orgReactivationTokenHash: null, orgReactivationExpiresAt: null } })
    if (oldSlug && updates.slug) {
      await tx.orgSlugHistory.deleteMany({ where: { slug: updates.slug, organizationId: id } })
      await tx.orgSlugHistory.create({ data: { slug: oldSlug, organizationId: id } })
    }
    const org = await tx.organization.update({
      where: { id },
      data: updates,
      select: { id: true, name: true, slug: true, active: true, suspendedAt: true, suspensionReason: true, updatedAt: true },
    })
    return { org, refused: null } as const
  }).catch((e: unknown) => {
    // Another organisation took the slug between the checks above and this write (#1858): the
    // unique index refuses it, answered like the check would have been rather than a 500.
    if (updates.slug && isUniqueViolation(e)) return { org: null, refused: { error: say("slug.taken"), status: 409 } } as const
    throw e
  })

  if (result.refused) return NextResponse.json({ error: result.refused.error }, { status: result.refused.status })
  return NextResponse.json(result.org)
}
