// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

/**
 * The lifecycle of an event in five readable stages (#371): Brouillon → Prêt à publier → Publié →
 * Terminé → Archivé. « Prêt à publier » is a draft that already passes the publication rule
 * (at least one live shift); « Terminé » is a published event whose last day is over. For the
 * current stage, what is still needed and what it concretely means for volunteers. Pure.
 */

/** In order; their names are in the catalogue (eventSteps, « stage »). */
export const LIFECYCLE_STAGES = ["draft", "ready", "published", "finished", "archived"] as const

export type StageId = (typeof LIFECYCLE_STAGES)[number]

export type LifecycleFacts = {
  publicStatus: string
  isListed: boolean
  /** "YYYY-MM-DD" */
  endDate: string
  /** "YYYY-MM-DD", today. */
  today: string
  shiftCount: number
  confirmationMessage: string | null
  remindersEnabled: boolean
  /** Members invited to the event (#1098), for the published stage's « Inviter » step. */
  invitedCount?: number
}

export function currentStage(f: LifecycleFacts): StageId {
  if (f.publicStatus === "archived") return "archived"
  if (f.publicStatus === "published") return f.today > f.endDate ? "finished" : "published"
  return f.shiftCount > 0 ? "ready" : "draft"
}

export type LifecycleStep = { id: StageId; state: "done" | "current" | "todo" }

export function lifecycleSteps(f: LifecycleFacts): LifecycleStep[] {
  const current = LIFECYCLE_STAGES.indexOf(currentStage(f))
  return LIFECYCLE_STAGES.map((id, i) => ({ id, state: i < current ? "done" : i === current ? "current" : "todo" }))
}

/** A sentence of the catalogue (eventSteps, « needs »), and where its link goes when it has one. */
export type LifecycleNeed = { id: "shifts" | "confirmation" | "invite" | "archive"; href?: string } | { id: "inviteMore"; href: string; count: number }
/** A sentence of the catalogue (eventSteps, « means »). */
export type LifecycleMeaning =
  | "draft" | "noReminder" | "ready" | "listed" | "unlisted" | "remindersOn" | "remindersOff"
  | "finished" | "deleteLater" | "archived" | "delete"
export type LifecycleNotes = { needs: LifecycleNeed[]; consequences: LifecycleMeaning[] }

/** What the current stage still needs (with where to do it) and what it means for volunteers. */
export function lifecycleNotes(f: LifecycleFacts, eventId: string): LifecycleNotes {
  const base = `/admin/events/${eventId}`
  // Optional: the sign-up page has no confirmation message.
  const confirmation: LifecycleNeed[] = f.confirmationMessage?.trim() ? [] : [{ id: "confirmation", href: `${base}/edit` }]
  switch (currentStage(f)) {
    case "draft":
      return { needs: [{ id: "shifts", href: `${base}/shifts` }], consequences: ["draft", "noReminder"] }
    case "ready":
      return { needs: confirmation, consequences: ["ready", "noReminder"] }
    case "published": {
      // Inviting the members' list is the next step once published (#1098): one link, not the
      // Inscriptions tab then its Invitations page.
      const invited = f.invitedCount ?? 0
      const href = `${base}/invitations`
      return {
        needs: [invited === 0 ? { id: "invite", href } : { id: "inviteMore", href, count: invited }, ...confirmation],
        consequences: [f.isListed ? "listed" : "unlisted", f.remindersEnabled ? "remindersOn" : "remindersOff"],
      }
    }
    case "finished":
      return { needs: [{ id: "archive" }], consequences: ["finished", "deleteLater"] }
    case "archived":
      return { needs: [], consequences: ["archived", "delete"] }
  }
}
