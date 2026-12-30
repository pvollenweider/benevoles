// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { afterAll, beforeAll, describe, expect, it } from "vitest"

/**
 * Tasks of a poste (#1928) against a real Postgres: the saved list, who ticks what and when, a
 * rename and a deletion of the poste, two saves at once.
 */

import { prisma } from "@/lib/prisma"
import { getOrgClient } from "@/lib/prisma-org"
import { readDayTasks, readEventTaskLists, renamePosteTasks, retirePosteTasks, savePosteTasks, setTaskDone } from "@/lib/poste-tasks-server"
import { registrationToken } from "@/lib/token-vault"
import { GET, POST } from "@/app/api/public/registrations/[token]/tasks/route"

const url = process.env.DATABASE_URL
const tag = `int-tasks-${Date.now()}`
const DAY = 86_400_000
const day = (offset: number) => new Date(`${new Date(Date.now() + offset * DAY).toISOString().slice(0, 10)}T00:00:00Z`)
const linkOf = (who: string) => `${tag}-${who}-personal`

const call = (who: string, body?: unknown) => {
  const req = new Request("http://localhost/x", { method: body ? "POST" : "GET", headers: { "Content-Type": "application/json", "x-forwarded-for": "203.0.113.9" }, ...(body ? { body: JSON.stringify(body) } : {}) })
  const ctx = { params: Promise.resolve({ token: linkOf(who) }) }
  return body ? POST(req, ctx) : GET(req, ctx)
}
const listOf = async (who: string) => (await (await call(who)).json()).shifts as { shiftId: string; state: string; tasks: { id: string; label: string; done: boolean }[] }[]

