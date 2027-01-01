// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { currentLocale } from "@/i18n/current"
import { dateText } from "@/lib/dates"
import { getTranslations } from "next-intl/server"
import type { Metadata } from "next"
import Link from "next/link"
import { notFound, redirect } from "next/navigation"
import { getOrgContext } from "@/lib/auth-guard"
import { fmtRange } from "@/lib/gantt-utils"
import { audienceFromQuery, MESSAGE_SUBJECT_MAX } from "@/lib/targeted-message"
import { noteMessage } from "@/lib/team-notes"
import { readPosteNote } from "@/lib/team-notes-server"
import TargetedMessageForm from "@/components/admin/TargetedMessageForm"
import MessageHistory from "@/components/admin/messages/MessageHistory"
import ScheduledMessages from "@/components/admin/messages/ScheduledMessages"
import AssistantDrafts from "@/components/admin/messages/AssistantDrafts"
import { assistantDraftItems, draftAudience } from "@/lib/assistant-drafts-view"
import SendBatchList from "@/components/admin/messages/SendBatchList"
import { loadSendBatches } from "@/lib/send-batches-data"
import { loadMessageHistory, loadScheduledMessages } from "@/lib/message-history-data"
import { orgTimeZone } from "@/lib/time-zone"
import HelpLink from "@/components/admin/HelpLink"
import AutomaticRemindersBox from "@/components/admin/AutomaticRemindersBox"
import EventReminderRulesForm from "@/components/admin/EventReminderRulesForm"
import SendReminderButton from "@/components/admin/SendReminderButton"
import { remindersSummary } from "@/lib/automatic-reminders"
import { parseNotificationSettings } from "@/lib/notification-settings"
import { hasUpcomingShift } from "@/lib/event-wizard"
import { loadSectorFilter } from "@/lib/sector-filter-data"
import { loadEventReminderRulesState } from "@/lib/reminder-rules-data"
import ViewTexts from "@/i18n/ViewTexts"
import { sectorFilterOptions } from "@/lib/sector-filter"

export const dynamic = "force-dynamic"
export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("writeMessage"))("page.title") }
}

const day = (d: Date) => dateText(d, currentLocale(), { timeZone: "UTC", weekday: "short", day: "numeric", month: "short" })

/**
 * « Messages »: the message drafts an assistant prepared (#1742, lot 4), opened in the form with
 * `?brouillon=<id>`; « Écrire aux bénévoles » (#396), one message to the event, a role, a shift or
 * the waitlist, now or on a chosen date and time (#1019); the automatic reminders (#705) and the
 * manual reminder; the scheduled messages (#1019), every batch of emails (#1101) and the messages
 * sent (#467).
 */
