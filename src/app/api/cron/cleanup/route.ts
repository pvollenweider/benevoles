// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { PENDING_ORG_WHERE, pendingSummary } from "@/lib/org-review"
import { deleteAbandonedSignupSpaces, deleteExpiredDeactivatedOrgs } from "@/lib/org-cleanup"
import { notifyOperator } from "@/lib/operator-alerts"
import { backupAlerts } from "@/lib/backup-alerts"
import { countsToFreeze } from "@/lib/message-history"
import { batchCountsToFreeze } from "@/lib/send-batches"
import { daysAgo, RETENTION_DAYS } from "@/lib/retention"
import { NextResponse } from "next/server"
import { loadJobRuns, recordJobRun } from "@/lib/job-runs"
import { env } from "@/lib/env"
import { isCronAuthorized } from "@/lib/cron-auth"
import { prisma } from "@/lib/prisma"
import { encryptLegacyTokens } from "@/lib/token-encryption-job"
import { reportError } from "@/lib/report-error"
import { loadOrganizationsWithNewAddressesToVerify, loadSummaryRecipients } from "@/lib/delivery-summary-data"
import { SUMMARY_WINDOW_HOURS, summaryDayKey } from "@/lib/delivery-summary"
import { parseNotificationSettings } from "@/lib/notification-settings"
import { adminMembersToVerifyUrl } from "@/lib/notifications/templates/shared"
import { deliverAfterResponse, enqueueNotifications, openPayload } from "@/lib/notifications/outbox"
import { addDeliveryCount, organizationIdToCount, UNKNOWN_KIND, type DeliveryCountBucket } from "@/lib/delivery-counters"
import type { Prisma } from "@/generated/prisma/client"
import { siteName } from "@/lib/site"
import { pastEventRetentionMode, pastEventStep, pastEventSummary, pastEventTotals, type PastEventBatchCounts } from "@/lib/past-event-retention"
import { observePastEvents } from "@/lib/past-event-retention-data"
import { loadPastEventOrganizations, runPastEventBatch, sendPastEventNotice } from "@/lib/past-event-anonymisation"
import { inactivityMode } from "@/lib/org-inactivity"
import { loadInactivityReport } from "@/lib/org-inactivity-data"
import { runInactivityProcedure, type ProcedureCounts } from "@/lib/org-inactivity-procedure"
import { purgeDueFrontDeskAccounts } from "@/lib/front-desk-purge"
import { FRONT_DESK_ROLE } from "@/lib/permissions"
import { pruneMcpAuthorisations } from "@/lib/mcp-oauth-store"
import { trimEndChars } from "@/lib/trim-chars"
import { createStepRunner } from "@/lib/cleanup-steps"
import { frenchOperatorStats } from "@/lib/operator-stats-answer"

export const dynamic = "force-dynamic"

/**
 * Rows read, counted and deleted per batch (#1269): the outbox can hold tens of thousands of rows,
 * and a single findMany would load them all (payloads included) at once.
 */
const OUTBOX_PURGE_BATCH = 500

/**
 * Timeout of one batch's transaction (#1269). Prisma's default is 5 s, too short once a batch
 * decrypts 500 payloads and updates the message and batch counters: a targeted message can hold
 * thousands of rows, and a skipped night leaves a bigger backlog. A batch that still times out is
 * rolled back as a whole; the batches before it stay folded, the rest waits for the next run.
 */
const OUTBOX_PURGE_TX_TIMEOUT_MS = 30_000

function isAuthorized(req: Request): boolean {
  return isCronAuthorized(req, env.CRON_SECRET)
}

const NONE = { count: 0 }
const NO_ORGS = { deletedOrgs: NONE, deletedOrgAdmins: NONE }
// Deleting an organisation cascades to its events, shifts and registrations: a large one can take
// longer than the default 5 seconds of an interactive transaction (#1832).
const ORG_DELETION_TX = { timeout: 120_000, maxWait: 10_000 }

