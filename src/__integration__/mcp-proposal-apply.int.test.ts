import { afterAll, describe, expect, it } from "vitest"

/**
 * Applying an assistant's proposal (#1742, lot 5) against a real Postgres, through the clients the
 * routes use. The unit tests mock the database, so they could not see that the org-scoped client
 * checks a write outside the transaction (src/lib/prisma-org.ts), where a row created earlier in
 * the same transaction does not exist yet: a new event with shifts never applied (#1759), and a
 * follow-up question that has to move never applied either (security review of 17 December 2026).
 */

import { prisma } from "@/lib/prisma"
import { getOrgClient } from "@/lib/prisma-org"
import { checkProposal, operationsDigest } from "@/lib/mcp-change-proposals"
import { applyProposal, ProposalApplyError } from "@/lib/mcp-change-apply"

const url = process.env.DATABASE_URL
const tag = `int-mcp-apply-${Date.now()}`

describe.skipIf(!url)("applying an assistant's proposal (Postgres)", () => {
  const orgIds: string[] = []

  afterAll(async () => {
    await prisma.organization.deleteMany({ where: { id: { in: orgIds } } })
    await prisma.adminUser.deleteMany({ where: { email: { startsWith: tag } } })
    await prisma.$disconnect()
  })

  async function space(suffix: string) {
    const org = await prisma.organization.create({ data: { name: `Comité ${tag} ${suffix}`, slug: `${tag}-${suffix}`, mcpEnabled: true } })
    orgIds.push(org.id)
    const admin = await prisma.adminUser.create({ data: { email: `${tag}-${suffix}@example.org`, name: "Julie Morel", passwordHash: "x", role: "admin", isActive: true, organizationId: org.id } })
    return { org, admin }
  }

  /** Stores a proposal as propose_* would, and returns what the review page sends to apply. */
  async function propose(organizationId: string, eventId: string | null, operations: unknown[]) {
    const now = new Date()
    const checked = await checkProposal(getOrgClient(organizationId), organizationId, eventId, operations, now)
    if (!checked.ok) throw new Error(JSON.stringify(checked.problems))
    const digest = operationsDigest(checked.operations)
    const row = await prisma.mcpChangeProposal.create({
      data: { organizationId, eventId, clientName: "Claude Code", operations: checked.operations as object[], baseline: checked.baseline as object, preview: checked.preview as object, digest, expiresAt: new Date(now.getTime() + 86_400_000) },
    })
    return { proposalId: row.id, revision: row.revision, digest }
  }

  it("creates a proposed new event with its shifts and questions, on the client the route uses (#1759)", async () => {
    const { org, admin } = await space("new")
    const p = await propose(org.id, null, [
      { op: "create_event", title: "Marché de Noël", startDate: "2099-12-11", endDate: "2099-12-12" },
      { op: "create_shift", roleName: "Buvette", label: "Samedi matin", date: "2099-12-11", startTime: "10:00", endTime: "14:00", capacity: 3 },
      { op: "create_shift", roleName: "Buvette", label: "Samedi après-midi", date: "2099-12-11", startTime: "14:00", endTime: "18:00", capacity: 3 },
      { op: "create_question", ref: "deja", label: "Avez-vous déjà été bénévole ?", type: "yesno" },
      { op: "create_question", ref: "taille", label: "Taille de t-shirt", type: "single", options: ["S", "M", "L"] },
      { op: "create_question", ref: "poste", label: "Quel poste teniez-vous ?", type: "text", parentRef: "deja", showIfValues: ["Oui"] },
    ])
    const result = await applyProposal(prisma, { organizationId: org.id, eventId: null, ...p, notify: false, actor: { type: "admin", id: admin.id } })
    expect(result).toMatchObject({ eventCreated: true, created: 2, questions: 3 })
    const event = await prisma.event.findUniqueOrThrow({ where: { id: result.eventId } })
    expect(event.organizationId).toBe(org.id)
    expect(await prisma.shift.count({ where: { eventId: event.id } })).toBe(2)
    const questions = await prisma.eventQuestion.findMany({ where: { eventId: event.id }, orderBy: { position: "asc" }, select: { label: true } })
    expect(questions.map((q) => q.label)).toEqual(["Avez-vous déjà été bénévole ?", "Quel poste teniez-vous ?", "Taille de t-shirt"])
  })

  it("moves a proposed follow-up after its parent on an existing event, on the org-scoped client", async () => {
    const { org, admin } = await space("existing")
    const event = await prisma.event.create({ data: { organizationId: org.id, slug: `${tag}-foot`, title: "Tournoi de foot junior", startDate: new Date("2099-02-14"), endDate: new Date("2099-02-14") } })
    const parent = await prisma.eventQuestion.create({ data: { eventId: event.id, position: 0, label: "Avez-vous une voiture ?", type: "yesno" } })
    await prisma.eventQuestion.create({ data: { eventId: event.id, position: 1, label: "Régime alimentaire", type: "text" } })
    const p = await propose(org.id, event.id, [
      { op: "create_question", ref: "places", label: "Combien de places ?", type: "number", parentId: parent.id, showIfValues: ["Oui"] },
    ])
    const result = await applyProposal(getOrgClient(org.id), { organizationId: org.id, eventId: event.id, ...p, notify: false, actor: { type: "admin", id: admin.id } })
    expect(result).toMatchObject({ eventCreated: false, questions: 1 })
    const questions = await prisma.eventQuestion.findMany({ where: { eventId: event.id }, orderBy: { position: "asc" }, select: { label: true } })
    expect(questions.map((q) => q.label)).toEqual(["Avez-vous une voiture ?", "Combien de places ?", "Régime alimentaire"])
  })

  it("refuses a follow-up whose parent question was reworded after the review, and keeps the proposal", async () => {
    const { org, admin } = await space("reworded")
    const event = await prisma.event.create({ data: { organizationId: org.id, slug: `${tag}-brocante`, title: "Brocante du quartier", startDate: new Date("2099-06-07"), endDate: new Date("2099-06-07") } })
    const parent = await prisma.eventQuestion.create({ data: { eventId: event.id, position: 0, label: "Venez-vous avec un véhicule ?", type: "single", options: ["Oui", "Non"] } })
    const p = await propose(org.id, event.id, [
      { op: "create_question", ref: "places", label: "Combien de places pouvez-vous offrir ?", type: "number", parentId: parent.id, showIfValues: ["Oui"] },
    ])
    // Another organiser rewords the question between the review and the click on « Appliquer ».
    await prisma.eventQuestion.update({ where: { id: parent.id }, data: { label: "Avez-vous besoin d'une place de parc ?" } })
    const attempt = applyProposal(getOrgClient(org.id), { organizationId: org.id, eventId: event.id, ...p, notify: false, actor: { type: "admin", id: admin.id } })
    await expect(attempt).rejects.toBeInstanceOf(ProposalApplyError)
    expect(await prisma.eventQuestion.count({ where: { eventId: event.id } })).toBe(1)
    expect(await prisma.mcpChangeProposal.count({ where: { id: p.proposalId } })).toBe(1)
  })

  it("names a new event's slug from this organisation only: another one's event of the same name changes nothing", async () => {
    const a = await space("slug-a")
    const b = await space("slug-b")
    await prisma.event.create({ data: { organizationId: b.org.id, slug: "vide-grenier", title: "Vide-grenier", startDate: new Date("2099-05-01"), endDate: new Date("2099-05-01") } })
    const p = await propose(a.org.id, null, [{ op: "create_event", title: "Vide-grenier", startDate: "2099-05-01", endDate: "2099-05-01" }])
    const result = await applyProposal(prisma, { organizationId: a.org.id, eventId: null, ...p, notify: false, actor: { type: "admin", id: a.admin.id } })
    expect((await prisma.event.findUniqueOrThrow({ where: { id: result.eventId } })).slug).toBe("vide-grenier")
  })
})
