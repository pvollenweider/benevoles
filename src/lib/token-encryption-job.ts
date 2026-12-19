// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { prisma } from "./prisma"
import { reportError } from "./report-error"
import { decryptValue, encryptValue, keyring, needsReencryption } from "./token-vault"

/**
 * Daily token maintenance, run by the cleanup cron (#290, #313). No-op without a key.
 *
 * 1. Encrypts the clear-text tokens left in the `…Legacy` columns and empties them.
 * 2. Re-encrypts with the current key whatever is still encrypted with a previous key (or in
 *    the pre-key-id v1 format), so a rotated key can be retired once this reports nothing left.
 *
 * Every row is updated only if its value is still the one read, so concurrent runs can't
 * double-process or lose a token.
 */

type Row = { id: string; value: string | null }
type Table = {
  name: "registrations" | "sectorLeaders" | "memberInvites" | "availabilityRequests" | "orgLinks" | "adminTotpSecrets" | "adminTotpPending"
  legacy?: (take: number) => Promise<Row[]>
  encrypted: (take: number, notPrefix: string) => Promise<Row[]>
  update: (id: string, from: { legacy?: string; enc?: string }, enc: string) => Promise<number>
}

const tables: Table[] = [
  {
    name: "registrations",
    legacy: (take) => prisma.registration.findMany({ where: { editTokenLegacy: { not: null } }, select: { id: true, editTokenLegacy: true }, take })
      .then((rows) => rows.map((r) => ({ id: r.id, value: r.editTokenLegacy }))),
    encrypted: (take, notPrefix) => prisma.registration.findMany({ where: { editTokenEnc: { not: null }, NOT: { editTokenEnc: { startsWith: notPrefix } } }, select: { id: true, editTokenEnc: true }, take })
      .then((rows) => rows.map((r) => ({ id: r.id, value: r.editTokenEnc }))),
    update: (id, from, enc) => prisma.registration.updateMany({
      where: { id, ...(from.legacy ? { editTokenLegacy: from.legacy } : { editTokenEnc: from.enc }) },
      data: { editTokenEnc: enc, editTokenLegacy: null },
    }).then((r) => r.count),
  },
  {
    name: "sectorLeaders",
    legacy: (take) => prisma.sectorLeader.findMany({ where: { tokenLegacy: { not: null } }, select: { id: true, tokenLegacy: true }, take })
      .then((rows) => rows.map((r) => ({ id: r.id, value: r.tokenLegacy }))),
    encrypted: (take, notPrefix) => prisma.sectorLeader.findMany({ where: { tokenEnc: { not: null }, NOT: { tokenEnc: { startsWith: notPrefix } } }, select: { id: true, tokenEnc: true }, take })
      .then((rows) => rows.map((r) => ({ id: r.id, value: r.tokenEnc }))),
    update: (id, from, enc) => prisma.sectorLeader.updateMany({
      where: { id, ...(from.legacy ? { tokenLegacy: from.legacy } : { tokenEnc: from.enc }) },
      data: { tokenEnc: enc, tokenLegacy: null },
    }).then((r) => r.count),
  },
  {
    name: "memberInvites",
    legacy: (take) => prisma.memberInvite.findMany({ where: { tokenLegacy: { not: null } }, select: { id: true, tokenLegacy: true }, take })
      .then((rows) => rows.map((r) => ({ id: r.id, value: r.tokenLegacy }))),
    encrypted: (take, notPrefix) => prisma.memberInvite.findMany({ where: { tokenEnc: { not: null }, NOT: { tokenEnc: { startsWith: notPrefix } } }, select: { id: true, tokenEnc: true }, take })
      .then((rows) => rows.map((r) => ({ id: r.id, value: r.tokenEnc }))),
    update: (id, from, enc) => prisma.memberInvite.updateMany({
      where: { id, ...(from.legacy ? { tokenLegacy: from.legacy } : { tokenEnc: from.enc }) },
      data: { tokenEnc: enc, tokenLegacy: null },
    }).then((r) => r.count),
  },
  {
    // The organisation-wide personal link (#1429), on the Volunteer row.
    name: "orgLinks",
    legacy: (take) => prisma.volunteer.findMany({ where: { orgLinkTokenLegacy: { not: null } }, select: { id: true, orgLinkTokenLegacy: true }, take })
      .then((rows) => rows.map((r) => ({ id: r.id, value: r.orgLinkTokenLegacy }))),
    encrypted: (take, notPrefix) => prisma.volunteer.findMany({ where: { orgLinkTokenEnc: { not: null }, NOT: { orgLinkTokenEnc: { startsWith: notPrefix } } }, select: { id: true, orgLinkTokenEnc: true }, take })
      .then((rows) => rows.map((r) => ({ id: r.id, value: r.orgLinkTokenEnc }))),
    update: (id, from, enc) => prisma.volunteer.updateMany({
      where: { id, ...(from.legacy ? { orgLinkTokenLegacy: from.legacy } : { orgLinkTokenEnc: from.enc }) },
      data: { orgLinkTokenEnc: enc, orgLinkTokenLegacy: null },
    }).then((r) => r.count),
  },
  {
    // The availability links (#1146), same columns as MemberInvite.
    name: "availabilityRequests",
    legacy: (take) => prisma.availabilityRequest.findMany({ where: { tokenLegacy: { not: null } }, select: { id: true, tokenLegacy: true }, take })
      .then((rows) => rows.map((r) => ({ id: r.id, value: r.tokenLegacy }))),
    encrypted: (take, notPrefix) => prisma.availabilityRequest.findMany({ where: { tokenEnc: { not: null }, NOT: { tokenEnc: { startsWith: notPrefix } } }, select: { id: true, tokenEnc: true }, take })
      .then((rows) => rows.map((r) => ({ id: r.id, value: r.tokenEnc }))),
    update: (id, from, enc) => prisma.availabilityRequest.updateMany({
      where: { id, ...(from.legacy ? { tokenLegacy: from.legacy } : { tokenEnc: from.enc }) },
      data: { tokenEnc: enc, tokenLegacy: null },
    }).then((r) => r.count),
  },
  {
    // The super admin's second factor (pentest F6): never in clear, so re-encryption only, of the
    // confirmed secret and of an enrolment not confirmed yet.
    name: "adminTotpSecrets",
    encrypted: (take, notPrefix) => prisma.adminUser.findMany({ where: { totpSecretEnc: { not: null }, NOT: { totpSecretEnc: { startsWith: notPrefix } } }, select: { id: true, totpSecretEnc: true }, take })
      .then((rows) => rows.map((r) => ({ id: r.id, value: r.totpSecretEnc }))),
    update: (id, from, enc) => prisma.adminUser.updateMany({ where: { id, totpSecretEnc: from.enc }, data: { totpSecretEnc: enc } }).then((r) => r.count),
  },
  {
    name: "adminTotpPending",
    encrypted: (take, notPrefix) => prisma.adminUser.findMany({ where: { totpPendingSecretEnc: { not: null }, NOT: { totpPendingSecretEnc: { startsWith: notPrefix } } }, select: { id: true, totpPendingSecretEnc: true }, take })
      .then((rows) => rows.map((r) => ({ id: r.id, value: r.totpPendingSecretEnc }))),
    update: (id, from, enc) => prisma.adminUser.updateMany({ where: { id, totpPendingSecretEnc: from.enc }, data: { totpPendingSecretEnc: enc } }).then((r) => r.count),
  },
]