export async function GET(req: Request) { return run(req) }
export async function POST(req: Request) { return run(req) }

async function run(req: Request) {
  if (!isAuthorized(req)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  }

  const summary = await recordJobRun("cleanup", async () => {
  // Each step runs on its own (#1832): one that fails is reported and listed, the others still run.
  const { step, failedSteps } = createStepRunner(reportError)

  const now = new Date()
  // 30-day retention cutoff. We use updatedAt as a proxy for deactivation
  // time since neither Organization nor AdminUser tracks deactivatedAt.
  // Durations from the retention policy (#486), the single source the docs are checked against.
  const orgCutoff = daysAgo(now, RETENTION_DAYS.deactivatedOrganization)
  const adminCutoff = daysAgo(now, RETENTION_DAYS.deactivatedAdmin)
  const failedCutoff = daysAgo(now, RETENTION_DAYS.failedNotification)
  const deliveryOutcomeCutoff = daysAgo(now, RETENTION_DAYS.deliveryOutcome)
  const mergedTombstoneCutoff = daysAgo(now, RETENTION_DAYS.mergedMemberTombstone)
  const operatorAlertCutoff = daysAgo(now, RETENTION_DAYS.operatorAlert)

  // --- 1. Inactive organizations ---
  // Cascades to: Event → Shift → Registration, Member, MemberInvite.
  // AdminUser.organizationId is only SET NULL: the organization's admins are deleted with it here,
  // as the super admin's deletion does. Otherwise an active admin outlived the organization (step 3
  // only removes inactive ones), with its email and password hash kept indefinitely.
  const { deletedOrgs, deletedOrgAdmins } = await step("organizations", () => prisma.$transaction((tx) => deleteExpiredDeactivatedOrgs(tx, orgCutoff), ORG_DELETION_TX), NO_ORGS)

  // --- 1b. Sign-up spaces never activated (#810): the owner never chose a password. Deleted with
  // their inactive account (step 3 would remove the account alone and leave the space pending).
  const { deletedOrgs: deletedAbandonedSpaces } = await step("abandoned_signup_spaces", () => prisma.$transaction((tx) => deleteAbandonedSignupSpaces(tx, adminCutoff), ORG_DELETION_TX), NO_ORGS)

  // --- 2. Orphan volunteers ---
  // Registrations were cascade-deleted with their organization's events above.
  // Only delete volunteers with no org link and no remaining registrations —
  // org-scoped volunteers (organizationId set) are roster members and must be kept.
  const deletedVolunteers = await step("orphan_volunteers", () => prisma.volunteer.deleteMany({
    where: { organizationId: null, registrations: { none: {} } },
  }), NONE)

  // --- 2b. Merged member tombstones (#600): the absorbed record of a merge, past its retention
  // window. Deleting it cascade-deletes whatever DeliveryOutcome rows the merge deliberately left
  // behind (the ones that didn't match the kept member's address hash).
  const deletedMergedTombstones = await step("merged_tombstones", () => prisma.volunteer.deleteMany({
    where: { mergedIntoId: { not: null }, mergedAt: { lt: mergedTombstoneCutoff } },
  }), NONE)

  // --- 3. Admin invitations never accepted (isActive stays false until then), and org accounts
  // left without an organization by a cleanup that predates step 1 deleting them.
  // A front-desk account is left to step 3b even when it never activated: its own rule is 90 days
  // after the end of its last access, not 30 days after its last modification.
  const deletedAdmins = await step("admin_accounts", () => prisma.adminUser.deleteMany({
    where: {
      OR: [
        { isActive: false, updatedAt: { lt: adminCutoff }, role: { not: FRONT_DESK_ROLE } },
        { organizationId: null, role: { not: "super_admin" } },
      ],
    },
  }), NONE)

  // --- 3b. Front-desk accounts whose accesses are all over (#1142): deleted 90 days after the
  // latest end among them, their grants cascading away. One account's failure is reported and
  // counted by the purge itself, which goes on with the others; a failure of the whole step (the
  // candidate query) is reported here and never stops the following steps. The next night retries.
  let deletedFrontDeskAccounts = 0
  let failedFrontDeskAccounts = 0
  try {
    const result = await purgeDueFrontDeskAccounts(now)
    deletedFrontDeskAccounts = result.deleted
    failedFrontDeskAccounts = result.failed
  } catch (e) {
    reportError("cleanup.front_desk_accounts")(e)
  }

  // --- 4. Expired password-reset tokens (housekeeping, not GDPR-critical) ---
  // Note: setup tokens (invite links) are deliberately NOT cleared here. Their
  // route already returns a dedicated "lien expiré" message by checking
  // setupTokenExpiresAt itself; clearing the token first would make an expired
  // invite indistinguishable from an already-used one (generic 404 instead of
  // the specific expiry message). The row (and its token) is still removed
  // after 30 days of inactivity by step 3 above.
  const clearedResetTokens = await step("password_reset_tokens", () => prisma.adminUser.updateMany({
    where: {
      passwordResetExpiresAt: { lt: now },
      passwordResetTokenHash: { not: null },
    },
    data: { passwordResetTokenHash: null, passwordResetExpiresAt: null },
  }), NONE)

  // --- 5. Notification outbox (#293) ---
  // Rows hold recipient + template data (PII): delete them once sent, and failed ones after
  // 30 days (kept that long only to investigate why they failed).
  // A targeted message keeps the count of its rows deleted here (#467), in the same transaction,
  // so its delivery summary stays right after the purge.
  // Operator alerts are the persistent deduplication marker of notifyOperator: keep them seven days,
  // even once sent, so a same-day rerun finds the key and sends neither the push nor the email again.
  const outboxToDelete = {
    OR: [
      {
        AND: [
          { status: "sent" },
          { OR: [{ dedupeKey: null }, { dedupeKey: { not: { startsWith: "operator_alert:" } } }] },
        ],
      },
      // Failed or cancelled operator alerts keep the ordinary 30-day window.
      { status: { in: ["failed", "cancelled"] }, createdAt: { lt: failedCutoff } },
    ],
  }
  // Operator alerts are kept seven days for deduplication, then purged like the other sent rows;
  // they feed the same counts (#1269).
  const operatorAlertsToDelete = {
    dedupeKey: { startsWith: "operator_alert:" },
    status: "sent",
    createdAt: { lt: operatorAlertCutoff },
  }
  // Before deleting, the rows are folded into per-kind counters (#1269): an aggregate survives the
  // purge, without recipient, address or content. A batch of emails (#1101) and a targeted message
  // (#467) keep their own outcome too, from the same rows. One transaction per batch: a batch that
  // times out rolls back alone, the previous ones stay counted and deleted.
  const mainPurge: PurgeTotals = { deleted: 0, rows: 0, buckets: 0, unreadable: 0 }
  const alertsPurge: PurgeTotals = { deleted: 0, rows: 0, buckets: 0, unreadable: 0 }
  // Read and delete by batches, each batch counted before it goes: a row that turned « sent »
  // between the read and the delete is counted here, never deleted uncounted. Deleting by id
  // (the very ids read) keeps that true.
  await step("outbox", () => purgeOutbox(outboxToDelete, mainPurge), undefined)
  await step("outbox_operator_alerts", () => purgeOutbox(operatorAlertsToDelete, alertsPurge), undefined)
  const deletedOutbox = {
    count: mainPurge.deleted,
    operatorAlerts: alertsPurge.deleted,
    deliveryCountRows: mainPurge.rows + alertsPurge.rows,
    deliveryCountBuckets: mainPurge.buckets + alertsPurge.buckets,
    unreadable: mainPurge.unreadable + alertsPurge.unreadable,
  }
  // An unreadable payload (a rotated key, a row written elsewhere) is counted as `unknown`, never
  // dropped, and reported: once for the run, not once per row.
  if (deletedOutbox.unreadable > 0) {
    reportError("cleanup.delivery_counters.payload")(
      new Error(`${deletedOutbox.unreadable} notification payload(s) unreadable, counted as ${UNKNOWN_KIND}.`),
    )
  }

  // Targeted messages are kept 12 months (#467): their content may hold personal information.
  const deletedMessages = await step("targeted_messages", () => prisma.targetedMessage.deleteMany({
    where: { createdAt: { lt: daysAgo(now, RETENTION_DAYS.targetedMessage) } },
  }), NONE)
  // Scheduled messages (#1019) that went, were cancelled or skipped: kept as long, then deleted.
  const deletedScheduled = await step("scheduled_messages", () => prisma.scheduledMessage.deleteMany({
    where: { status: { in: ["sent", "cancelled", "skipped"] }, scheduledFor: { lt: daysAgo(now, RETENTION_DAYS.targetedMessage) } },
  }), NONE)

  // Batches of emails (#1101): no recipient and no content, kept 3 years, with their log entry.
  const deletedBatches = await step("send_batches", async () => {
    const expiredBatches = await prisma.sendBatch.findMany({ where: { createdAt: { lt: daysAgo(now, RETENTION_DAYS.sendBatch) } }, select: { id: true } })
    return prisma.$transaction(async (tx) => {
      const ids = expiredBatches.map((b) => b.id)
      if (ids.length === 0) return { count: 0 }
      await tx.orgLog.deleteMany({ where: { entityType: "SendBatch", entityId: { in: ids } } })
      return tx.sendBatch.deleteMany({ where: { id: { in: ids } } })
    })
  }, NONE)

  // Aggregated delivery counts (#1269), kept 13 months so a season can be compared with the
  // previous one; deleted with their organisation (cascade).
  const deletedDeliveryCounters = await step("delivery_counters", () => prisma.notificationDeliveryCount.deleteMany({
    where: { day: { lt: daysAgo(now, RETENTION_DAYS.deliveryCounter) } },
  }), NONE)

  // --- 6. Expired rate limit windows (#322) ---
  const deletedRateLimits = await step("rate_limits", () => prisma.rateLimit.deleteMany({ where: { resetAt: { lt: now } } }), NONE)

  // --- 6a. Revoked session ids past the sessions' absolute lifetime (src/lib/session-lifetime.ts):
  // such a session is refused anyway, the row no longer serves. ---
  const deletedRevokedSessions = await step("revoked_sessions", () => prisma.revokedSession.deleteMany({ where: { expiresAt: { lt: now } } }), NONE)

  // --- 6b. Delivery outcomes older than their retention window (#598) ---
  const deletedDeliveryOutcomes = await step("delivery_outcomes", () => prisma.deliveryOutcome.deleteMany({
    where: { createdAt: { lt: deliveryOutcomeCutoff } },
  }), NONE)

  // --- 6b bis. Sending limits reached (#1100), past their retention window ---
  const deletedLimitHits = await step("email_limit_hits", () => prisma.emailLimitHit.deleteMany({ where: { lastAt: { lt: daysAgo(now, RETENTION_DAYS.emailLimitHit) } } }), NONE)

  // --- 6c. Anonymous video feedback (#646): answers older than their retention window ---
  // `answeredOn` is a day; a row is kept until the whole retention window has passed.
  const deletedVideoFeedback = await step("video_feedback", () => prisma.videoFeedback.deleteMany({
    where: { answeredOn: { lt: daysAgo(now, RETENTION_DAYS.videoFeedback) } },
  }), NONE)

  // --- 6c bis. Notes between teams (#1928), past their retention window ---
  const deletedTeamNotes = await step("team_notes", () => prisma.teamNote.deleteMany({
    where: { createdAt: { lt: daysAgo(now, RETENTION_DAYS.teamNote) } },
  }), NONE)
  const deletedPosteNotes = await step("poste_notes", () => prisma.posteNote.deleteMany({
    where: { createdAt: { lt: daysAgo(now, RETENTION_DAYS.teamNote) } },
  }), NONE)

  // --- 6c bis 2. Ticked tasks (#1928), then the retired tasks nothing refers to any more ---
  const deletedTaskTicks = await step("poste_task_ticks", async () => {
    const before = daysAgo(now, RETENTION_DAYS.posteTaskTick)
    const ticks = await prisma.posteTaskTick.deleteMany({ where: { shift: { date: { lt: before } } } })
    await prisma.posteTask.deleteMany({ where: { retiredAt: { lt: before }, ticks: { none: {} } } })
    return ticks
  }, NONE)

  // --- 6c ter. Links of the replacement calls (#1927): useless once their shift's day is over ---
  const deletedReplacementLinks = await step("replacement_call_links", () => prisma.replacementCallLink.deleteMany({
    where: { shift: { date: { lt: daysAgo(now, RETENTION_DAYS.replacementCallLink) } } },
  }), NONE)

  // --- 6d. Self-service sign-up requests (#810): confirmed or not, gone after their window ---
  const deletedSignupRequests = await step("signup_requests", () => prisma.signupRequest.deleteMany({
    where: { createdAt: { lt: daysAgo(now, RETENTION_DAYS.signupRequest) } },
  }), NONE)

  // --- 6d ter. The operator's log (#810), past its retention window.
  const deletedOperatorLogs = await step("operator_logs", () => prisma.operatorLog.deleteMany({ where: { createdAt: { lt: daysAgo(now, RETENTION_DAYS.operatorLog) } } }), NONE)

  // --- 6d quater. AI assistants (#1742): expired codes and tokens, access log lines past their
  // window, and message drafts not sent within RETENTION_DAYS.mcpMessageDraft,
  // event changes not applied within RETENTION_DAYS.mcpChangeProposal.
  const mcpPruned = await step("mcp_authorisations", () => pruneMcpAuthorisations(now), { codes: 0, tokens: 0, logs: 0, drafts: 0, proposals: 0 })

  // --- 6d bis. Expired entries of the sign-up block list (#810, part 5): IP entries always expire.
  const deletedSignupBlocks = await step("signup_blocks", () => prisma.signupBlock.deleteMany({ where: { expiresAt: { lt: now } } }), NONE)

  // --- 6e. Daily summary of the spaces awaiting validation (#810): one operator alert a day, not one
  // per request; the alert's key carries the date, so a second run the same day sends nothing.
  const pending = await step("pending_summary", () => prisma.organization.findMany({ where: PENDING_ORG_WHERE, select: { createdAt: true } }), [])
  const summary = pendingSummary(pending.map((o) => o.createdAt), now)
  if (summary) {
    const base = trimEndChars((process.env.NEXT_PUBLIC_APP_URL ?? ""), "/")
    await notifyOperator({ key: `pending-summary:${now.toISOString().slice(0, 10)}`, title: `${siteName()} : espaces en attente`, message: summary, priority: 3, url: base ? `${base}/super-admin/organizations` : undefined })
      .catch(reportError("cleanup.pending_summary"))
  }

  // --- 6f. Backup alerts (F-04): this cleanup runs after both backup CronJobs (01:00 and 01:30
  // UTC). A job that never ran stays silent: a Docker Compose instance has no backup CronJob.
  let backupAlertsCount = 0
  try {
    const base = trimEndChars((process.env.NEXT_PUBLIC_APP_URL ?? ""), "/")
    const alerts = backupAlerts(await loadJobRuns(), now, `${base}/super-admin/health`)
    backupAlertsCount = alerts.length
    for (const alert of alerts) await notifyOperator(alert)
  } catch (e) {
    reportError("cleanup.backup_alerts")(e)
  }

  // --- 7. Encrypt volunteer-facing tokens still stored in clear (#290) ---
  // No-op until TOKEN_ENCRYPTION_KEY is set; then drains the legacy columns.
  const tokenEncryption = await encryptLegacyTokens().catch((e) => {
    reportError("tokens.encrypt_legacy")(e)
    return null
  })

  // --- 8. Daily summary of addresses to verify (#599) ---
  // Only organizations with at least one member whose CURRENT address is still "to verify"
  // because of an important kind (confirmation, waitlist offer, reminder) that failed
  // permanently since the previous run; idempotent through the outbox's own dedupeKey (one
  // summary per organization per admin per day), never through a separate "already sent" table.
  const summarySince = new Date(now.getTime() - SUMMARY_WINDOW_HOURS * 60 * 60 * 1000)
  const addressSummaries = await step("address_summaries", () => loadOrganizationsWithNewAddressesToVerify(summarySince, now), [])
  let addressSummariesSent = 0
  // One organisation's failure never stops the others' summaries.
  for (const summary of addressSummaries) await step("address_summaries", async () => {
    const org = await prisma.organization.findUnique({ where: { id: summary.organizationId }, select: { notificationSettings: true } })
    if (!parseNotificationSettings(org?.notificationSettings).addressesToVerifyAdminEmail) return
    const recipients = await loadSummaryRecipients(summary.organizationId)
    if (recipients.length === 0) return
    const dayKey = summaryDayKey(now)
    const ids = await enqueueNotifications(
      recipients.map((r) => ({
        kind: "addresses_to_verify_summary",
        recipient: { email: r.email, name: r.name },
        organizationId: summary.organizationId,
        dedupeKey: `addresses_to_verify_summary:${summary.organizationId}:${dayKey}:${r.email}`,
        data: {
          count: summary.members.length,
          members: summary.members.map((m) => ({ name: m.name })),
          membersUrl: adminMembersToVerifyUrl(),
        },
      })),
    )
    addressSummariesSent += ids.length
    deliverAfterResponse(ids)
  }, undefined)

  // --- 8 bis. Periodic check of inactive organisations (#811). `report`: who it would write to;
  // `on`: the three emails, then the deactivation of a space nobody answered for (no erasure).
  let inactivity: Record<string, number> | null = null
  let inactivityDone: ProcedureCounts | null = null
  const inactivityRun = inactivityMode()
  if (inactivityRun !== "off") {
    try {
      const rows = await loadInactivityReport(now)
      inactivity = { soon: rows.filter((r) => r.assessment.state === "active").length }
      for (const r of rows) if (r.assessment.state === "due") inactivity[r.assessment.step] = (inactivity[r.assessment.step] ?? 0) + 1
    } catch (e) {
      reportError("cleanup.inactivity_report")(e)
    }
    if (inactivityRun === "on") {
      try {
        inactivityDone = await runInactivityProcedure(now)
      } catch (e) {
        reportError("cleanup.inactivity_procedure")(e)
      }
    }
  }

  // --- 9. Past events (#813): what the 3-year rule would anonymise; with PAST_EVENT_RETENTION=enforce,
  // one notice per organisation 30 days ahead, then a batch each month.
  let pastEvents: ReturnType<typeof pastEventTotals> | null = null
  const pastEventsDone = { notices: 0, batches: 0, events: 0, registrations: 0 }
  try {
    const observed = await observePastEvents(now)
    pastEvents = pastEventTotals(observed)
    if (pastEventRetentionMode() === "enforce") {
      for (const org of await loadPastEventOrganizations(now)) {
        const step = pastEventStep({ concernedEvents: org.concernedEvents, noticeAt: org.pastEventNoticeAt, batchAt: org.pastEventBatchAt }, now)
        try {
          if (step.kind === "notice") {
            await sendPastEventNotice(org.id, observed.find((o) => o.organizationId === org.id) ?? null, step.firstBatchOn, now)
            pastEventsDone.notices++
          } else if (step.kind === "batch") {
            // `null`: another cleanup running at the same time has this organisation's batch.
            const c: PastEventBatchCounts | null = await runPastEventBatch(org.id, now)
            if (c) {
              pastEventsDone.batches++
              pastEventsDone.events += c.events
              pastEventsDone.registrations += c.registrations
            }
          }
        } catch (e) {
          // One organisation's failure never stops the others; the next night tries again.
          reportError("cleanup.past_events_enforce")(e)
        }
      }
    }
  } catch (e) {
    reportError("cleanup.past_events_observation")(e)
  }

  // Stored in JobRun.summary and shown to the super admin: counts only. Nothing here names a
  // member, an address or an email's content (`observed` holds totals, pastEventSummary a sentence
  // built from them).
  return {
    runAt: now.toISOString(),
    failedSteps,
    observed: { inactivity, pastEvents, pastEventsSummary: pastEvents ? pastEventSummary(frenchOperatorStats, pastEvents, pastEventRetentionMode()) : null },
    pastEventRetention: { mode: pastEventRetentionMode(), ...pastEventsDone },
    inactivityCheck: { mode: inactivityRun, ...(inactivityDone ?? {}) },
    tokenEncryption,
    deleted: {
      notificationOutbox: deletedOutbox.count + deletedOutbox.operatorAlerts,
      deliveryCounters: deletedDeliveryCounters.count,
      targetedMessages: deletedMessages.count,
    scheduledMessages: deletedScheduled.count,
      rateLimits: deletedRateLimits.count,
      revokedSessions: deletedRevokedSessions.count,
      deliveryOutcomes: deletedDeliveryOutcomes.count,
      limitHits: deletedLimitHits.count,
      sendBatches: deletedBatches.count,
      videoFeedback: deletedVideoFeedback.count,
    teamNotes: deletedTeamNotes.count,
    posteNotes: deletedPosteNotes.count,
    posteTaskTicks: deletedTaskTicks.count,
      replacementCallLinks: deletedReplacementLinks.count,
      signupRequests: deletedSignupRequests.count,
      signupBlocks: deletedSignupBlocks.count,
      operatorLogs: deletedOperatorLogs.count,
      mcpCodes: mcpPruned.codes,
      mcpTokens: mcpPruned.tokens,
      mcpAccessLogs: mcpPruned.logs,
      mcpMessageDrafts: mcpPruned.drafts,
      mcpChangeProposals: mcpPruned.proposals,
      organizations: deletedOrgs.count,
      abandonedSignupSpaces: deletedAbandonedSpaces.count,
      volunteers: deletedVolunteers.count,
      mergedMemberTombstones: deletedMergedTombstones.count,
      adminUsers: deletedOrgAdmins.count + deletedAdmins.count,
      frontDeskAccounts: deletedFrontDeskAccounts,
      frontDeskAccountsFailed: failedFrontDeskAccounts,
    },
    tokensCleaned: {
      passwordReset: clearedResetTokens.count,
    },
    addressSummariesSent,
    backupAlerts: backupAlertsCount,
    deliveryCounts: {
      // Rows folded, counter writes (one per bucket per batch: a bucket shared by two batches is
      // written twice, each with an increment), and unreadable payloads counted as `unknown`.
      rows: deletedOutbox.deliveryCountRows,
      buckets: deletedOutbox.deliveryCountBuckets,
      unreadable: deletedOutbox.unreadable,
    },
  }
  })
  return NextResponse.json(summary)
}

