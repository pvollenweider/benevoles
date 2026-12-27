// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { organizationBlocksSending } from "@/lib/notifications/org-send-guard"
import https from "node:https"
import { sendNotification, setVapidDetails } from "web-push"
import { env } from "./env"
import { prisma } from "./prisma"
import { reportError } from "./report-error"
import { siteDomain } from "@/lib/site"
import { boundPushSocket, isAllowedPushEndpoint, PUSH_RESPONSE_MAX_BYTES, safePushLookup } from "./push-endpoint"

/**
 * Socket inactivity timeout handed to web-push (#1041). Push services answer in well under a
 * second; this only ends a connection that has gone silent.
 */
export const PUSH_SEND_TIMEOUT_MS = 30_000
/**
 * Overall cap on one send: the socket timeout alone does not bound a slow, trickling answer. A
 * send still running then counts as failed (the history has no "unknown" outcome), although the
 * service may still deliver it.
 */
export const PUSH_SEND_DEADLINE_MS = 60_000
/**
 * Connections of every push go through this agent (#1041): its lookup refuses a name that
 * resolves to a non-public address, so a stored endpoint cannot reach an internal host, even by
 * changing its DNS answer after it was accepted. web-push takes it as the `agent` option.
 */
class BoundedPushAgent extends https.Agent {
  // Each connection is closed at the send deadline or past the answer size cap (push-endpoint.ts).
  createConnection(...args: Parameters<https.Agent["createConnection"]>) {
    const socket = super.createConnection(...args)
    if (socket) boundPushSocket(socket, { deadlineMs: PUSH_SEND_DEADLINE_MS, maxBytes: PUSH_RESPONSE_MAX_BYTES })
    return socket
  }
}
export const pushAgent = new BoundedPushAgent({ lookup: safePushLookup as unknown as https.AgentOptions["lookup"] })
/** Recipients of a targeted message sent to in parallel. */
const TARGETED_PUSH_CONCURRENCY = 5
/** Default time to live of a push: three days, as before (#468). An « open shifts » push ends with its shift (#1304). */
export const DEFAULT_PUSH_TTL_SECONDS = 3 * 24 * 3600

function withDeadline<T>(promise: Promise<T>, ms: number): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined
  const deadline = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error("Push send deadline exceeded")), ms)
  })
  return Promise.race([promise, deadline]).finally(() => clearTimeout(timer))
}

let configured = false

function ensureConfigured() {
  if (configured) return
  const publicKey = env.VAPID_PUBLIC_KEY
  const privateKey = env.VAPID_PRIVATE_KEY
  const email = env.VAPID_EMAIL ?? env.EMAIL_FROM ?? `mailto:admin@${siteDomain()}`

  if (!publicKey || !privateKey) return

  const mailtoEmail = email.includes("<")
    ? `mailto:${email.match(/<([^<>]+)>/)?.[1] ?? `admin@${siteDomain()}`}`
    : email.startsWith("mailto:")
    ? email
    : `mailto:${email}`

  setVapidDetails(mailtoEmail, publicKey, privateKey)
  configured = true
}

export type PushOutcome = { sent: number; failed: number; removed: number }

/**
 * Sends to every device of the volunteer; gone subscriptions (404/410) are removed. A stored
 * endpoint the policy refuses (#1041) is never contacted and counts as failed; the row is kept.
 */
export async function sendPushToVolunteer(
  volunteerId: string,
  payload: { title: string; body: string; url?: string; tag?: string; ttlSeconds?: number }
): Promise<PushOutcome> {
  ensureConfigured()
  if (!configured) return { sent: 0, failed: 0, removed: 0 }
  // Same rule as the emails (#814): nothing for a member of a deactivated or deleted organisation.
  const volunteer = await prisma.volunteer.findUnique({ where: { id: volunteerId }, select: { organizationId: true } })
  if (await organizationBlocksSending(volunteer?.organizationId)) return { sent: 0, failed: 0, removed: 0 }

  const stored = await prisma.pushSubscription.findMany({ where: { volunteerId } })
  const subs = stored.filter((sub) => isAllowedPushEndpoint(sub.endpoint))
  const dead: string[] = []
  let sent = 0
  let failed = stored.length - subs.length

  await Promise.allSettled(
    subs.map(async (sub) => {
      try {
        await withDeadline(
          sendNotification(
            { endpoint: sub.endpoint, keys: { auth: sub.auth, p256dh: sub.p256dh } },
            JSON.stringify(payload),
            { TTL: payload.ttlSeconds ?? DEFAULT_PUSH_TTL_SECONDS, timeout: PUSH_SEND_TIMEOUT_MS, agent: pushAgent }
          ),
          PUSH_SEND_DEADLINE_MS,
        )
        sent++
      } catch (err: unknown) {
        failed++
        const status = (err as { statusCode?: number }).statusCode
        if (status === 404 || status === 410) dead.push(sub.id)
      }
    })
  )

  if (dead.length > 0) {
    await prisma.pushSubscription.deleteMany({ where: { id: { in: dead } } }).catch(reportError("push.cleanup_dead_subscriptions"))
  }
  return { sent, failed, removed: dead.length }
}

/** Whether push is set up on this server (VAPID keys). */
export function pushConfigured(): boolean {
  ensureConfigured()
  return configured
}

/** Devices subscribed by these volunteers: the push count of a targeted message (#468). */
export async function pushDeviceCount(volunteerIds: string[]): Promise<number> {
  if (volunteerIds.length === 0 || !pushConfigured()) return 0
  return prisma.pushSubscription.count({ where: { volunteerId: { in: volunteerIds } } })
}

/**
 * The push of a targeted message (#468), after the response: one notification per device of each
 * recipient, outcomes added to the message's history row, separately from the emails.
 */
export async function sendTargetedPush(
  targetedMessageId: string,
  /** Per recipient: their link, their own title and body when the text has variables (#482), and the shift's TTL (#1304). */
  targets: { volunteerId: string; url: string; title?: string; body?: string; ttlSeconds?: number }[],
  payload: { title: string; body: string; tag: string; ttlSeconds?: number },
): Promise<PushOutcome> {
  const total: PushOutcome = { sent: 0, failed: 0, removed: 0 }
  // A few recipients at a time: each send is bounded, so a slow service cannot stall the rest.
  let next = 0
  const worker = async () => {
    while (next < targets.length) {
      const t = targets[next++]
      const o = await sendPushToVolunteer(t.volunteerId, {
        ...payload,
        ...(t.title ? { title: t.title } : {}),
        ...(t.body ? { body: t.body } : {}),
        ...(t.ttlSeconds !== undefined ? { ttlSeconds: t.ttlSeconds } : {}),
        url: t.url,
      }).catch((e) => { reportError("push.targeted")(e); return { sent: 0, failed: 0, removed: 0 } })
      total.sent += o.sent
      total.failed += o.failed
      total.removed += o.removed
    }
  }
  await Promise.all(Array.from({ length: Math.min(TARGETED_PUSH_CONCURRENCY, targets.length) }, worker))
  await prisma.targetedMessage.update({
    where: { id: targetedMessageId },
    data: { pushSent: { increment: total.sent }, pushFailed: { increment: total.failed } },
  }).catch(reportError("push.targeted_counts"))
  return total
}
