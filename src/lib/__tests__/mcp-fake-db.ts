// An in-memory stand-in for the Prisma models of the MCP connector (#1742), with just the queries
// src/lib/mcp-oauth-store.ts and the MCP routes use. Relations are resolved like Prisma's `include`
// and `select`, and deleting a grant deletes its codes and tokens (onDelete: Cascade).

type Grant = { id: string; organizationId: string; adminUserId: string; clientId: string; clientName: string; scopes: string[]; sessionVersion: number; createdAt: Date; lastUsedAt: Date | null }
type Code = { codeHash: string; grantId: string; codeChallenge: string; redirectUri: string; resource: string; scopes: string[]; expiresAt: Date; createdAt: Date; usedAt?: Date | null; family?: string | null }
type Token = { tokenHash: string; grantId: string; kind: string; family: string; familyCreatedAt: Date; scopes: string[]; resource: string; expiresAt: Date; usedAt: Date | null; createdAt: Date }
type User = { id: string; name: string; isActive: boolean; role: string; organizationId: string | null; sessionVersion: number }
type Org = { id: string; name: string; active: boolean; mcpEnabled: boolean; suspendedAt?: Date | null; mcpPersonalDataAllowed?: boolean; timeZone?: string | null; betaOptInAt?: Date | null }

export function createMcpFakeDb() {
  const state = {
    drafts: [] as (Record<string, unknown> & { id: string; organizationId: string; expiresAt: Date })[],
    proposals: [] as (Record<string, unknown> & { id: string; organizationId: string; expiresAt: Date })[],
    globalEnabled: true,
    // When the operator last switched the connector on (audit A4): codes and families before it are refused.
    globalSince: new Date(Date.UTC(2026, 0, 1)),
    // A raw stored value instead of the one built from globalEnabled and globalSince (null: built).
    globalValue: null as unknown,
    // The operator's open beta capabilities (« beta.capabilities »).
    openBeta: ["aiAssistants"] as string[],
    logBroken: false,
    users: new Map<string, User>(),
    orgs: new Map<string, Org>(),
    grants: new Map<string, Grant>(),
    codes: new Map<string, Code>(),
    tokens: new Map<string, Token>(),
    logs: [] as Record<string, unknown>[],
    // The raw queries run, in order (row locks).
    locks: [] as string[],
    clock: 0,
  }
  let seq = 0
  // Strictly increasing creation times, so « first of a family » is well defined.
  const stamp = () => new Date(Date.UTC(2026, 11, 15) + ++state.clock)

  const grantFacts = (g: Grant) => {
    const u = state.users.get(g.adminUserId)!
    const o = state.orgs.get(g.organizationId)!
    return { ...g, adminUser: { isActive: u.isActive, role: u.role, organizationId: u.organizationId, sessionVersion: u.sessionVersion, name: u.name }, organization: { active: o.active, mcpEnabled: o.mcpEnabled, suspendedAt: o.suspendedAt ?? null, mcpPersonalDataAllowed: o.mcpPersonalDataAllowed ?? false } }
  }
  const deleteGrant = (id: string) => {
    state.grants.delete(id)
    for (const [k, c] of state.codes) if (c.grantId === id) state.codes.delete(k)
    for (const [k, t] of state.tokens) if (t.grantId === id) state.tokens.delete(k)
  }

  const switchRow = () => state.globalValue !== null ? { value: state.globalValue } : state.globalEnabled ? { value: { enabled: true, since: state.globalSince.toISOString() } } : null
  const lockedOrg = (id: string) => {
    const o = state.orgs.get(id)
    return o ? { active: o.active, mcpEnabled: o.mcpEnabled, mcpPersonalDataAllowed: o.mcpPersonalDataAllowed ?? false, suspendedAt: o.suspendedAt ?? null } : null
  }

  const db = {
    platformSetting: {
      findUnique: async ({ where }: { where: { key: string } }) =>
        where.key === "beta.capabilities" ? { value: state.openBeta } : switchRow(),
      upsert: async ({ update }: { where: { key: string }; create: { value: object }; update: { value: object } }) => {
        state.globalValue = update.value
      },
    },
    organization: {
      findUnique: async ({ where }: { where: { id: string } }) => state.orgs.get(where.id) ?? null,
    },
    adminUser: {
      findUnique: async ({ where }: { where: { id: string } }) => state.users.get(where.id) ?? null,
    },
    mcpGrant: {
      findUnique: async ({ where }: { where: { id?: string; adminUserId_clientId?: { adminUserId: string; clientId: string } } }) =>
        where.id !== undefined ? state.grants.get(where.id) ?? null
          : [...state.grants.values()].find((g) => g.adminUserId === where.adminUserId_clientId!.adminUserId && g.clientId === where.adminUserId_clientId!.clientId) ?? null,
      upsert: async ({ where, create, update }: { where: { adminUserId_clientId: { adminUserId: string; clientId: string } }; create: Omit<Grant, "id" | "createdAt" | "lastUsedAt">; update: Partial<Grant> }) => {
        const found = [...state.grants.values()].find((g) => g.adminUserId === where.adminUserId_clientId.adminUserId && g.clientId === where.adminUserId_clientId.clientId)
        if (found) {
          Object.assign(found, update)
          return { id: found.id }
        }
        const g: Grant = { id: `grant-${++seq}`, createdAt: stamp(), lastUsedAt: null, ...create }
        state.grants.set(g.id, g)
        return { id: g.id }
      },
      update: async ({ where, data }: { where: { id: string }; data: Partial<Grant> }) => Object.assign(state.grants.get(where.id)!, data),
      findMany: async ({ where }: { where: { organizationId: string; adminUserId?: string } }) =>
        [...state.grants.values()].filter((g) => g.organizationId === where.organizationId && (where.adminUserId === undefined || g.adminUserId === where.adminUserId)).map(grantFacts),
      findFirst: async ({ where }: { where: { id: string; organizationId: string } }) => {
        const g = state.grants.get(where.id)
        return g && g.organizationId === where.organizationId ? g : null
      },
      deleteMany: async ({ where }: { where: { id?: string; organizationId?: string; adminUserId?: string } }) => {
        const doomed = [...state.grants.values()].filter((g) => (where.organizationId === undefined || g.organizationId === where.organizationId) && (where.adminUserId === undefined || g.adminUserId === where.adminUserId) && (where.id === undefined || g.id === where.id))
        doomed.forEach((g) => deleteGrant(g.id))
        return { count: doomed.length }
      },
    },
    mcpAuthCode: {
      create: async ({ data }: { data: Omit<Code, "createdAt"> }) => {
        // The real clock, like token families: both are compared with the switch's `since`.
        state.codes.set(data.codeHash, { ...data, createdAt: new Date(), usedAt: null, family: null })
      },
      updateMany: async ({ where, data }: { where: { codeHash: string; usedAt?: null }; data: { usedAt?: Date; family: string | null } }) => {
        const c = state.codes.get(where.codeHash)
        if (!c || ("usedAt" in where && c.usedAt)) return { count: 0 }
        Object.assign(c, data)
        return { count: 1 }
      },
      findUnique: async ({ where }: { where: { codeHash: string } }) => {
        const c = state.codes.get(where.codeHash)
        return c ? { ...c, grant: grantFacts(state.grants.get(c.grantId)!) } : null
      },
      deleteMany: async ({ where }: { where: { codeHash?: string; grantId?: string; expiresAt?: { lt: Date } } }) => {
        let count = 0
        for (const [k, c] of state.codes) {
          if ((where.codeHash === undefined || k === where.codeHash) && (where.grantId === undefined || c.grantId === where.grantId) && (where.expiresAt === undefined || c.expiresAt < where.expiresAt.lt)) { state.codes.delete(k); count++ }
        }
        return { count }
      },
    },
    // Event changes of lot 5a (#1742): only the daily prune here.
    mcpChangeProposal: {
      deleteMany: async ({ where }: { where: { expiresAt: { lt: Date } } }) => {
        const before = state.proposals.length
        state.proposals = state.proposals.filter((d) => !(d.expiresAt < where.expiresAt.lt))
        return { count: before - state.proposals.length }
      },
    },
    // Message drafts of lot 4 (#1742): the few operations the draft tool uses.
    mcpMessageDraft: {
      deleteMany: async ({ where }: { where: { expiresAt: { lt: Date } } }) => {
        const before = state.drafts.length
        state.drafts = state.drafts.filter((d) => !(d.expiresAt < where.expiresAt.lt))
        return { count: before - state.drafts.length }
      },
      count: async ({ where }: { where: { organizationId: string; expiresAt: { gt: Date } } }) => state.drafts.filter((d) => d.organizationId === where.organizationId && d.expiresAt > where.expiresAt.gt).length,
      create: async ({ data }: { data: Record<string, unknown> & { organizationId: string; expiresAt: Date } }) => {
        const row = { ...data, id: `draft-${state.drafts.length + 1}` }
        state.drafts.push(row)
        return { id: row.id }
      },
    },
    mcpToken: {
      createMany: async ({ data }: { data: Omit<Token, "createdAt" | "usedAt">[] }) => {
        for (const t of data) state.tokens.set(t.tokenHash, { ...t, usedAt: null, createdAt: stamp() })
      },
      findUnique: async ({ where }: { where: { tokenHash: string } }) => {
        const t = state.tokens.get(where.tokenHash)
        return t ? { ...t, grant: grantFacts(state.grants.get(t.grantId)!) } : null
      },
      updateMany: async ({ where, data }: { where: { tokenHash: string; usedAt: null }; data: { usedAt: Date } }) => {
        const t = state.tokens.get(where.tokenHash)
        if (!t || t.usedAt !== null) return { count: 0 }
        t.usedAt = data.usedAt
        return { count: 1 }
      },
      deleteMany: async ({ where }: { where: { family?: string | { notIn: string[] }; grantId?: string; kind?: string; expiresAt?: { lt: Date } } }) => {
        let count = 0
        for (const [k, t] of state.tokens) {
          const fam = where.family === undefined || (typeof where.family === "string" ? t.family === where.family : !where.family.notIn.includes(t.family))
          if (fam && (where.grantId === undefined || t.grantId === where.grantId) && (where.kind === undefined || t.kind === where.kind) && (where.expiresAt === undefined || t.expiresAt < where.expiresAt.lt)) { state.tokens.delete(k); count++ }
        }
        return { count }
      },
      findMany: async ({ where }: { where: { kind: string; expiresAt: { gte: Date } } }) =>
        [...new Set([...state.tokens.values()].filter((t) => t.kind === where.kind && t.expiresAt >= where.expiresAt.gte).map((t) => t.family))].map((family) => ({ family })),
      findFirst: async ({ where }: { where: { family: string } }) => {
        const first = [...state.tokens.values()].filter((t) => t.family === where.family).sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime())[0]
        return first ? { createdAt: first.createdAt } : null
      },
    },
    mcpAccessLog: {
      create: async ({ data }: { data: Record<string, unknown> }) => {
        if (state.logBroken) throw new Error("log store down")
        const row = { id: `log-${++seq}`, at: new Date(), outcome: "ok", ...data }
        state.logs.push(row)
        return { id: row.id }
      },
      update: async ({ where, data }: { where: { id: string }; data: { itemCount: number } }) => {
        const row = state.logs.find((l) => l.id === where.id)
        if (row) row.itemCount = data.itemCount
      },
      aggregate: async ({ where }: { where: { organizationId: string; at: { gte: Date } } }) => ({
        _sum: { itemCount: state.logs.filter((l) => l.organizationId === where.organizationId && (l.at as Date) >= where.at.gte).reduce((n, l) => n + (Number(l.itemCount) || 0), 0) || null },
      }),
      deleteMany: async ({ where }: { where: { at: { lt: Date } } }) => {
        const before = state.logs.length
        state.logs = state.logs.filter((l) => !((l.at as Date) < where.at.lt))
        return { count: before - state.logs.length }
      },
    },
    $transaction: async <T,>(fn: (tx: unknown) => Promise<T>) => fn(db),
    $executeRaw: async () => 0,
    // The row locks of the consent and the owner's settings: the rows as they are now.
    $queryRaw: async (strings: TemplateStringsArray, ...values: unknown[]) => {
      const sql = strings.join("?")
      state.locks.push(sql.replace(/\s+/g, " ").trim())
      if (sql.includes('FROM "PlatformSetting"')) { const row = switchRow(); return row ? [row] : [] }
      if (sql.includes('FROM "Organization"')) { const o = lockedOrg(values[0] as string); return o ? [o] : [] }
      if (sql.includes('FROM "McpAuthCode"')) { const c = state.codes.get(values[0] as string); return c ? [{ family: c.family }] : [] }
      if (sql.includes('FROM "McpGrant"')) {
        const g = [...state.grants.values()].find((x) => x.adminUserId === values[0] && x.clientId === values[1])
        return g ? [{ id: g.id, scopes: [...g.scopes] }] : []
      }
      return []
    },
  }

  /** A shift of the clock for every row created from now on, and the « now » to pass to the store. */
  const ageAll = (ms: number) => {
    for (const t of state.tokens.values()) {
      t.createdAt = new Date(t.createdAt.getTime() - ms)
      t.familyCreatedAt = new Date(t.familyCreatedAt.getTime() - ms)
    }
  }

  return { db, state, ageAll }
}
