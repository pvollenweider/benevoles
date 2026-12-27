// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { prisma } from "./prisma"
import { isMeaningfulWrite } from "./org-inactivity"
import { touchOrgActivity } from "./org-activity"

/**
 * Returns a Prisma client extended so every operation on a tenant-owned model is constrained
 * to the given organization — reads, writes and deletes alike (#268). Routes under /admin get it
 * from requireOrgSession()/getOrgContext() and must not import the raw client (ESLint
 * no-restricted-imports enforces it, with a justified per-file exception where a route really
 * works across tenants or on non-tenant models).
 *
 * How each operation is constrained:
 * - multi-row (findMany, findFirst, count, aggregate, groupBy, updateMany, deleteMany): the org
 *   filter is AND-ed into `where`, so rows of other orgs are simply never matched;
 * - by unique key (findUnique, update, delete, upsert): the target row's owner is read first and
 *   the operation refused (findUnique: null; others: TenantAccessError) if it belongs elsewhere —
 *   a unique `where` (e.g. a compound key) can't always be combined with an arbitrary filter;
 * - create/createMany: direct models get `organizationId` forced; event-owned models must point
 *   to an event of this org. A front-desk grant (adminEventAccess, #1142) is a direct model that
 *   also names an event and an admin account: both must be this organisation's, or it is refused;
 *   and no update may name its organisation, event or account afterwards (assertGrantDataImmutable).
 *
 * A row of another org therefore behaves exactly like a row that doesn't exist.
 *
 * Nested writes are outside that net. Prisma applies connect, connectOrCreate, create,
 * createMany, set, disconnect, update, updateMany, upsert and delete under a relation field in
 * the same query; the extension only receives the root operation and its top-level arguments.
 * eventIdOf does read data.event.connect.id for an event-owned create, but that is one specific
 * parent check, not a traversal. Rule: never connect/connectOrCreate to an id coming from the
 * request, and declare every nested write in
 * src/lib/__tests__/prisma-nested-writes-guard.test.ts with its justification; that test also
 * fails when an entry no longer matches code.
 */

/** Models carrying organizationId themselves. */
const DIRECT = ["event", "volunteer", "orgLog", "orgSlugHistory", "targetedMessage", "scheduledMessage", "mcpMessageDraft", "mcpChangeProposal", "sendBatch", "messageTemplate", "duplicateDismissal", "organizationLogo", "erasureRecord", "adminEventAccess", "volunteerAbsence"] as const
/** Models owned through their event (eventId → Event.organizationId). */
const EVENT_OWNED = ["shift", "shiftRecurrence", "registration", "memberInvite", "eventPage", "sectorLeader", "eventMilestone", "eventLog", "eventQuestion", "questionAnswer", "eventGroupLink", "shiftShareLink", "rosterConsent", "sector", "shiftSwapRequest", "eventPlace", "eventVolunteerLimit", "availabilityRequest", "availabilityDay", "availabilityRange", "draftAssignment", "draftPublication", "proposalRun", "eventVolunteerTarget", "eventReminderRule", "reminderOccurrence", "registrationSeries", "seriesHandover", "teamNote", "posteNote", "posteTask", "posteTaskTick", "replacementPoolMember", "replacementCallLink"] as const

type DirectModel = (typeof DIRECT)[number]
type EventOwnedModel = (typeof EVENT_OWNED)[number]
type ScopedModel = DirectModel | EventOwnedModel

const MULTI_ROW_OPS = ["findMany", "findFirst", "findFirstOrThrow", "count", "aggregate", "groupBy", "updateMany", "deleteMany", "updateManyAndReturn"]
const UNIQUE_OPS = ["findUnique", "findUniqueOrThrow", "update", "delete", "upsert"]
const CREATE_OPS = ["create", "createMany", "createManyAndReturn"]

export class TenantAccessError extends Error {
  // Same code as Prisma's "record not found", so a caller treating P2025 as a 404 handles a
  // cross-tenant id the same way.
  readonly code = "P2025"
  constructor(model: string, operation: string) {
    super(`${model}.${operation}: record not found in this organization`)
    this.name = "TenantAccessError"
  }
}

