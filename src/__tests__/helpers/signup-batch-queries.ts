/**
 * The public sign-up counts places with two `registration.groupBy` for the whole selection
 * (#1838). Suites written against the former per-shift `count` and `aggregate` keep their mocks:
 * this answers each `groupBy` by calling them once per shift, with the same arguments as before,
 * so a test that makes a shift full or sets a waiting position still does.
 */
type RegistrationCounts = {
  count: (args: { where: Record<string, unknown> }) => Promise<number>
  aggregate: (args: { where: Record<string, unknown>; _max: unknown }) => Promise<{ _max: { waitingPosition: number | null } }>
}
type GroupByArgs = { where: { shiftId: { in: string[] } } & Record<string, unknown>; _count?: unknown; _max?: unknown }

export async function groupByViaCount(registration: unknown, args: unknown) {
  const reg = registration as RegistrationCounts
  const a = args as GroupByArgs
  return Promise.all(a.where.shiftId.in.map(async (shiftId) => {
    const where = { ...a.where, shiftId }
    if (a._count) return { shiftId, _count: { _all: await reg.count({ where }) } }
    return { shiftId, _max: (await reg.aggregate({ where, _max: a._max }))._max }
  }))
}

/**
 * The public sign-up inserts its registrations in one `createManyAndReturn` (#1838): answered
 * here by the suite's own `create` mock, once per row and in order, so its assertions still hold.
 */
export async function createManyViaCreate(registration: unknown, args: unknown) {
  const reg = registration as { create: (args: { data: unknown }) => Promise<unknown> }
  const out: unknown[] = []
  for (const data of (args as { data: unknown[] }).data) out.push(await reg.create({ data }))
  return out
}