describe.skipIf(!url)("tasks of a poste on Postgres (#1928)", () => {
  let orgId = ""
  let eventId = ""
  const shifts: Record<string, string> = {}
  const task: Record<string, string> = {}
  const save = (roleName: string, labels: (string | { id: string; label: string })[], known: { id: string; label: string }[]) =>
    savePosteTasks(eventId, roleName, labels.map((l) => (typeof l === "string" ? { label: l } : l)), known, new Date())

  beforeAll(async () => {
    orgId = (await prisma.organization.create({ data: { name: tag, slug: tag, timeZone: "UTC" } })).id
    eventId = (await prisma.event.create({ data: { organizationId: orgId, slug: "e", title: "Fête", startDate: day(-200), endDate: day(200), publicStatus: "published" } })).id
    for (const [key, roleName, offset] of [["hier", "Bar", -1], ["demain", "Bar", 1], ["apres", "Bar", 2], ["vieux", "Bar", -20], ["caisse", "Caisse", -1]] as const) {
      shifts[key] = (await prisma.shift.create({ data: { eventId, roleName, label: roleName, date: day(offset), startTime: "09:00", endTime: "12:00", capacity: 5 } })).id
    }
    const signUp = async (who: string, keys: string[], status = "active") => {
      const volunteerId = (await prisma.volunteer.create({ data: { organizationId: orgId, firstName: who, lastName: "Test", email: `${tag}-${who}@example.org` } })).id
      for (const [i, key] of keys.entries()) await prisma.registration.create({ data: { eventId, shiftId: shifts[key], volunteerId, status, source: "public_form", ...registrationToken.data(i === 0 ? linkOf(who) : `${linkOf(who)}-${i}`) } })
    }
    await signUp("Lea", ["hier", "demain", "apres", "vieux"])
    await signUp("Attente", ["hier"], "waiting")
    await signUp("Autre", ["caisse"])
    // Written before the shifts, as a real list would be.
    await savePosteTasks(eventId, "Bar", [{ label: "Ouvrir la caisse" }, { label: "Fermer  la chambre froide" }], [], day(-30))
    for (const t of await prisma.posteTask.findMany({ where: { eventId } })) task[t.label] = t.id
  })
  afterAll(async () => {
    if (orgId) {
      await prisma.registration.deleteMany({ where: { eventId } })
      await prisma.event.deleteMany({ where: { organizationId: orgId } })
      await prisma.volunteer.deleteMany({ where: { organizationId: orgId } })
      await prisma.organization.delete({ where: { id: orgId } })
    }
    await prisma.$disconnect()
  })

  it("shows none on an activity (#2049), and keeps the lists for later", async () => {
    await prisma.event.update({ where: { id: eventId }, data: { kind: "activite" } })
    try { expect(await listOf("Lea") ?? []).toEqual([]) } finally { await prisma.event.update({ where: { id: eventId }, data: { kind: "benevolat" } }) }
    expect((await listOf("Lea")).length).toBeGreaterThan(0)
  })

  it("shows the holder their open shift and the next one, and nothing to a waiting or another person", async () => {
    const seen = await listOf("Lea")
    expect(seen.map((s) => [s.shiftId, s.state])).toEqual([[shifts.hier, "open"], [shifts.demain, "before"]])
    expect(seen[0].tasks.map((t) => t.label)).toEqual(["Ouvrir la caisse", "Fermer la chambre froide"])
    expect(await listOf("Attente")).toEqual([])
    expect(await listOf("Autre")).toEqual([])
    expect((await call("inconnu")).status).toBe(404)
  })

  it("ticks once whatever the number of requests, without a name, and unticks", async () => {
    const tick = { shiftId: shifts.hier, taskId: task["Ouvrir la caisse"], done: true }
    expect((await Promise.all([call("Lea", tick), call("Lea", tick), call("Lea", tick)])).map((r) => r.status)).toEqual([200, 200, 200])
    const rows = await prisma.posteTaskTick.findMany({ where: { eventId } })
    expect(rows).toHaveLength(1)
    expect(Object.keys(rows[0]).sort()).toEqual(["eventId", "shiftId", "taskId", "tickedAt"])
    expect((await listOf("Lea"))[0].tasks.map((t) => t.done)).toEqual([true, false])
    expect((await call("Lea", { ...tick, done: false })).status).toBe(200)
    expect(await prisma.posteTaskTick.count({ where: { eventId } })).toBe(0)
    await call("Lea", tick)
  })

  it("refuses a shift not started, over for a week, not theirs, and a task of another poste", async () => {
    const taskId = task["Ouvrir la caisse"]
    for (const shiftId of [shifts.demain, shifts.vieux, shifts.caisse]) expect((await call("Lea", { shiftId, taskId, done: true })).status).toBe(409)
    expect((await call("Attente", { shiftId: shifts.hier, taskId, done: true })).status).toBe(409)
    expect(await setTaskDone(eventId, { shiftId: shifts.caisse, taskId, done: true }, new Date(), "UTC")).toBe("no_task")
    expect(await setTaskDone("another-event", { shiftId: shifts.hier, taskId, done: true }, new Date(), "UTC")).toBe("closed")
    expect(await prisma.posteTaskTick.count({ where: { eventId } })).toBe(1)
  })

  it("gives « Jour J » the open shifts only, of its own organisation", async () => {
    const now = new Date()
    expect((await readDayTasks(getOrgClient(orgId), eventId, {}, now, "UTC")).map((s) => s.shiftId)).toEqual([shifts.hier])
    expect(await readDayTasks(getOrgClient("another-org"), eventId, {}, now, "UTC")).toEqual([])
    expect(await readEventTaskLists(getOrgClient("another-org"), eventId)).toEqual([])
  })

  it("keeps a ticked task's text and its result once removed; a new task never reaches a shift over", async () => {
    const [open, close] = [task["Ouvrir la caisse"], task["Fermer la chambre froide"]]
    const loaded = [{ id: open, label: "Ouvrir la caisse" }, { id: close, label: "Fermer la chambre froide" }]
    expect(await save("Bar", [{ id: open, label: "Autre texte" }, loaded[1]], loaded)).toMatchObject({ status: "ticked", taskId: open })
    expect(await save("Bar", ["Nettoyer"], loaded)).toMatchObject({ status: "saved", before: 2, tasks: [{ label: "Nettoyer", ticked: false }] })
    // Yesterday's shift keeps the ticked task; tomorrow's has the new list.
    expect((await listOf("Lea")).map((s) => s.tasks.map((t) => t.label))).toEqual([["Ouvrir la caisse"], ["Nettoyer"]])
  })

  it("lets one of two simultaneous saves through", async () => {
    const [{ tasks }] = await readEventTaskLists(getOrgClient(orgId), eventId)
    const known = tasks.map(({ id, label }) => ({ id, label }))
    const results = await Promise.all([save("Bar", [known[0], "A"], known), save("Bar", [known[0], "B"], known)])
    expect(results.map((r) => r.status).sort()).toEqual(["changed", "saved"])
    expect(await save("Inconnu", ["A"], [])).toEqual({ status: "no_poste" })
  })

  it("follows a renamed poste, and never comes back with a poste created under a deleted name", async () => {
    const now = new Date()
    const db = getOrgClient(orgId)
    await renamePosteTasks(db, eventId, "Bar", "Buvette", now)
    await prisma.shift.updateMany({ where: { eventId, roleName: "Bar" }, data: { roleName: "Buvette" } })
    expect((await readEventTaskLists(db, eventId)).map((l) => [l.roleName, l.tasks.length])).toEqual([["Buvette", 2]])
    expect((await listOf("Lea"))[0].tasks).toMatchObject([{ label: "Ouvrir la caisse", done: true }])
    await retirePosteTasks(db, eventId, "Buvette", now)
    expect(await readEventTaskLists(db, eventId)).toEqual([])
    expect((await listOf("Lea")).map((s) => s.shiftId)).toEqual([shifts.hier])
    // Unticked, a removed task is gone: it cannot be ticked again.
    const tick = { shiftId: shifts.hier, taskId: task["Ouvrir la caisse"] }
    expect((await call("Lea", { ...tick, done: false })).status).toBe(200)
    expect((await call("Lea", { ...tick, done: true })).status).toBe(409)
    expect(await listOf("Lea")).toEqual([])
  })

  it("writes nothing on an anonymised event", async () => {
    await prisma.event.update({ where: { id: eventId }, data: { personalDataAnonymizedAt: new Date() } })
    expect(await save("Caisse", ["A"], [])).toEqual({ status: "anonymised" })
    expect(await listOf("Lea")).toEqual([])
  })
})