const isDirect = (m: string): m is DirectModel => (DIRECT as readonly string[]).includes(m)
const isEventOwned = (m: string): m is EventOwnedModel => (EVENT_OWNED as readonly string[]).includes(m)

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type AnyArgs = Record<string, any>
/**
 * The client the ownership checks read with: the base client, or the caller's transaction
 * (#1848), so a check sees the rows the transaction wrote and uses its connection.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type CheckClient = any
const delegate = (checks: CheckClient, model: ScopedModel) => checks[model]

function orgFilter(model: ScopedModel, organizationId: string): AnyArgs {
  return isDirect(model) ? { organizationId } : { event: { organizationId } }
}

async function ownerOf(checks: CheckClient, model: ScopedModel, where: AnyArgs): Promise<string | null | undefined> {
  if (isDirect(model)) {
    const row = await delegate(checks, model).findUnique({ where, select: { organizationId: true } })
    return row ? row.organizationId : undefined
  }
  const row = await delegate(checks, model).findUnique({ where, select: { event: { select: { organizationId: true } } } })
  return row ? row.event.organizationId : undefined
}

function eventIdOf(data: AnyArgs): string | undefined {
  return data.eventId ?? data.event?.connect?.id
}

async function assertEventsOwned(checks: CheckClient, eventIds: (string | undefined)[], organizationId: string, model: string, operation: string) {
  const ids = [...new Set(eventIds)]
  if (ids.some((id) => !id)) throw new TenantAccessError(model, operation)
  const count = await checks.event.count({ where: { id: { in: ids as string[] }, organizationId } })
  if (count !== ids.length) throw new TenantAccessError(model, operation)
}

/**
 * A front-desk grant (#1142) carries `organizationId` like any direct model, and points to an
 * event and an admin account besides: a grant of this organisation on another one's event, or
 * for another one's account, must not be creatable through this client.
 */
async function assertGrantTargetsOwned(checks: CheckClient, rows: AnyArgs[], organizationId: string, model: string, operation: string) {
  await assertEventsOwned(checks, rows.map(eventIdOf), organizationId, model, operation)
  const adminIds = [...new Set(rows.map((d): string | undefined => d.adminUserId ?? d.adminUser?.connect?.id))]
  if (adminIds.some((id) => !id)) throw new TenantAccessError(model, operation)
  const count = await checks.adminUser.count({ where: { id: { in: adminIds as string[] }, organizationId } })
  if (count !== adminIds.length) throw new TenantAccessError(model, operation)
}

/** What a front-desk grant is about: its organisation, its event, its account. Never rewritten. */
const GRANT_IMMUTABLE = ["organizationId", "eventId", "adminUserId", "organization", "event", "adminUser"] as const

/**
 * A front-desk grant (#1142) is immutable in its organisation, event and account: only
 * `revokedAt` and `expiresAt` change. An update that names one of them, as a scalar or through
 * its relation (`event: { connect }`, `adminUser: { connect }`, `organization: { connect }`, or
 * any other nested write there), is refused whatever the value, even the current one: otherwise
 * organisation A's client could move its own grant to organisation B, or point it at another
 * tenant's event or account, past the checks made when the grant was created.
 */