export default async function MessagePage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ shift?: string; role?: string; audience?: string; secteur?: string; brouillon?: string; mot?: string }> }) {
  const t = await getTranslations("writeMessage")
  const ctx = await getOrgContext()
  if (!ctx) redirect("/admin/login")
  const { id } = await params
  const q = await searchParams

  const event = await ctx.db.event.findFirst({
    where: { id },
    select: {
      id: true, title: true, publicStatus: true, remindersEnabled: true, reminderMessage: true, reminderSentAt: true,
      organization: { select: { timeZone: true, notificationSettings: true } },
      shifts: {
        where: { status: { not: "cancelled" } },
        orderBy: [{ date: "asc" }, { startTime: "asc" }],
        select: { id: true, roleName: true, label: true, date: true, startTime: true, endTime: true },
      },
    },
  })
  if (!event) notFound()
  const now = new Date()
  const timeZone = orgTimeZone(event.organization)
  const reminderRulesState = await loadEventReminderRulesState(ctx.db, ctx.organizationId, event.id, now)
  if (!reminderRulesState) notFound()
  const history = await loadMessageHistory(ctx.db, ctx.organizationId, event.id)
  const tMessage = await getTranslations("targetedMessage")
  const scheduled = await loadScheduledMessages(tMessage, ctx.db, event.id, timeZone, new Date())
  // Every batch of emails of the event (#1101), with its delivery.
  const batches = await loadSendBatches(ctx.organizationId, { eventId: event.id })
  // One reminder email per person: the unique volunteers with a confirmed shift.
  const confirmed = await ctx.db.registration.findMany({
    where: { eventId: event.id, status: "active", shift: { status: { not: "cancelled" } } },
    select: { volunteerId: true },
    distinct: ["volunteerId"],
  })
  // What the reminders cron will actually send for this event (#705), as on the review page (#565).
  const reminders = remindersSummary(await getTranslations("reminders"), {
    eventId: event.id,
    published: event.publicStatus === "published",
    eventEnabled: event.remindersEnabled,
    organization: parseNotificationSettings(event.organization.notificationSettings).reminders,
    upcomingShifts: hasUpcomingShift(event.shifts.map((s) => ({ date: s.date.toISOString().slice(0, 10), startTime: s.startTime })), now, timeZone),
    customRules: reminderRulesState.rules,
  })
  const templates = await ctx.db.messageTemplate.findMany({ orderBy: { name: "asc" }, select: { id: true, name: true, category: true, subject: true, body: true } })

  const roles = Array.from(new Set(event.shifts.map((s) => s.roleName)))
  const shifts = event.shifts.map((s) => ({
    id: s.id,
    roleName: s.roleName,
    name: `${s.label !== s.roleName ? `${s.roleName} · ${s.label}` : s.roleName} — ${day(s.date)}, ${fmtRange(s.startTime, s.endTime)}`,
  }))
  // The sector audience (#1170), offered once the event adopted sectors: active sectors then « Autres postes ».
  const sectorState = await loadSectorFilter(ctx.db, event.id, null)
  const sectors = sectorState?.offered ? sectorFilterOptions(await getTranslations("sectors"), sectorState.sectors).filter((o) => o.value !== "") : []
  const initial = audienceFromQuery(q)
  // A prefilled shift, role or sector that no longer exists (or is not offered) falls back to everyone.
  const valid =
    (initial.kind === "shift" && shifts.some((s) => s.id === initial.shiftId)) ||
    (initial.kind === "role" && roles.includes(initial.roleName)) ||
    (initial.kind === "sector" && sectors.some((s) => s.value === initial.sectorId)) ||
    initial.kind === "event" || initial.kind === "waitlist" || initial.kind === "invited_without_shift"

  // Drafts waiting for review, newest first; the one in `?brouillon=` fills the form if it is still there.
  const drafts = await ctx.db.mcpMessageDraft.findMany({
    where: { eventId: event.id, expiresAt: { gt: now } },
    orderBy: [{ createdAt: "desc" }, { id: "asc" }],
    select: { id: true, clientName: true, subject: true, message: true, audience: true, createdAt: true, expiresAt: true },
  })
  const choices = { roles, shifts, sectors }
  const opened = typeof q.brouillon === "string" ? drafts.find((d) => d.id === q.brouillon) ?? null : null
  const openedAudience = opened ? draftAudience(t, opened.audience, choices) : null
  // « Envoyer par email » on a note of the organisation (#1928): its text and its poste, to reread.
  const note = typeof q.mot === "string" && !opened ? noteMessage(t, await readPosteNote(ctx.db, event.id, q.mot, now), roles, MESSAGE_SUBJECT_MAX) : undefined
  const noteAudience = note && !note.gone && !note.posteGone ? { kind: "role" as const, roleName: note.roleName } : null
  const draftItems = assistantDraftItems(t, tMessage, drafts, choices, timeZone, opened?.id ?? null)

  return (
    <ViewTexts views={["messageVariables", "reminders", "sentMessages", "targetedMessage", "writeMessage"]}>
    <div className="space-y-6 max-w-2xl">
      <div>
        <h1 id="page-heading" tabIndex={-1} className="text-2xl font-bold text-gray-900 focus:outline-none">{t("page.title")}</h1>
        <HelpLink route="/admin/events/[id]/message" />
      </div>
      <AssistantDrafts eventId={event.id} items={draftItems} />
      <section aria-labelledby="message-write" className="space-y-4">
        <div>
          <h2 id="message-write" tabIndex={-1} className="text-base font-semibold text-gray-900 focus:outline-none">{t("page.write")}</h2>
          <p className="text-sm text-gray-700 mt-1">
            {t(sectors.length > 0 ? "page.introSectors" : "page.intro")}
          </p>
          {/* Before the form, so following it never leaves a message half written (#1098). */}
          <p className="text-sm text-gray-700 mt-1">
            {t.rich("page.templates", { link: (chunks) => <Link href="/admin/settings/message-templates" className="font-medium text-blue-700 underline underline-offset-2 hover:text-blue-900 rounded focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600">{chunks}</Link> })}
          </p>
        </div>
      <TargetedMessageForm eventId={event.id} roles={roles} shifts={shifts} sectors={sectors} note={note} initialAudience={openedAudience?.audience ?? noteAudience ?? (valid ? initial : { kind: "event" })} templates={templates} timeZone={timeZone} canSchedule={event.publicStatus !== "archived"}
        draft={opened && openedAudience ? { id: opened.id, clientName: opened.clientName, subject: opened.subject, message: opened.message, audienceGone: openedAudience.gone } : undefined} />
      <p className="text-sm text-gray-600">
        {t.rich("page.invited", { link: (chunks) => <Link href={`/admin/events/${event.id}/invitations`} className="font-medium text-blue-700 underline underline-offset-2 hover:text-blue-900">{chunks}</Link> })}
      </p>
      </section>
      <section aria-labelledby="message-reminders" className="space-y-3">
        <h2 id="message-reminders" className="text-base font-semibold text-gray-900">{t("page.reminders")}</h2>
        <AutomaticRemindersBox summary={reminders} />
        <EventReminderRulesForm eventId={event.id} timeZone={timeZone} initialState={reminderRulesState} />
        <SendReminderButton
          eventId={event.id}
          hasMessage={!!event.reminderMessage?.trim()}
          volunteerCount={confirmed.length}
          lastSentAt={event.reminderSentAt?.toISOString() ?? null}
        />
      </section>
      <ScheduledMessages eventId={event.id} items={scheduled} timeZone={timeZone} />
      <SendBatchList items={batches} timeZone={timeZone} messageIds={new Set(history.map((m) => m.id))} />
      <MessageHistory eventId={event.id} items={history} timeZone={timeZone} />
    </div>
    </ViewTexts>
  )
}