type PurgeTotals = { deleted: number; rows: number; buckets: number; unreadable: number }

/**
 * Counts and deletes one batch of the outbox rows matching `where` (#1269), in its own transaction
 * and under the cleanup lock. The lock makes a concurrent cleanup wait, then find the rows gone;
 * the same transaction upserts this batch's counters and deletes the very ids it counted, so a
 * failure between two batches keeps every finished batch folded and leaves the rest for the next
 * run, without a double count.
 */
async function freezeOutboxBatch(where: Prisma.NotificationOutboxWhereInput): Promise<PurgeTotals> {
  return prisma.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext('cleanup.outbox-freeze'))`
    const batch = await tx.notificationOutbox.findMany({
      where,
      orderBy: { id: "asc" },
      take: OUTBOX_PURGE_BATCH,
      select: {
        id: true, payload: true, status: true, lastError: true, createdAt: true, organizationId: true,
        targetedMessageId: true, sendBatchId: true, lastHeldAt: true, firstHeldAt: true, sentAt: true,
      },
    })
    if (batch.length === 0) return { deleted: 0, rows: 0, buckets: 0, unreadable: 0 }
    for (const [id, c] of countsToFreeze(batch)) {
      await tx.targetedMessage.update({ where: { id }, data: { sentCount: { increment: c.sent }, failedCount: { increment: c.failed } } })
    }
    for (const [id, c] of batchCountsToFreeze(batch)) {
      const { maxHeldWaitSec, ...counts } = c
      await tx.sendBatch.update({
        where: { id },
        data: {
          sentCount: { increment: counts.sentCount },
          heldSentCount: { increment: counts.heldSentCount },
          failedCount: { increment: counts.failedCount },
          cancelledCount: { increment: counts.cancelledCount },
        },
      })
      if (maxHeldWaitSec > 0) await tx.sendBatch.updateMany({ where: { id, maxHeldWaitSec: { lt: maxHeldWaitSec } }, data: { maxHeldWaitSec } })
    }
    const buckets = new Map<string, DeliveryCountBucket>()
    let unreadable = 0
    // An email can outlive its organisation; its counter cannot reference a deleted one. The lock
    // keeps the organisations found here in place until the counters are written.
    const organizationIds = [...new Set(batch.map((r) => r.organizationId).filter((id): id is string => id !== null))]
    const living = new Set(
      organizationIds.length === 0
        ? []
        : (await tx.$queryRaw<{ id: string }[]>`SELECT "id" FROM "Organization" WHERE "id" = ANY(${organizationIds}::text[]) FOR KEY SHARE`).map((o) => o.id),
    )
    for (const row of batch) {
      let kind = UNKNOWN_KIND
      try { kind = openPayload(row.payload).kind || UNKNOWN_KIND } catch { unreadable++ }
      addDeliveryCount(buckets, {
        status: row.status,
        lastError: row.lastError,
        createdAt: row.createdAt,
        organizationId: organizationIdToCount(row.organizationId, living),
        kind,
      })
    }
    for (const b of buckets.values()) {
      await tx.notificationDeliveryCount.upsert({
        where: {
          organizationKey_day_kind_outcome_reason: {
            organizationKey: b.organizationKey,
            day: b.day,
            kind: b.kind,
            outcome: b.outcome,
            reason: b.reason,
          },
        },
        create: {
          organizationId: b.organizationId,
          organizationKey: b.organizationKey,
          day: b.day,
          kind: b.kind,
          outcome: b.outcome,
          reason: b.reason,
          count: b.count,
        },
        update: { count: { increment: b.count } },
      })
    }
    const deleted = await tx.notificationOutbox.deleteMany({ where: { id: { in: batch.map((r) => r.id) } } })
    return { deleted: deleted.count, rows: batch.length, buckets: buckets.size, unreadable }
  }, { timeout: OUTBOX_PURGE_TX_TIMEOUT_MS })
}

/** Runs batches until one comes back short, adding each batch's totals. `buckets` counts the writes. */
async function purgeOutbox(where: Prisma.NotificationOutboxWhereInput, totals: PurgeTotals): Promise<void> {
  for (;;) {
    const batch = await freezeOutboxBatch(where)
    totals.deleted += batch.deleted
    totals.rows += batch.rows
    totals.buckets += batch.buckets
    totals.unreadable += batch.unreadable
    if (batch.rows < OUTBOX_PURGE_BATCH) break
  }
}
