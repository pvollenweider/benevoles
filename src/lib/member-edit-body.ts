// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import type { AvailabilityPeriod } from "./availability"

export type MemberEditForm = {
  firstName: string
  lastName: string
  email: string
  phone: string
  tags: string[]
  notes: string
  active: boolean
  availabilityPeriods: AvailabilityPeriod[]
  availabilityNote: string
}

/**
 * The body « Modifier le membre » sends to PATCH /api/admin/members/[id]. Pure.
 *
 * An emptied phone or emptied notes go as `null`: `undefined` is dropped by JSON.stringify, the
 * route then leaves the field alone, and the old value stayed although the form looked saved.
 * An emptied email is left out: this form corrects an address but never removes one (#1587,
 * src/lib/member-email-removal.ts); the form refuses it before sending, and so does the route.
 */
export function memberEditBody(form: MemberEditForm) {
  return {
    firstName: form.firstName.trim(),
    lastName: form.lastName.trim(),
    email: form.email.trim() || undefined,
    phone: form.phone.trim() || null,
    tags: form.tags,
    notes: form.notes.trim() ? form.notes : null,
    active: form.active,
    availabilityPeriods: form.availabilityPeriods,
    availabilityNote: form.availabilityNote.trim() || null,
  }
}
