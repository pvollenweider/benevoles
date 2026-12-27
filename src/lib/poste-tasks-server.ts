// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import type { Prisma } from "@/generated/prisma/client"
import { prisma } from "./prisma"
import type { OrgScopedPrisma } from "./prisma-org"
import {
  planTaskList, POSTE_TASK_CLOSES_DAYS, taskOnShift, taskWindow,
  type KnownTask, type PosteTaskRow, type ShiftTasksView, type StoredTask, type TaskInput, type TaskShift,
} from "./poste-tasks"
import { daysAgo } from "./retention"

/**
 * Reads and writes of the tasks of a poste (#1928), server only. The callers prove who is asking
 * (the personal link, the organiser's or the front desk's session) and which event it is.
 */

type Tx = Prisma.TransactionClient

/** One change of an event's lists at a time, a rename or a deletion of the poste included. */
export async function lockPosteTasks(tx: Pick<Tx, "$queryRaw">, eventId: string): Promise<void> {
  // NO KEY UPDATE: sign-ups, which only reference the event, go on meanwhile.
  await tx.$queryRaw`SELECT id FROM "Event" WHERE id = ${eventId} FOR NO KEY UPDATE`
}

const ACTIVE = { retiredAt: null }
const LIST_ORDER = [{ position: "asc" as const }, { createdAt: "asc" as const }, { id: "asc" as const }]

async function storedTasks(db: Pick<Tx, "posteTask">, eventId: string, roleName: string): Promise<StoredTask[]> {
  const rows = await db.posteTask.findMany({
    where: { eventId, roleName, ...ACTIVE },
    select: { id: true, label: true, position: true, _count: { select: { ticks: true } } },
    orderBy: LIST_ORDER,
  })
  return rows.map((t) => ({ id: t.id, label: t.label, position: t.position, ticked: t._count.ticks > 0 }))
}

const rowOf = ({ id, label, ticked }: StoredTask): PosteTaskRow => ({ id, label, ticked })

/** Every list of the event, for « Gérer les postes ». */
export async function readEventTaskLists(db: OrgScopedPrisma, eventId: string): Promise<{ roleName: string; tasks: PosteTaskRow[] }[]> {
  const rows = await db.posteTask.findMany({
    where: { eventId, ...ACTIVE },
    select: { id: true, label: true, roleName: true, _count: { select: { ticks: true } } },
    orderBy: LIST_ORDER,
  })
  return [...new Set(rows.map((t) => t.roleName))].map((roleName) => ({
    roleName,
    tasks: rows.filter((t) => t.roleName === roleName).map((t) => ({ id: t.id, label: t.label, ticked: t._count.ticks > 0 })),
  }))
}

async function livePoste(db: Pick<Tx, "shift">, eventId: string, roleName: string): Promise<boolean> {
  return !!(await db.shift.findFirst({ where: { eventId, roleName, status: { not: "cancelled" } }, select: { id: true } }))
}

export type SaveTasksResult =
  | { status: "saved"; tasks: PosteTaskRow[]; before: number }
  | { status: "no_poste" }
  | { status: "anonymised" }
  | { status: "changed" | "ticked"; tasks: PosteTaskRow[]; taskId?: string }

/** Saves the whole list (planTaskList). The tasks are locked: no tick lands between the check and the write. */
export async function savePosteTasks(eventId: string, roleName: string, wanted: readonly TaskInput[], known: readonly KnownTask[], now: Date): Promise<SaveTasksResult> {
  return prisma.$transaction(async (tx) => {
    await lockPosteTasks(tx, eventId)
    // Read under the lock: the anonymisation of the event never leaves a list written after it.
    if (await tx.event.findFirst({ where: { id: eventId, personalDataAnonymizedAt: { not: null } }, select: { id: true } })) return { status: "anonymised" }
    if (!(await livePoste(tx, eventId, roleName))) return { status: "no_poste" }
    // A tick holds its task's key: it waits for this lock, or this read sees it.
    await tx.$queryRaw`SELECT id FROM "PosteTask" WHERE "eventId" = ${eventId} AND "roleName" = ${roleName} AND "retiredAt" IS NULL ORDER BY id FOR UPDATE`
    const current = await storedTasks(tx, eventId, roleName)
    const plan = planTaskList(current, wanted, known)
    if (!plan.ok) return { status: plan.reason, tasks: current.map(rowOf), ...(plan.taskId ? { taskId: plan.taskId } : {}) }
    if (plan.remove.length) await tx.posteTask.deleteMany({ where: { id: { in: plan.remove }, eventId } })
    if (plan.retire.length) await tx.posteTask.updateMany({ where: { id: { in: plan.retire }, eventId }, data: { retiredAt: now } })
    for (const { id, label, position } of plan.update) await tx.posteTask.update({ where: { id }, data: { label, position } })
    if (plan.create.length) await tx.posteTask.createMany({ data: plan.create.map((t) => ({ ...t, eventId, roleName, createdAt: now })) })
    return { status: "saved", tasks: (await storedTasks(tx, eventId, roleName)).map(rowOf), before: current.length }
  })
}

/** The poste is gone: its list stops, the ticks of its past shifts stay until their retention. */
export async function retirePosteTasks(tx: Pick<OrgScopedPrisma, "posteTask">, eventId: string, roleName: string, now: Date): Promise<void> {
  await tx.posteTask.deleteMany({ where: { eventId, roleName, ...ACTIVE, ticks: { none: {} } } })
  await tx.posteTask.updateMany({ where: { eventId, roleName, ...ACTIVE }, data: { retiredAt: now } })
}

/**
 * The lists follow a renamed poste, in the caller's transaction. A list left under the new name by a
 * poste that no longer has any shift ends first: two lists never merge.
 */