function assertGrantDataImmutable(data: unknown, model: string, operation: string) {
  const rows = Array.isArray(data) ? data : [data]
  for (const row of rows) {
    if (!row || typeof row !== "object") continue
    if (GRANT_IMMUTABLE.some((field) => Object.hasOwn(row, field))) throw new TenantAccessError(model, operation)
  }
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Query = (a: any) => Promise<unknown>

/**
 * One operation of a tenant model, constrained to the organisation (see the header). `checks` is
 * the client the ownership reads go through: the base client outside a transaction, the
 * transaction itself inside one (#1848).
 */
async function scopedOperation(organizationId: string, checks: CheckClient, m: ScopedModel, operation: string, args: unknown, query: Query) {
  const model = m.charAt(0).toUpperCase() + m.slice(1)
  if (!isDirect(m) && !isEventOwned(m)) return query(args)
  const a = (args ?? {}) as AnyArgs

  if (m === "adminEventAccess") {
    if (operation === "update" || operation === "updateMany" || operation === "updateManyAndReturn") assertGrantDataImmutable(a.data, model, operation)
    // The update side of an upsert, checked whether or not the row exists yet.
    if (operation === "upsert") assertGrantDataImmutable(a.update, model, operation)
  }

  if (MULTI_ROW_OPS.includes(operation)) {
    a.where = a.where ? { AND: [a.where, orgFilter(m, organizationId)] } : orgFilter(m, organizationId)
    return query(a)
  }

  if (UNIQUE_OPS.includes(operation)) {
    const owner = await ownerOf(checks, m, a.where)
    if (owner === organizationId) return query(a)
    if (owner === undefined && operation === "upsert") {
      // Row doesn't exist yet: the upsert will create it — same rules as create.
      if (m === "adminEventAccess") await assertGrantTargetsOwned(checks, [a.create ?? {}], organizationId, model, operation)
      if (isDirect(m)) a.create = { ...a.create, organizationId }
      else await assertEventsOwned(checks, [eventIdOf(a.create)], organizationId, model, operation)
      return query(a)
    }
    if (operation === "findUnique") return null
    throw new TenantAccessError(model, operation)
  }

  if (CREATE_OPS.includes(operation)) {
    const rows: AnyArgs[] = Array.isArray(a.data) ? a.data : [a.data]
    if (m === "adminEventAccess") await assertGrantTargetsOwned(checks, rows, organizationId, model, operation)
    if (isDirect(m)) {
      const forced = rows.map((d) => ({ ...d, organizationId }))
      a.data = Array.isArray(a.data) ? forced : forced[0]
    } else {
      await assertEventsOwned(checks, rows.map(eventIdOf), organizationId, model, operation)
    }
    return query(a)
  }

  // Any other operation on a tenant model is refused rather than silently unscoped.
  throw new TenantAccessError(model, operation)
}

/** The operation, then the organisation's activity (#811) for its own meaningful writes. */
async function scopedWithActivity(organizationId: string, checks: CheckClient, m: ScopedModel, operation: string, args: unknown, query: Query) {
  if (isMeaningfulWrite(m, operation) || (m === ("organization" as string) && operation === "update")) {
    const result = await scopedOperation(organizationId, checks, m, operation, args, query)
    void touchOrgActivity(organizationId)
    return result
  }
  return scopedOperation(organizationId, checks, m, operation, args, query)
}

const lowerModel = (model: string) => model.charAt(0).toLowerCase() + model.slice(1)

/**
 * A transaction client of the base client, constrained like the scoped client (#1848). A Prisma
 * transaction client cannot be extended (no `$extends`), so each model's operations are wrapped
 * here and go through the same `scopedOperation`, with the transaction as the checks client: a
 * check sees the rows written earlier in the same transaction, and needs no second connection
 * from the pool while the transaction holds one. Anything else (raw queries, models outside the
 * tenant lists) is the transaction's own.
 */
export function scopeTransaction<T extends object>(organizationId: string, tx: T): T {
  const models = new Map<string, unknown>()
  return new Proxy(tx, {
    get(target, prop, receiver) {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const value = Reflect.get(target, prop, receiver) as any
      if (typeof prop !== "string" || prop.startsWith("$") || !value || typeof value !== "object") {
        return typeof value === "function" ? value.bind(target) : value
      }
      const m = lowerModel(prop) as ScopedModel
      if (!isDirect(m) && !isEventOwned(m)) return value
      if (!models.has(prop)) {
        models.set(prop, new Proxy(value, {
          get(delegateTarget, op, delegateReceiver) {
            const fn = Reflect.get(delegateTarget, op, delegateReceiver)
            if (typeof op !== "string" || typeof fn !== "function") return fn
            return (args: unknown) => scopedWithActivity(organizationId, tx, m, op, args, (a) => fn.call(delegateTarget, a))
          },
        }))
      }
      return models.get(prop)
    },
  })
}

export function getOrgClient(organizationId: string) {
  const client = prisma.$extends({
    name: "org-scoped",
    query: {
      $allModels: {
        async $allOperations({ model, operation, args, query }) {
          return scopedWithActivity(organizationId, prisma, lowerModel(model) as ScopedModel, operation, args, query)
        },
      },
    },
  })
  // An interactive transaction (#1848) runs on the base client, its operations wrapped by
  // scopeTransaction: the ownership checks then run in the transaction. The array form keeps the
  // scoped client's own queries, already built and checked one by one.
  return new Proxy(client, {
    get(target, prop, receiver) {
      if (prop !== "$transaction") return Reflect.get(target, prop, receiver)
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      return (arg: unknown, options?: any) => typeof arg === "function"
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        ? prisma.$transaction((tx) => (arg as (t: any) => Promise<unknown>)(scopeTransaction(organizationId, tx)), options)
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        : (target.$transaction as any)(arg, options)
    },
  })
}

export type OrgScopedPrisma = ReturnType<typeof getOrgClient>
