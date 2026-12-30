import { describe, it, expect } from "vitest"
import fs from "node:fs"
import path from "node:path"
import { PAST_EVENT_RETENTION_YEARS } from "../past-event-retention"
import { RETENTION, RETENTION_DAYS, RETENTION_GUIDE_SOURCE, retentionGuideTable, retentionMatrixTable, TABLE_END, TABLE_START } from "../retention"

// A stated retention period must match what actually deletes the data (#486).
const root = path.join(__dirname, "..", "..", "..")
const read = (f: string) => fs.readFileSync(path.join(root, f), "utf-8")
const section = (md: string) => md.slice(md.indexOf(TABLE_START) + TABLE_START.length, md.indexOf(TABLE_END)).trim()

describe("retention policy", () => {
  it("is the table of the organisers' documentation and of docs/retention.md (npm run retention:docs)", () => {
    expect(RETENTION_GUIDE_SOURCE).toMatch(/^content\/guide\/[a-z0-9-]+\.md$/)
    expect(section(read(RETENTION_GUIDE_SOURCE))).toBe(retentionGuideTable())
    expect(section(read("docs/retention.md"))).toBe(retentionMatrixTable())
  })

  it("states the policy's durations in the short version above the table", () => {
    const guide = read(RETENTION_GUIDE_SOURCE)
    const short = guide.slice(guide.indexOf("En bref :"), guide.indexOf(TABLE_START))
    expect(short).toContain(`plus de ${PAST_EVENT_RETENTION_YEARS} ans`)
    expect(short).toContain(`effacé ${RETENTION_DAYS.deactivatedOrganization} jours plus tard`)
    expect(short).toContain(`jusqu'à ${Math.max(RETENTION_DAYS.localBackup, RETENTION_DAYS.offsiteBackup)} jours`)
    // A duration added there needs its own line above.
    expect(short.match(/\d+ (jours|ans|mois)/g)).toHaveLength(3)
  })

  it("drives the cleanup cron: no hard-coded duration left there", () => {
    const cron = read("src/app/api/cron/cleanup/route.ts")
    for (const key of ["deactivatedOrganization", "deactivatedAdmin", "failedNotification", "targetedMessage", "deliveryOutcome", "mergedMemberTombstone", "videoFeedback", "emailLimitHit", "sendBatch", "operatorAlert", "deliveryCounter"]) expect(cron).toContain(`RETENTION_DAYS.${key}`)
    expect(cron).not.toMatch(/\d+\s*\*\s*24\s*\*\s*60\s*\*\s*60\s*\*\s*1000/)
  })

  it("has the front-desk account entry (#1142), and the purge reads its own duration from it", () => {
    const entry = RETENTION.find((e) => e.data.startsWith("Compte d'accès accueil"))
    expect(entry?.public).toBe(true)
    expect(entry?.duration).toContain(`${RETENTION_DAYS.frontDeskAccount} jours`)
    expect(read("src/lib/front-desk-purge.ts")).toContain("RETENTION_DAYS.frontDeskAccount")
  })

  it("matches the backup rotation of the CronJobs", () => {
    expect(read("k8s/cronjob-backup.yaml")).toContain(`-mtime +${RETENTION_DAYS.localBackup}`)
    expect(read("k8s/cronjob-backup-offsite.yaml")).toContain(`--min-age ${RETENTION_DAYS.offsiteBackup}d`)
  })

  it("feeds the privacy page, with no stated duration outside the policy", () => {
    const page = read("src/app/legal/privacy/page.tsx")
    expect(page).toContain("RETENTION.filter((e) => e.public)")
    // Durations in the page come from RETENTION_DAYS, not literals.
    expect(page).not.toMatch(/\b(30|90|365) jours\b/)
  })

  it("names a mechanism for every entry, and says so when it's manual", () => {
    for (const e of RETENTION) {
      expect(e.mechanism.length, e.data).toBeGreaterThan(0)
      expect(e.duration.length, e.data).toBeGreaterThan(0)
    }
    expect(RETENTION.find((e) => e.data.startsWith("Journaux techniques"))?.mechanism).toMatch(/procédure manuelle/)
  })

  it("keeps a merged-away record for history only, never for old links (#600 regenerates them)", () => {
    const merged = RETENTION.find((e) => e.data.startsWith("Fiche absorbée par une fusion"))
    expect(merged).toBeDefined()
    for (const text of [merged!.data, merged!.purpose]) {
      expect(text).toMatch(/historique/i)
      expect(text).not.toMatch(/liens?/i)
    }
  })

  it("lists data in plain words, without ticket numbers or field names", () => {
    for (const e of RETENTION) {
      for (const text of [e.data, e.duration, e.mechanism]) {
        expect(text, e.data).not.toMatch(/#\d/)
        expect(text, e.data).not.toMatch(/mergedIntoId/)
      }
    }
  })
})
