// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { after, NextResponse } from "next/server"
import { recordJobRun } from "@/lib/job-runs"
import { env } from "@/lib/env"
import { isCronAuthorized } from "@/lib/cron-auth"
import { deliverOutboxWithin } from "@/lib/notifications/outbox"
import { dispatchScheduledMessages } from "@/lib/scheduled-message-dispatch"
import { runAutoApproval } from "@/lib/auto-approval-server"
import { reportError } from "@/lib/report-error"

export const dynamic = "force-dynamic"

// Same auth as the other cron routes: `Authorization: Bearer <CRON_SECRET>`, localhost in dev.
function isAuthorized(req: Request): boolean {
  return isCronAuthorized(req, env.CRON_SECRET)
}

/**
 * Every 5 minutes (k8s/cronjob-outbox.yaml): sends the emails that became due, chiefly the grouped
 * « added by an organizer » email (#916), which waits a few minutes after the last add. The hourly
 * reminders run still retries failed sends too. First, the scheduled messages that became due
 * (#1019) are turned into queued emails, delivered in the same run; their push notifications go
 * after the response, so a slow push service never holds up the emails (#1041).
 *
 * At the start of the recorded run, the automatic validation of new spaces (#1371) queues the
 * « espace activé » emails,
 * delivered by the same run. It never stops the delivery: a failure is reported and the run goes on.
 */
/** A run every five minutes: the delivery stops after four, the next run takes over. */
const OUTBOX_RUN_BUDGET_MS = 4 * 60 * 1000

export async function POST(req: Request) {
  if (!isAuthorized(req)) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  const scheduled = await dispatchScheduledMessages(new Date(), { deferPush: (job) => after(job) }).catch((e) => {
    reportError("scheduled_message.cron")(e)
    return null
  })
  const outbox = await recordJobRun("outbox", async () => {
    const autoApproval = await runAutoApproval({ now: new Date() }).catch((e) => {
      reportError("auto_approval.cron")(e)
      return null
    })
    // Until the queue is empty or four minutes are spent (#1846): the next run starts in five.
    const delivered = await deliverOutboxWithin(OUTBOX_RUN_BUDGET_MS)
    // The job summary carries the step's counts only (numbers, no space), never its identifiers.
    return { ...delivered, autoApproval }
  })
  return NextResponse.json({ scheduled, outbox })
}