export async function encryptLegacyTokens(opts: { batchSize?: number; maxBatches?: number } = {}) {
  const ring = keyring()
  if (!ring.current) return { enabled: false as const }
  const batchSize = opts.batchSize ?? 500
  const maxBatches = opts.maxBatches ?? 20
  const prefix = `v2:${ring.current.id}:`

  const encrypted = { registrations: 0, sectorLeaders: 0, memberInvites: 0, availabilityRequests: 0, orgLinks: 0 }
  const reencrypted = { registrations: 0, sectorLeaders: 0, memberInvites: 0, availabilityRequests: 0, orgLinks: 0, adminTotpSecrets: 0, adminTotpPending: 0 }
  // Values that cannot be read (#1802): under a key no longer configured, or corrupt. Counted and
  // skipped, never fatal: one of them used to stop every table after it, every night, and the key
  // rotation never finished.
  const unreadable = { registrations: 0, sectorLeaders: 0, memberInvites: 0, availabilityRequests: 0, orgLinks: 0, adminTotpSecrets: 0, adminTotpPending: 0 }

  for (const t of tables) {
    for (let i = 0; t.legacy && i < maxBatches; i++) {
      const name = t.name as keyof typeof encrypted
      const rows = await t.legacy(batchSize)
      for (const r of rows) encrypted[name] += await t.update(r.id, { legacy: r.value! }, encryptValue(r.value!, ring)!)
      if (rows.length < batchSize) break
    }
    for (let i = 0; i < maxBatches; i++) {
      const rows = (await t.encrypted(batchSize, prefix)).filter((r) => r.value && needsReencryption(r.value, ring))
      let progress = 0
      for (const r of rows) {
        let clear: string
        try {
          clear = decryptValue(r.value!, ring)
        } catch {
          unreadable[t.name]++
          continue
        }
        const done = await t.update(r.id, { enc: r.value! }, encryptValue(clear, ring)!)
        reencrypted[t.name] += done
        progress += done
      }
      // A batch of unreadable rows only comes back the same: stop this table, not the job.
      if (rows.length < batchSize || progress === 0) break
    }
  }

  const stuck = Object.entries(unreadable).filter(([, n]) => n > 0)
  if (stuck.length > 0) {
    // Counts and table names only: never a value.
    reportError("token.encryption.unreadable")(new Error(`Unreadable encrypted values: ${stuck.map(([name, n]) => `${name}=${n}`).join(", ")}`))
  }
  return { enabled: true as const, keyId: ring.current.id, encrypted, reencrypted, unreadable }
}