export async function renamePosteTasks(tx: Pick<OrgScopedPrisma, "posteTask">, eventId: string, from: string, to: string, now: Date): Promise<void> {
  await retirePosteTasks(tx, eventId, to, now)
  await tx.posteTask.updateMany({ where: { eventId, roleName: from }, data: { roleName: to } })
}

const SHIFT_SELECT = { id: true, roleName: true, label: true, date: true, startTime: true, endTime: true } as const
type ShiftRow = TaskShift & { label: string; date: Date }

/** The lists of these shifts, those without a task left out; same order as the shifts. */
async function viewsOf(eventId: string, shifts: readonly ShiftRow[], now: Date, timeZone: string): Promise<ShiftTasksView[]> {
  if (shifts.length === 0) return []
  const [tasks, ticks] = await Promise.all([
    prisma.posteTask.findMany({ where: { eventId, roleName: { in: [...new Set(shifts.map((s) => s.roleName))] } }, orderBy: LIST_ORDER }),
    prisma.posteTaskTick.findMany({ where: { eventId, shiftId: { in: shifts.map((s) => s.id) } }, select: { taskId: true, shiftId: true } }),
  ])
  const done = new Set(ticks.map((t) => `${t.shiftId}:${t.taskId}`))
  return shifts.flatMap((s) => {
    const list = tasks.filter((t) => t.roleName === s.roleName && taskOnShift(t, s, timeZone, done.has(`${s.id}:${t.id}`)))
    if (list.length === 0) return []
    const { state, opensAt, earlier } = taskWindow(s, now, timeZone)
    return [{
      shiftId: s.id, roleName: s.roleName, label: s.label, date: s.date.toISOString().slice(0, 10), startTime: s.startTime, endTime: s.endTime,
      state, opensAt: opensAt.toISOString(), earlier, tasks: list.map((t) => ({ id: t.id, label: t.label, done: done.has(`${s.id}:${t.id}`) })),
    }]
  })
}

/** Two days of margin for the zone and a night shift: taskWindow decides on the real end. */
const recentShifts = (now: Date) => ({ status: { not: "cancelled" }, date: { gte: daysAgo(now, POSTE_TASK_CLOSES_DAYS + 2) } })
const SHIFT_ORDER = [{ date: "asc" as const }, { startTime: "asc" as const }, { id: "asc" as const }]

/** Who holds the personal link, on which event. */
export type TaskHolder = { volunteerId: string; eventId: string; timeZone: string }

const heldBy = (h: TaskHolder) => ({ registrations: { some: { volunteerId: h.volunteerId, status: "active" } } })

/** The lists of the person's confirmed shifts that can be ticked, and of the next one of each poste. */
export async function readOwnTasks(h: TaskHolder, now: Date): Promise<ShiftTasksView[]> {
  const shifts = await prisma.shift.findMany({ where: { eventId: h.eventId, ...recentShifts(now), ...heldBy(h) }, select: SHIFT_SELECT, orderBy: SHIFT_ORDER })
  const ahead = new Set<string>()
  const shown = shifts.filter((s) => {
    const { state } = taskWindow(s, now, h.timeZone)
    if (state !== "before") return state === "open"
    if (ahead.has(s.roleName)) return false
    ahead.add(s.roleName)
    return true
  })
  return viewsOf(h.eventId, shown, now, h.timeZone)
}

/** « Jour J »: the lists that can be ticked now, latest shift first. */
export async function readDayTasks(db: OrgScopedPrisma, eventId: string, shiftWhere: Prisma.ShiftWhereInput, now: Date, timeZone: string): Promise<ShiftTasksView[]> {
  const shifts = await db.shift.findMany({ where: { AND: [{ eventId, ...recentShifts(now) }, shiftWhere] }, select: SHIFT_SELECT, orderBy: SHIFT_ORDER })
  const open = shifts.filter((s) => taskWindow(s, now, timeZone).state === "open").reverse()
  return viewsOf(eventId, open, now, timeZone)
}

export type TickInput = { shiftId: string; taskId: string; done: boolean }
export type TickResult = "ok" | "closed" | "no_task"

/**
 * Sets a task done or not on a shift: the wanted state, never a toggle, so a repeated or a
 * simultaneous request changes nothing more. `holder`: only a shift that person is confirmed on.
 */
export async function setTaskDone(eventId: string, input: TickInput, now: Date, timeZone: string, holder?: TaskHolder): Promise<TickResult> {
  return prisma.$transaction(async (tx) => {
    const shift = await tx.shift.findFirst({ where: { id: input.shiftId, eventId, status: { not: "cancelled" }, ...(holder ? heldBy(holder) : {}) }, select: SHIFT_SELECT })
    if (!shift || taskWindow(shift, now, timeZone).state !== "open") return "closed"
    // Its key held until the end: the organisers' save waits, or this one sees the task gone.
    await tx.$queryRaw`SELECT id FROM "PosteTask" WHERE id = ${input.taskId} AND "eventId" = ${eventId} FOR KEY SHARE`
    const task = await tx.posteTask.findFirst({ where: { id: input.taskId, eventId, roleName: shift.roleName }, select: { createdAt: true, retiredAt: true } })
    const key = { taskId: input.taskId, shiftId: shift.id }
    const ticked = !!task && (await tx.posteTaskTick.count({ where: key })) > 0
    if (!task || !taskOnShift(task, shift, timeZone, ticked)) return "no_task"
    if (input.done) await tx.posteTaskTick.createMany({ data: [{ ...key, eventId, tickedAt: now }], skipDuplicates: true })
    else await tx.posteTaskTick.deleteMany({ where: key })
    return "ok"
  })
}
