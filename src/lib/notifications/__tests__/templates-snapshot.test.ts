import { describe, it, expect, vi } from "vitest"

// The base URL is read once at module load (templates and @/lib/urls): pin it before the
// imports so the snapshots do not depend on the developer's or the CI's environment. A
// non-localhost URL also exercises the per-organization subdomain links.
vi.hoisted(() => {
  process.env.NEXT_PUBLIC_APP_URL = "https://www.benevol.app"
})

import { globSync, readFileSync } from "node:fs"
import ts from "typescript"
import { render } from "../templates"
import type { NotificationKind, NotificationPayload } from "../types"

/**
 * Byte-for-byte record of every email kind (subject, text and html), so a refactor of the
 * templates (moving renderers between files, extracting helpers) cannot change a sent email
 * by accident. A failing snapshot after an intended copy change: review the diff, then
 * update with `npx vitest run -u`.
 */

const recipient = { email: "julie@example.com", name: "Julie Martin" }

// Characters that must be escaped in the HTML, to record the escaping too.
const tricky = `Fête <Rhône> & "Lac"`

const shift = { label: "Accueil", date: "samedi 12 juillet", startTime: "09:00", endTime: "12:30" }

const reminderShift = {
  label: "Accueil matin",
  roleName: "Accueil",
  date: "samedi 12 juillet",
  startTime: "09:00",
  endTime: "12:30",
  locationDetails: "Place du Marché",
  latitude: 46.5,
  longitude: 6.6,
  contactName: "Marc",
  contactPhone: "079 123 45 67",
  instructions: "Gilet orange fourni",
}

const reminder = {
  volunteerName: "Julie Martin",
  eventTitle: "Festival du Rhône",
  organizationName: "Rhône Rocks",
  shifts: [reminderShift],
  editToken: "edit-tok",
  hoursUntil: 3,
  orgSlug: "rhone",
}

// Three shifts of the same day (#672): grouped, time-sorted, each with its own place/contact.
const reminderGroup3 = {
  ...reminder,
  shifts: [
    reminderShift,
    { ...reminderShift, label: "Bar midi", roleName: "Bar", startTime: "12:30", endTime: "15:00", contactName: null, contactPhone: null, instructions: null },
    { ...reminderShift, label: "Rangement", roleName: "Logistique", startTime: "18:00", endTime: "20:00", locationDetails: null, latitude: null, longitude: null },
  ],
}

// A night shift inside a group (#672): fmtRange adds « (jusqu'au lendemain) » for it, and only it.
const reminderGroupNight = {
  ...reminder,
  shifts: [
    reminderShift,
    { ...reminderShift, label: "Fermeture", roleName: "Sécurité", startTime: "22:00", endTime: "02:00", contactName: null, contactPhone: null, instructions: null },
  ],
}

const cases: [string, NotificationPayload][] = [
  ["registration_confirmation", {
    kind: "registration_confirmation",
    recipient,
    data: {
      volunteerName: "Julie Martin",
      eventTitle: "Festival du Rhône",
      shifts: [
        { ...shift, locationDetails: "Entrée B", contactName: "Marc", contactPhone: "079 123 45 67", instructions: "Gilet fourni", latitude: 46.5, longitude: 6.6 },
        { label: "Bar", date: "dimanche 13 juillet", startTime: "22:00", endTime: "26:00" },
      ],
      editToken: "edit-tok",
      orgSlug: "rhone",
      confirmationMessage: "Rendez-vous à l'entrée B.\nMerci !",
    },
  }],
  ["registration_confirmation (earlier cancellation deadline, #946)", {
    kind: "registration_confirmation",
    recipient,
    data: {
      volunteerName: "Julie Martin", eventTitle: "Festival du Rhône", shifts: [shift], editToken: "edit-tok", orgSlug: "rhone",
      cancelNotice: "Tu peux annuler toi-même jusqu'à 2 jours avant le début de chaque créneau. Passé ce délai, préviens Rhône Rocks.",
    },
  }],
  ["registration_confirmation (one shift, no message, no org)", {
    kind: "registration_confirmation",
    recipient,
    data: { volunteerName: tricky, eventTitle: tricky, shifts: [shift], editToken: "edit-tok" },
  }],
  ["member_invite", {
    kind: "member_invite",
    recipient,
    data: {
      memberName: "Julie Martin",
      organizationName: "Rhône Rocks",
      eventTitle: "Festival du Rhône",
      eventDate: "12 juillet 2026",
      eventLocation: "Lausanne",
      orgSlug: "rhone",
      eventSlug: "festival-2026",
      message: "On compte sur toi !",
      token: "inv-tok",
    },
  }],
  ["member_invite (no message, no location)", {
    kind: "member_invite",
    recipient,
    data: {
      memberName: tricky,
      organizationName: tricky,
      eventTitle: tricky,
      eventDate: "12 juillet 2026",
      eventLocation: null,
      orgSlug: "rhone",
      eventSlug: "festival-2026",
      message: null,
      token: "inv-tok",
    },
  }],
  ["reminder_j2", { kind: "reminder_j2", recipient, data: reminder }],
  ["reminder_j2 (no location, no extras)", {
    kind: "reminder_j2",
    recipient,
    data: { ...reminder, shifts: [{ ...reminderShift, locationDetails: null, latitude: null, longitude: null, contactName: null, contactPhone: null, instructions: null }], orgSlug: undefined },
  }],
  ["reminder_j2 (group of 3, same day)", { kind: "reminder_j2", recipient, data: reminderGroup3 }],
  ["reminder_j2 (earlier cancellation deadline, #946)", {
    kind: "reminder_j2",
    recipient,
    data: { ...reminder, cancelNotice: "Tu peux annuler toi-même jusqu'au jeudi 10 juillet à 09:00. Passé ce délai, préviens Rhône Rocks." },
  }],
  ["reminder_j2 (cancellation deadline passed, #946)", {
    kind: "reminder_j2",
    recipient,
    data: { ...reminder, cancelNotice: "Le délai pour annuler toi-même est passé : en cas d'empêchement, préviens directement Rhône Rocks.", cancelClosed: true },
  }],
  ["reminder_j2 (group with a night shift)", { kind: "reminder_j2", recipient, data: reminderGroupNight }],
  ["reminder_j1", { kind: "reminder_j1", recipient, data: reminder }],
  ["reminder_j1 (no location, no extras)", {
    kind: "reminder_j1",
    recipient,
    data: { ...reminder, shifts: [{ ...reminderShift, locationDetails: null, latitude: null, longitude: null, contactName: null, contactPhone: null, instructions: null }] },
  }],
  ["reminder_j1 (group of 3, same day)", { kind: "reminder_j1", recipient, data: reminderGroup3 }],
  ["reminder_j1 (group with a night shift)", { kind: "reminder_j1", recipient, data: reminderGroupNight }],
  ["reminder_dd", { kind: "reminder_dd", recipient, data: reminder }],
  ["reminder_dd (very soon)", { kind: "reminder_dd", recipient, data: { ...reminder, hoursUntil: 0, shifts: [{ ...reminderShift, locationDetails: null, latitude: null, longitude: null }] } }],
  ["reminder_dd (group of 3, same day)", { kind: "reminder_dd", recipient, data: reminderGroup3 }],
  ["reminder_dd (group with a night shift)", { kind: "reminder_dd", recipient, data: reminderGroupNight }],
  ["reminder_rule", { kind: "reminder_rule", recipient, data: { ...reminder, ruleHours: 24 } }],
  ["reminder_rule (group of 3, same day)", { kind: "reminder_rule", recipient, data: { ...reminderGroup3, ruleHours: 24 } }],
  ["manual_reminder", {
    kind: "manual_reminder",
    recipient,
    data: {
      volunteerName: "Julie Martin",
      organizationName: "Rhône Rocks",
      eventTitle: "Festival du Rhône",
      customMessage: "N'oublie pas ton gilet ! ".repeat(6),
      shifts: [{ ...shift, roleName: "Accueil" }],
      editToken: "edit-tok",
      orgSlug: "rhone",
    },
  }],
  ["manual_reminder (no message)", {
    kind: "manual_reminder",
    recipient,
    data: {
      volunteerName: "Julie Martin",
      organizationName: "Rhône Rocks",
      eventTitle: "Festival du Rhône",
      customMessage: "",
      shifts: [],
      editToken: "edit-tok",
    },
  }],
  ["shift_modified", {
    kind: "shift_modified",
    recipient,
    data: {
      volunteerName: "Julie Martin",
      eventTitle: "Festival du Rhône",
      shiftLabel: "Accueil",
      oldDate: "samedi 12 juillet",
      newDate: "dimanche 13 juillet",
      oldStart: "09:00",
      newStart: "10:00",
      oldEnd: "12:00",
      newEnd: "13:00",
      editToken: "edit-tok",
      orgSlug: "rhone",
    },
  }],
  ["shift_cancelled", {
    kind: "shift_cancelled",
    recipient,
    data: { volunteerName: "Julie Martin", eventTitle: "Festival du Rhône", orgSlug: "rhone", eventSlug: "festival-2026", shiftLabel: "Accueil", shiftDate: "samedi 12 juillet" },
  }],
  ["registration_cancelled", {
    kind: "registration_cancelled",
    recipient,
    data: {
      eventId: "evt-1",
      eventTitle: "Festival du Rhône",
      volunteerName: "Julie Martin",
      shiftId: "s-1",
      shiftLabel: "Accueil matin",
      roleName: "Accueil",
      shiftDate: "samedi 12 juillet",
      startTime: "09:00",
      endTime: "12:30",
      placesMissing: 1,
      waitlistTookSpot: false,
      message: tricky,
    },
  }],
  ["registration_cancelled (last minute, #946)", {
    kind: "registration_cancelled",
    recipient,
    data: {
      eventId: "evt-1", eventTitle: "Festival du Rhône", volunteerName: "Julie Martin", shiftId: "s-1", shiftLabel: "Accueil matin", roleName: "Accueil",
      shiftDate: "samedi 12 juillet", startTime: "09:00", endTime: "12:30", placesMissing: 1, waitlistTookSpot: false, message: null,
      late: true, startsAt: "samedi 12 juillet à 09:00",
    },
  }],
  ["registration_cancelled (waitlist took it, no message)", {
    kind: "registration_cancelled",
    recipient,
    data: {
      eventId: "evt-1",
      eventTitle: "Festival du Rhône",
      volunteerName: "Julie Martin",
      shiftId: "s-1",
      shiftLabel: "Accueil",
      roleName: "Accueil",
      shiftDate: "samedi 12 juillet",
      startTime: "09:00",
      endTime: "12:30",
      placesMissing: 0,
      waitlistTookSpot: true,
      message: null,
    },
  }],
  ["admin_notification", {
    kind: "admin_notification",
    recipient,
    data: {
      eventTitle: "Festival du Rhône",
      volunteerName: "Julie Martin",
      volunteerEmail: "julie@example.com",
      shifts: [{ ...shift, roleName: "Accueil" }, { ...shift, label: "Matin", roleName: "Bar" }],
    },
  }],
  ["admin_notification (one shift)", {
    kind: "admin_notification",
    recipient,
    data: { eventTitle: tricky, volunteerName: tricky, volunteerEmail: "julie@example.com", shifts: [{ ...shift, label: "", roleName: "Accueil" }] },
  }],
  ["admin_invite", {
    kind: "admin_invite",
    recipient,
    data: { adminName: "Julie Martin", organizationName: "Rhône Rocks", inviteUrl: "https://www.benevol.app/invite/abc" },
  }],
  ["front_desk_invite", {
    kind: "front_desk_invite",
    recipient,
    data: {
      adminName: "Julie Martin",
      organizationName: "Rhône Rocks",
      eventTitle: "Festival du Rhône",
      eventDates: "du 12 au 14 juin 2026",
      untilLabel: "14 juin 2026",
      inviterName: "Sacha Bonvin",
      inviteUrl: "https://www.benevol.app/admin/accept-invite?token=abc",
    },
  }],
  ["admin_welcome", {
    kind: "admin_welcome",
    recipient,
    data: { adminName: "Julie Martin", organizationName: "Rhône Rocks", adminUrl: "https://rhone.benevol.app/admin" },
  }],
  ["password_reset", {
    kind: "password_reset",
    recipient,
    data: { adminName: "Julie Martin", resetUrl: "https://www.benevol.app/reset/abc" },
  }],
  ["waitlist_confirmation", {
    kind: "waitlist_confirmation",
    recipient,
    data: {
      volunteerName: "Julie Martin",
      eventTitle: "Festival du Rhône",
      shiftLabel: "Accueil",
      shiftDate: "samedi 12 juillet",
      shiftStart: "09:00",
      shiftEnd: "12:30",
      waitingPosition: 2,
      orgSlug: "rhone",
      eventSlug: "festival-2026",
    },
  }],
  ["waitlist_offered", {
    kind: "waitlist_offered",
    recipient,
    data: {
      volunteerName: "Julie Martin",
      eventTitle: "Festival du Rhône",
      shiftLabel: "Accueil",
      shiftDate: "samedi 12 juillet",
      shiftStart: "09:00",
      shiftEnd: "12:30",
      confirmUrl: "https://rhone.benevol.app/waitlist/confirm/abc",
      expiresAt: "vendredi 11 juillet à 18:00",
    },
  }],
  ["sector_leader_invite", {
    kind: "sector_leader_invite",
    recipient,
    data: { leaderName: "Marc Dupont", roleName: "Accueil", eventTitle: "Festival du Rhône", orgSlug: "rhone", token: "lead-tok" },
  }],
  ["sector_leader_new_signup", {
    kind: "sector_leader_new_signup",
    recipient,
    data: {
      leaderName: "Marc Dupont",
      roleName: "Accueil",
      eventTitle: "Festival du Rhône",
      volunteerName: "Julie Martin",
      shiftLabel: "Accueil matin",
      shiftDate: "samedi 12 juillet",
      startTime: "09:00",
      endTime: "12:30",
      orgSlug: "rhone",
      token: "lead-tok",
    },
  }],
  ["sector_leader_new_signup (of a sector, #1169)", {
    kind: "sector_leader_new_signup",
    recipient,
    data: {
      sectorName: "Accueil",
      leaderName: "Marc Dupont",
      roleName: "Accueil",
      eventTitle: "Festival du Rhône",
      volunteerName: "Julie Martin",
      shiftLabel: "Accueil matin",
      shiftDate: "samedi 12 juillet",
      startTime: "09:00",
      endTime: "12:30",
      orgSlug: "rhone",
      token: "lead-tok",
    },
  }],
  ["sector_leader_withdrawal", {
    kind: "sector_leader_withdrawal",
    recipient,
    data: {
      leaderName: "Marc Dupont",
      roleName: "Accueil",
      eventTitle: "Festival du Rhône",
      volunteerName: "Julie Martin",
      shiftLabel: "Accueil matin",
      shiftDate: "samedi 12 juillet",
      startTime: "09:00",
      endTime: "12:30",
      placesMissing: 1,
      waitlistTookSpot: false,
      message: tricky,
      orgSlug: "rhone",
      token: "lead-tok",
    },
  }],
  ["sector_leader_withdrawal (of a sector, #1169)", {
    kind: "sector_leader_withdrawal",
    recipient,
    data: {
      sectorName: "Accueil",
      leaderName: "Marc Dupont",
      roleName: "Accueil",
      eventTitle: "Festival du Rhône",
      volunteerName: "Julie Martin",
      shiftLabel: "Accueil matin",
      shiftDate: "samedi 12 juillet",
      startTime: "09:00",
      endTime: "12:30",
      placesMissing: 1,
      waitlistTookSpot: false,
      message: tricky,
      orgSlug: "rhone",
      token: "lead-tok",
    },
  }],
  ["sector_leader_withdrawal (last minute, #946)", {
    kind: "sector_leader_withdrawal",
    recipient,
    data: {
      leaderName: "Marc Dupont", roleName: "Accueil", eventTitle: "Festival du Rhône", volunteerName: "Julie Martin", shiftLabel: "Accueil matin",
      shiftDate: "samedi 12 juillet", startTime: "09:00", endTime: "12:30", placesMissing: 1, waitlistTookSpot: false, message: null,
      orgSlug: "rhone", token: "lead-tok", late: true, startsAt: "samedi 12 juillet à 09:00",
    },
  }],
  ["product_update", {
    kind: "product_update",
    recipient,
    data: {
      subject: "Nouveautés de juillet",
      content: "# Nouveautés\n\nUn paragraphe avec **du gras** et un [lien](https://www.benevol.app).\n\n- un\n- deux",
      unsubscribeUrl: "https://www.benevol.app/unsubscribe/abc",
    },
  }],
  ["registration_link_resend", {
    kind: "registration_link_resend",
    recipient,
    data: { volunteerName: "Julie Martin", eventTitle: tricky, orgSlug: "rhone", editToken: "edit-tok" },
  }],
  ["org_personal_link", {
    kind: "org_personal_link",
    recipient,
    data: { volunteerName: "Julie Martin", organizationName: tricky, orgSlug: "rhone", orgToken: "org-tok" },
  }],
  ["org_personal_link_renewed", {
    kind: "org_personal_link_renewed",
    recipient,
    data: { volunteerName: "Julie Martin", organizationName: tricky, orgSlug: "rhone", orgToken: "org-tok" },
  }],
  ["targeted_message", {
    kind: "targeted_message",
    recipient,
    data: {
      volunteerName: "Julie Martin",
      organizationName: "Rhône Rocks",
      eventTitle: "Festival du Rhône",
      subject: "Changement de parking",
      message: "Le parking P2 est fermé, merci d'utiliser le P3. ".repeat(3),
      shifts: [shift],
      editToken: "edit-tok",
      orgSlug: "rhone",
    },
  }],
  ["targeted_message (waitlist, invited without shift)", {
    kind: "targeted_message",
    recipient,
    data: {
      volunteerName: "Julie Martin",
      organizationName: "Rhône Rocks",
      eventTitle: "Festival du Rhône",
      subject: "Infos",
      message: "Court message.",
      shifts: [],
      signupUrl: "https://rhone.benevol.app/festival-2026?token=inv-tok",
    },
  }],
  ["registration_requested", {
    kind: "registration_requested",
    recipient,
    data: { volunteerName: "Julie Martin", eventTitle: "Festival du Rhône", shifts: [shift, { ...shift, label: "Bar" }], editToken: "edit-tok", orgSlug: "rhone" },
  }],
  ["registration_requested (one shift)", {
    kind: "registration_requested",
    recipient,
    data: { volunteerName: "Julie Martin", eventTitle: "Festival du Rhône", shifts: [shift], editToken: "edit-tok" },
  }],
  ["registration_refused", {
    kind: "registration_refused",
    recipient,
    data: { volunteerName: "Julie Martin", eventTitle: "Festival du Rhône", shiftLabel: "Accueil", note: "  Le créneau est complet.  ", orgSlug: "rhone", eventSlug: "festival-2026" },
  }],
  ["registration_refused (no note)", {
    kind: "registration_refused",
    recipient,
    data: { volunteerName: "Julie Martin", eventTitle: "Festival du Rhône", shiftLabel: "Accueil", note: null, orgSlug: "rhone", eventSlug: "festival-2026" },
  }],
  // #809: the volunteer left a waitlist from their personal link; no link in the email.
  ["registration_withdrawn", {
    kind: "registration_withdrawn",
    recipient,
    data: {
      volunteerName: "Julie Martin",
      eventTitle: tricky,
      what: "Tu as quitté la liste d'attente",
      when: "le 9 octobre à 14:05",
      shift: { roleName: "Accueil", label: "Accueil", date: "2026-07-11", startTime: "09:00", endTime: "12:30" },
    },
  }],
  // #1190: several withdrawals in a row, one email listing them, oldest first.
  ["registration_withdrawn (grouped)", {
    kind: "registration_withdrawn",
    recipient,
    data: {
      volunteerName: "Julie Martin",
      eventTitle: tricky,
      items: [
        { key: "r1", value: { what: "Ton inscription a été annulée", when: "le 9 octobre à 14:05", shift: { roleName: "Accueil", label: "Accueil", date: "2026-07-11", startTime: "09:00", endTime: "12:30" } } },
        { key: "r2", value: { what: "Tu as quitté la liste d'attente", when: "le 9 octobre à 14:05", shift: { roleName: "Bar", label: "Bar <soir>", date: "2026-07-11", startTime: "18:00", endTime: "22:00" } } },
        { key: "r3", value: { what: "Ta demande d'inscription a été retirée", when: "le 9 octobre à 14:06", shift: { roleName: "Caisse", label: "Caisse", date: "2026-07-12", startTime: "10:00", endTime: "12:00" } } },
      ],
    },
  }],
  // #809: an organiser put back a cancelled place.
  ["registration_restored", {
    kind: "registration_restored",
    recipient,
    data: {
      volunteerName: "Julie Martin",
      eventTitle: tricky,
      orgSlug: "rhone",
      status: "active",
      shift: { roleName: "Accueil", label: "Accueil", date: "2026-07-11", startTime: "09:00", endTime: "12:30" },
      editToken: "edit-tok",
    },
  }],
  // #1174: a swap between two volunteers, done, or ended without a swap.
  ["shift_swap_applied", {
    kind: "shift_swap_applied",
    recipient,
    data: {
      volunteerName: "Julie Martin",
      eventTitle: tricky,
      orgSlug: "rhone",
      gave: { roleName: "Accueil", label: "Accueil", date: "2026-07-11", startTime: "09:00", endTime: "12:30", locationDetails: null, instructions: null },
      received: { roleName: "Accueil", label: "Accueil", date: "2026-07-12", startTime: "14:00", endTime: "17:00", locationDetails: "Entrée <nord>", instructions: "Gilet fourni" },
      editToken: "edit-tok",
    },
  }],
  ["shift_swap_offered", {
    kind: "shift_swap_offered",
    recipient,
    data: {
      volunteerName: "Julie Martin",
      eventTitle: tricky,
      orgSlug: "rhone",
      otherName: "Jean D.",
      gives: { roleName: "Accueil", label: "Accueil", date: "2026-07-11", startTime: "09:00", endTime: "12:30", locationDetails: null, instructions: null },
      receives: { roleName: "Accueil", label: "Accueil", date: "2026-07-12", startTime: "14:00", endTime: "17:00", locationDetails: "Entrée nord", instructions: null },
      deadline: "samedi 11 juillet à 09:00",
      editToken: "edit-tok",
    },
  }],
  ["availability_request", {
    kind: "availability_request",
    recipient,
    data: { firstName: "Julie", organizationName: "Comité <Rhône>", eventTitle: tricky, datesLabel: "du vendredi 10 juillet au dimanche 12 juillet", deadlineLabel: "dimanche 28 juin à 23h59", orgSlug: "rhone", token: "avail-tok" },
  }],
  ["availability_request (reminder, no deadline)", {
    kind: "availability_request",
    recipient,
    data: { firstName: "Julie", organizationName: "Comité", eventTitle: "Festival", datesLabel: "le samedi 4 juillet", deadlineLabel: null, orgSlug: "rhone", token: "avail-tok", reminder: true },
  }],
  // A person with a published mission corrected their availability (#1146, lot C): one, then several.
  // #1921: the scheduled pass of a series added dates, one of them without a place.
  ["series_recap", {
    kind: "series_recap",
    recipient,
    data: {
      volunteerName: "Julie Martin",
      eventTitle: tricky,
      pattern: { weekdays: [2], everyWeeks: 1, monthWeeks: [] },
      roleName: "Caisse",
      startTime: "17:00",
      endTime: "20:00",
      orgSlug: "rhone",
      editToken: "tok-julie-0001",
      dates: [
        { day: "2026-07-21", outcome: "waiting", reason: null },
        { day: "2026-07-14", outcome: "registered", reason: null },
        { day: "2026-07-28", outcome: "refused", reason: "full" },
      ],
      reminder: "none",
    },
  }],
  ["series_recap (one date, monthly)", {
    kind: "series_recap",
    recipient,
    data: {
      volunteerName: "Julie Martin",
      eventTitle: "Repair café",
      pattern: { weekdays: [6], everyWeeks: 1, monthWeeks: [1] },
      roleName: "Accueil",
      startTime: "09:00",
      endTime: "12:00",
      orgSlug: "rhone",
      editToken: "tok-julie-0001",
      dates: [{ day: "2026-08-01", outcome: "requested", reason: null }],
      reminder: "eve",
    },
  }],
  // #1933: the recap sent as a series starts carries the calendar hint; « la veille » chosen on an
  // event that sends no reminder the day before is said as such.
  ["series_recap (first, eve unavailable)", {
    kind: "series_recap",
    recipient,
    data: {
      volunteerName: "Julie Martin",
      eventTitle: "Épicerie solidaire",
      pattern: { weekdays: [4], everyWeeks: 1, monthWeeks: [] },
      roleName: "Caisse",
      startTime: "14:00",
      endTime: "17:00",
      orgSlug: "rhone",
      editToken: "tok-julie-0001",
      dates: [
        { day: "2026-09-10", outcome: "registered", reason: null },
        { day: "2026-09-17", outcome: "registered", reason: null },
      ],
      reminder: "eve",
      eveUnavailable: true,
      calendarHint: true,
    },
  }],
  // #1923, lot 5c: an absence the organisation recorded, with dates gone and one kept; then a
  // change of dates that cancelled nothing, without the organisation-wide link.
  ["absence_recorded", {
    kind: "absence_recorded",
    recipient,
    data: {
      volunteerName: "Julie Martin",
      organizationName: tricky,
      fromDay: "2026-07-13",
      untilDay: "2026-08-23",
      changed: false,
      cancelled: [
        { day: "2026-07-28", eventTitle: "Épicerie du mardi", roleName: "Caisse", startTime: "17:00", endTime: "20:00" },
        { day: "2026-07-14", eventTitle: "Épicerie du mardi", roleName: "Caisse", startTime: "17:00", endTime: "20:00" },
      ],
      kept: [{ day: "2026-07-17", eventTitle: "Bar du vendredi", roleName: "Bar", startTime: "19:00", endTime: "23:00" }],
      orgSlug: "rhone",
      orgToken: "org-tok-julie",
    },
  }],
  // #1923, lot 5d: a volunteer names someone to take over their series.
  ["series_handover_offer", {
    kind: "series_handover_offer",
    recipient,
    data: {
      holderName: "Thomas Weber",
      eventTitle: tricky,
      organizationName: "Bar associatif",
      roleName: "Bar",
      startTime: "18:00",
      endTime: "22:00",
      days: ["2026-07-21", "2026-07-07", "2026-07-14", "2026-07-28", "2026-08-04", "2026-08-11", "2026-08-18", "2026-08-25", "2026-09-01", "2026-09-08"],
      expiresDay: "2026-07-03",
      url: "https://app.example/passation/tok-handover",
    },
  }],
  // #1923, lot 5d-3: the outcomes of a handover.
  ["series_handover_done (recipient, with their page)", {
    kind: "series_handover_done", recipient,
    data: { audience: "recipient", holderName: "Thomas Weber", recipientName: "Sofia Rossi", eventTitle: tricky, organizationName: "Bar associatif", roleName: "Bar", startTime: "18:00", endTime: "22:00", orgSlug: "bar-asso", days: ["2026-07-14", "2026-07-07"], kept: [], editToken: "tok-new" },
  }],
  ["series_handover_done (holder, a date kept)", {
    kind: "series_handover_done", recipient,
    data: { audience: "holder", holderName: "Thomas Weber", recipientName: "Sofia Rossi", eventTitle: tricky, organizationName: "Bar associatif", roleName: "Bar", startTime: "18:00", endTime: "22:00", orgSlug: "bar-asso", days: ["2026-07-14"], kept: ["2026-07-07"], editToken: "tok-holder" },
  }],
  ["series_handover_pending (recipient, unknown name)", {
    kind: "series_handover_pending", recipient,
    data: { audience: "recipient", holderName: "Thomas Weber", recipientName: "", eventTitle: tricky, organizationName: "Bar associatif", roleName: "Bar", startTime: "18:00", endTime: "22:00", orgSlug: "bar-asso", days: ["2026-07-14"] },
  }],
  ["series_handover_pending (holder)", {
    kind: "series_handover_pending", recipient,
    data: { audience: "holder", holderName: "Thomas Weber", recipientName: "Sofia Rossi", eventTitle: tricky, organizationName: "Bar associatif", roleName: "Bar", startTime: "18:00", endTime: "22:00", orgSlug: "bar-asso", days: ["2026-07-14", "2026-07-21"], editToken: "tok-holder" },
  }],
  ["series_handover_ended (holder, expired, no name)", {
    kind: "series_handover_ended", recipient,
    data: { audience: "holder", holderName: "Thomas Weber", recipientName: "", eventTitle: tricky, organizationName: "Bar associatif", roleName: "Bar", startTime: "18:00", endTime: "22:00", orgSlug: "bar-asso", days: ["2026-07-14"], outcome: "expired", reason: null, editToken: "tok-holder" },
  }],
  ["series_handover_ended (recipient, withdrawn)", {
    kind: "series_handover_ended", recipient,
    data: { audience: "recipient", holderName: "Thomas Weber", recipientName: "Sofia Rossi", eventTitle: tricky, organizationName: "Bar associatif", roleName: "Bar", startTime: "18:00", endTime: "22:00", orgSlug: "bar-asso", days: ["2026-07-14"], outcome: "withdrawn", reason: null },
  }],
  ["series_handover_approval_needed", {
    kind: "series_handover_approval_needed", recipient,
    data: { eventId: "evt-1", eventTitle: tricky, holderName: "Thomas Weber", recipientName: "Sofia Rossi", roleName: "Bar", startTime: "18:00", endTime: "22:00", days: ["2026-07-14", "2026-07-21"] },
  }],
  ["absence_recorded (changed, nothing cancelled)", {
    kind: "absence_recorded",
    recipient,
    data: {
      volunteerName: "Julie Martin",
      organizationName: "Épicerie solidaire",
      fromDay: "2026-07-13",
      untilDay: "2026-07-13",
      changed: true,
      cancelled: [],
      kept: [],
    },
  }],
  // #1921: « Venir chaque mardi » ticked without proof of the address, one slot then two.
  ["series_confirm", {
    kind: "series_confirm",
    recipient,
    data: {
      volunteerName: "Lukas Meier",
      eventTitle: tricky,
      orgSlug: "rhone",
      items: [{ registrationId: "reg-1", editToken: "tok-lukas-0001", pattern: { weekdays: [2], everyWeeks: 1, monthWeeks: [] }, roleName: "Caisse", startTime: "17:00", endTime: "20:00", until: "2027-06-29" }],
    },
  }],
  ["series_confirm (two slots)", {
    kind: "series_confirm",
    recipient,
    data: {
      volunteerName: "Lukas Meier",
      eventTitle: "Épicerie",
      orgSlug: "rhone",
      items: [
        { registrationId: "reg-1", editToken: "tok-lukas-0001", pattern: { weekdays: [2], everyWeeks: 1, monthWeeks: [] }, roleName: "Caisse", startTime: "17:00", endTime: "20:00", until: "2027-06-29" },
        { registrationId: "reg-2", editToken: "tok-lukas-0002", pattern: { weekdays: [6], everyWeeks: 1, monthWeeks: [1] }, roleName: "Réception", startTime: "09:00", endTime: "12:00", until: "2027-06-26" },
      ],
    },
  }],
  // #1933: monthly digest, two series, a held date in each state and a date still to open.
  ["series_digest", {
    kind: "series_digest",
    recipient,
    data: {
      volunteerName: "Nathalie Girard",
      eventTitle: tricky,
      month: "2027-01",
      orgSlug: "rhone",
      editToken: "tok-nathalie-0001",
      sections: [
        { title: "Chaque jeudi · Caisse", hours: "17:00–20:00", lines: [
          { day: "2027-01-07", state: "place" },
          { day: "2027-01-14", state: "waiting" },
          { day: "2027-01-21", state: "request" },
          { day: "2027-01-28", state: "expected", hours: "18:00–21:00" },
        ] },
        { title: "Le 1er samedi du mois · Réception", hours: "09:00–12:00", lines: [{ day: "2027-01-02", state: "place" }] },
      ],
    },
  }],
  ["series_digest (one date, no link)", {
    kind: "series_digest",
    recipient,
    data: {
      volunteerName: "Lukas Meier",
      eventTitle: "Épicerie",
      month: "2027-02",
      sections: [{ title: "Chaque mardi · Caisse", hours: "17:00–20:00", lines: [{ day: "2027-02-02", state: "place" }] }],
    },
  }],
  ["availability_changed", {
    kind: "availability_changed",
    recipient: { email: "org-admin@example.org", name: "Camille" },
    data: { eventId: "evt-1", eventTitle: tricky, items: [{ key: "c1", mergeKey: "volunteer:v1", value: { volunteerName: "Nadia <Rochat>", outside: [] } }] },
  }],
  ["availability_changed (mission outside, several people)", {
    kind: "availability_changed",
    recipient: { email: "org-admin@example.org", name: "Camille" },
    data: {
      eventId: "evt-1", eventTitle: "Festival",
      items: [
        { key: "c1", mergeKey: "volunteer:v1", value: { volunteerName: "Nadia Rochat", outside: ["Bar, samedi 11 juillet, de 10h à 14h"] } },
        { key: "c2", mergeKey: "volunteer:v2", value: { volunteerName: "Luca Bianchi", outside: [] } },
      ],
    },
  }],
  ["shift_swap_approval_needed", {
    kind: "shift_swap_approval_needed",
    recipient,
    data: {
      eventId: "evt-1",
      eventTitle: tricky,
      requester: { name: "Julie Martin", shift: { roleName: "Accueil", label: "Accueil", date: "2026-07-11", startTime: "09:00", endTime: "12:30", locationDetails: null, instructions: null } },
      counterpart: { name: "Jean Dupont", shift: { roleName: "Accueil", label: "Accueil", date: "2026-07-12", startTime: "14:00", endTime: "17:00", locationDetails: null, instructions: null } },
      deadline: "samedi 11 juillet à 09:00",
    },
  }],
  ["shift_swap_ended (impossible)", {
    kind: "shift_swap_ended",
    recipient,
    data: {
      volunteerName: "Julie Martin",
      eventTitle: tricky,
      orgSlug: "rhone",
      outcome: "impossible",
      reason: "Cet échange crée un conflit d'horaire.",
      kept: { roleName: "Accueil", label: "Accueil", date: "2026-07-11", startTime: "09:00", endTime: "12:30", locationDetails: null, instructions: null },
      editToken: "edit-tok",
    },
  }],
  ["shift_swap_ended (declined)", {
    kind: "shift_swap_ended",
    recipient,
    data: {
      volunteerName: "Julie Martin",
      eventTitle: tricky,
      orgSlug: "rhone",
      outcome: "declined",
      reason: null,
      kept: { roleName: "Accueil", label: "Accueil", date: "2026-07-11", startTime: "09:00", endTime: "12:30", locationDetails: null, instructions: null },
      editToken: "edit-tok",
    },
  }],
  ["registration_restored (new link)", {
    kind: "registration_restored",
    recipient,
    data: {
      volunteerName: "Julie Martin",
      eventTitle: tricky,
      orgSlug: "rhone",
      status: "active",
      shift: { roleName: "Accueil", label: "Accueil", date: "2026-07-11", startTime: "09:00", endTime: "12:30" },
      editToken: "new-tok",
      newLink: true,
    },
  }],
  ["registration_restored (request)", {
    kind: "registration_restored",
    recipient,
    data: {
      volunteerName: "Julie Martin",
      eventTitle: tricky,
      orgSlug: "rhone",
      status: "requested",
      shift: { roleName: "Accueil", label: "Accueil", date: "2026-07-11", startTime: "09:00", endTime: "12:30" },
      editToken: "edit-tok",
    },
  }],
  // #916: placed by an organizer; named, and without a known name (platform operator).
  ["registration_added_by_organizer", {
    kind: "registration_added_by_organizer",
    recipient,
    data: {
      volunteerName: "Julie Martin",
      eventTitle: tricky,
      orgSlug: "rhone",
      organizationName: "Festival du Rhône",
      organizerName: "Léa Morel",
      shifts: [{ roleName: "Accueil", label: "Accueil", date: "2026-07-11", startTime: "09:00", endTime: "12:30" }],
      editToken: "edit-tok",
    },
  }],
  ["registration_added_by_organizer (no organizer name)", {
    kind: "registration_added_by_organizer",
    recipient,
    data: {
      volunteerName: "Julie Martin",
      eventTitle: tricky,
      orgSlug: "rhone",
      organizationName: "Festival du Rhône",
      organizerName: null,
      shifts: [{ roleName: "Accueil", label: "Accueil", date: "2026-07-11", startTime: "09:00", endTime: "12:30" }],
      editToken: "edit-tok",
    },
  }],
  ["registration_added_by_organizer (several shifts, grouped)", {
    kind: "registration_added_by_organizer",
    recipient,
    data: {
      volunteerName: "Julie Martin",
      eventTitle: tricky,
      orgSlug: "rhone",
      organizationName: "Festival du Rhône",
      organizerName: "Léa Morel",
      shifts: [
        { roleName: "Accueil", label: "Accueil", date: "2026-07-11", startTime: "09:00", endTime: "12:30" },
        { roleName: "Bar", label: "Bar", date: "2026-07-12", startTime: "18:00", endTime: "22:00" },
      ],
      editToken: "edit-tok",
    },
  }],
  // #703: removed by the organization; one shift, other shifts still live (personal link).
  ["registration_removed", {
    kind: "registration_removed",
    recipient,
    data: {
      volunteerName: "Julie Martin",
      eventTitle: tricky,
      orgSlug: "rhone",
      eventSlug: "festival-2026",
      shifts: [{ roleName: "Accueil", label: "Accueil", date: "2026-07-11", startTime: "09:00", endTime: "12:30" }],
      editToken: "edit-tok",
    },
  }],
  // Two shifts at once, nothing left on the event: the link goes to the event page.
  ["registration_removed (several shifts, none left)", {
    kind: "registration_removed",
    recipient,
    data: {
      volunteerName: "Julie Martin",
      eventTitle: "Festival du Rhône",
      orgSlug: "rhone",
      eventSlug: "festival-2026",
      shifts: [
        { roleName: "Accueil", label: "Matin", date: "2026-07-11", startTime: "09:00", endTime: "12:30" },
        { roleName: "Bar", label: "Bar", date: "2026-07-11", startTime: "22:00", endTime: "02:00" },
      ],
      editToken: null,
    },
  }],
  // A volunteer changed answers from the personal page (#984): one volunteer, then several grouped.
  ["answers_changed", {
    kind: "answers_changed",
    recipient: { email: "org-admin@example.org", name: "Camille" },
    data: {
      eventId: "evt-1", eventTitle: "Fête du village",
      items: [{ key: "c1", mergeKey: "volunteer:v1", value: { volunteerName: "Julie Martin", changes: [
        { questionId: "q1", label: "Repas du soir ?", from: "Oui", to: "Non" },
        { questionId: "q2", label: "Remarque ?", from: null, to: "Arrive à 19h" },
      ] } }],
    },
  }],
  ["answers_changed (several volunteers)", {
    kind: "answers_changed",
    recipient: { email: "org-admin@example.org", name: "Camille" },
    data: {
      eventId: "evt-1", eventTitle: "Fête du village",
      items: [
        { key: "c1", mergeKey: "volunteer:v1", value: { volunteerName: "Julie Martin", changes: [{ questionId: "q1", label: "Repas du soir ?", from: "Oui", to: "Non" }] } },
        { key: "c2", mergeKey: "volunteer:v2", value: { volunteerName: "Paul <Roy>", changes: [{ questionId: "q3", label: "Taille de t-shirt ?", from: "M", to: null }] } },
      ],
    },
  }],
  // The same, for the sector leaders of the poste the questions are attached to (#984, part 3).
  ["sector_leader_answers_changed", {
    kind: "sector_leader_answers_changed",
    recipient: { email: "chef-cuisine@example.org", name: "Marc Dupont" },
    data: {
      eventId: "evt-1", eventTitle: "Fête du village", leaderName: "Marc Dupont", roleName: "Cuisine", orgSlug: "fete", token: "lead-tok",
      items: [{ key: "c1", mergeKey: "volunteer:v1", value: { volunteerName: "Julie Martin", changes: [{ questionId: "q1", label: "Repas du soir ?", from: "Oui", to: "Non" }] } }],
    },
  }],
  ["sector_leader_answers_changed (several volunteers)", {
    kind: "sector_leader_answers_changed",
    recipient: { email: "chef-cuisine@example.org", name: "Marc Dupont" },
    data: {
      eventId: "evt-1", eventTitle: "Fête du village", leaderName: "Marc Dupont", roleName: "Cuisine", orgSlug: "fete", token: "lead-tok",
      items: [
        { key: "c1", mergeKey: "volunteer:v1", value: { volunteerName: "Julie Martin", changes: [{ questionId: "q1", label: "Repas du soir ?", from: "Oui", to: "Non" }] } },
        { key: "c2", mergeKey: "volunteer:v2", value: { volunteerName: "Paul <Roy>", changes: [{ questionId: "q1", label: "Repas du soir ?", from: null, to: "Oui" }] } },
      ],
    },
  }],
  ["milestone_owner_reminder", {
    kind: "milestone_owner_reminder",
    recipient: { email: "samira@example.org", name: "Samira Diallo" },
    data: { ownerName: "Samira Diallo", eventId: "evt-1", eventTitle: "Fête du village", milestoneTitle: "Confirmer la location de la tente", dueDateLabel: "samedi 17 octobre", daysLeft: 3 },
  }],
  ["minimum_alert", {
    kind: "minimum_alert",
    recipient: { email: "samira@example.org", name: "Samira Diallo" },
    data: {
      eventId: "evt-1", eventTitle: "Accueil de nuit",
      items: [
        { roleName: "Veille", label: "Veille", day: "vendredi 25 décembre", startTime: "20:00", endTime: "08:00", active: 1, requested: 1, minimum: 2 },
        { roleName: "Repas", label: "Service <du soir>", day: "samedi 26 décembre", startTime: "18:00", endTime: "20:00", active: 0, requested: 0, minimum: 2 },
      ],
    },
  }],
  ["space_approved", {
    kind: "space_approved",
    recipient: { email: "camille@example.org" },
    data: { adminName: "Camille", organizationName: "Fête du village", adminUrl: "https://www.benevol.app/admin/events" },
  }],
  ["signup_confirmation", {
    kind: "signup_confirmation",
    recipient: { email: "camille@example.org" },
    data: { confirmUrl: "https://www.benevol.app/inscription/confirmer?t=tok-1", hours: 24 },
  }],
  ["signup_email_confirmation", {
    kind: "signup_email_confirmation",
    recipient: { email: "lea@example.org" },
    data: {
      volunteerName: "Léa M",
      eventTitle: "Fête du village",
      confirmUrl: "https://asso.benevol.app/confirmation/tok-1",
      expiresAt: "mercredi 11 novembre à 11:00",
      shifts: [
        { label: "Bar", date: "samedi 14 novembre", startTime: "10:00", endTime: "12:00" },
        { label: "Accueil", date: "dimanche 15 novembre", startTime: "14:00", endTime: "16:00", waitlist: true },
      ],
    },
  }],
  ["signup_account_link", {
    kind: "signup_account_link",
    recipient: { email: "camille@example.org" },
    data: { inviteUrl: "https://www.benevol.app/admin/accept-invite?token=tok-2", days: 7 },
  }],
  ["operator_alert", {
    kind: "operator_alert",
    recipient: { email: "ops@example.org" },
    data: { title: "benevol.app : plafond d'envoi atteint", message: "Le plafond org_per_minute est atteint.", url: "https://www.benevol.app/super-admin/organizations" },
  }],
  ["release_available", {
    kind: "release_available",
    recipient,
    data: {
      version: "2.1.0",
      currentVersion: "2.0.2",
      releaseUrl: "https://github.com/pvollenweider/benevoles/releases/tag/v2.1.0",
      upgradeDocsUrl: "https://github.com/pvollenweider/benevoles/blob/main/docs/deploiement.md",
    },
  }],
  ["addresses_to_verify_summary", {
    kind: "addresses_to_verify_summary",
    recipient,
    data: {
      count: 2,
      members: [{ name: "Julie Martin" }, { name: "Marc Dupont" }],
      membersUrl: "https://rhone.benevol.app/admin/members?verify=1",
    },
  }],
  ["address_to_verify_alert", {
    kind: "address_to_verify_alert",
    recipient,
    data: {
      members: [
        { name: "Julie Martin", phone: "079 555 01 23", eventTitle: "Marché de Noël", shiftName: "Stand de vente", when: "aujourd'hui, vendredi 27 novembre, de 14 h à 16 h", refusals: "Son adresse a refusé 3 emails depuis le 19 novembre, dont la confirmation d'inscription." },
        { name: "Marc Dupont", phone: null, eventTitle: "Marché de Noël", shiftName: "Buvette · Soir", when: "demain, samedi 28 novembre, de 18 h à 21 h 30", refusals: null },
      ],
      membersUrl: "https://rhone.benevol.app/admin/members?verify=1",
    },
  }],
  ["past_event_notice", {
    kind: "past_event_notice",
    recipient,
    data: {
      organizationName: tricky,
      firstBatchOn: "lundi 9 novembre 2026",
      events: [{ title: "Fête <du> village", ended: "1er juin 2023" }, { title: "Marché de Noël", ended: "20 décembre 2022" }],
      registrations: 214,
      membersOnlyOld: 12,
    },
  }],
  ["org_reactivation", {
    kind: "org_reactivation",
    recipient,
    data: {
      adminName: "Julie <Martin>",
      organizationName: tricky,
      reactivateUrl: "https://www.benevol.app/admin/reactivate/confirm?lien=abc",
      hours: 24,
    },
  }],
  ["org_inactivity_notice", {
    kind: "org_inactivity_notice",
    recipient,
    data: {
      step: "last",
      organizationName: tricky,
      lastActivity: "12 mars 2025",
      deactivationOn: "mardi 23 décembre 2026",
      keepUrl: "https://www.benevol.app/admin/keep?lien=abc",
      previousSentOn: "3 octobre 2026",
      previousDeactivationOn: "vendredi 18 décembre 2026",
    },
  }],
  ["org_inactivity_deactivated", {
    kind: "org_inactivity_deactivated",
    recipient,
    data: { organizationName: tricky, deactivatedOn: "15 août 2027" },
  }],
  ["replacement_call", {
    kind: "replacement_call",
    recipient,
    data: {
      volunteerName: "Julie", organizationName: tricky, eventTitle: "Festival du Rhône", note: "On compte sur toi <3",
      shift: { id: "s1", roleName: "Bar", label: "Bar soir", date: "2026-07-11", startTime: "22:00", endTime: "02:00" },
      place: "Grande scène", requiresApproval: false, placesFree: 1, callUrl: "https://app.example/remplacement/tok-1", callToken: "tok-1",
    },
  }],
  ["replacement_call (approval, no note)", {
    kind: "replacement_call",
    recipient,
    data: {
      volunteerName: "Julie", organizationName: "Asso", eventTitle: "Festival du Rhône",
      shift: { id: "s1", roleName: "Bar", label: "Bar", date: "2026-07-11", startTime: "18:00", endTime: "20:00" },
      requiresApproval: true, placesFree: 1, callUrl: "https://app.example/remplacement/tok-1", callToken: "tok-1",
    },
  }],
  ["replacement_call (approval, several places)", {
    kind: "replacement_call",
    recipient,
    data: {
      volunteerName: "Julie", organizationName: "Asso", eventTitle: "Festival du Rhône",
      shift: { id: "s1", roleName: "Bar", label: "Bar", date: "2026-07-11", startTime: "18:00", endTime: "20:00" },
      requiresApproval: true, placesFree: 2, callUrl: "https://app.example/remplacement/tok-1", callToken: "tok-1",
    },
  }],
  ["replacement_call (several places)", {
    kind: "replacement_call",
    recipient,
    data: {
      volunteerName: "Julie", organizationName: "Asso", eventTitle: "Festival du Rhône",
      shift: { id: "s1", roleName: "Bar", label: "Bar", date: "2026-07-11", startTime: "18:00", endTime: "20:00" },
      requiresApproval: false, placesFree: 2, callUrl: "https://app.example/remplacement/tok-1", callToken: "tok-1",
    },
  }],
  ["open_shifts", {
    kind: "open_shifts",
    recipient,
    data: {
      volunteerName: "Julie Martin",
      organizationName: tricky,
      eventTitle: "Festival du Rhône",
      note: "On compte sur toi <3",
      shifts: [
        { id: "s1", roleName: "Bar", label: "Bar soir", date: "2026-07-11", startTime: "22:00", endTime: "02:00", placesLeft: 2 },
        { id: "s2", roleName: "Accueil", label: "Accueil", date: "2026-07-12", startTime: "09:00", endTime: "12:30", placesLeft: 1 },
      ],
      signupUrl: "https://rhone.benevol.app/festival-2026?token=tok-1",
      declineUrl: "https://rhone.benevol.app/festival-2026?token=tok-1&decline=1",
      shiftDeclineUrls: { s1: "https://rhone.benevol.app/ne-peux-pas/invitation/tok-1/s1", s2: "https://rhone.benevol.app/ne-peux-pas/invitation/tok-1/s2" },
      orgSlug: "rhone",
    },
  }],
]

describe("render — snapshot of every notification kind", () => {
  it.each(cases)("%s", (_name, payload) => {
    const { subject, text, html } = render(payload)
    // One array element per line (split is lossless): readable diffs, and the trailing spaces
    // of the template indentation stay inside quotes, so the .snap file passes `git diff --check`.
    expect({ subject, text: text.split("\n"), html: html.split("\n") }).toMatchSnapshot()
  })

  it("covers every NotificationKind", () => {
    // Keep in sync with NotificationKind: the Record type fails to compile when a kind is added.
    const all: Record<NotificationKind, true> = {
      registration_confirmation: true,
      signup_email_confirmation: true,
      member_invite: true,
      reminder_j2: true,
      reminder_j1: true,
      reminder_dd: true,
      reminder_rule: true,
      manual_reminder: true,
      shift_modified: true,
      shift_cancelled: true,
      registration_cancelled: true,
      admin_notification: true,
      admin_invite: true,
      admin_welcome: true,
      front_desk_invite: true,
      password_reset: true,
      waitlist_confirmation: true,
      waitlist_offered: true,
      sector_leader_invite: true,
      sector_leader_new_signup: true,
      sector_leader_withdrawal: true,
      product_update: true,
      registration_link_resend: true,
      org_personal_link: true,
      org_personal_link_renewed: true,
      targeted_message: true,
      registration_requested: true,
      registration_refused: true,
      registration_removed: true,
    registration_withdrawn: true,
    registration_restored: true,
    registration_added_by_organizer: true,
      release_available: true,
      operator_alert: true,
      signup_confirmation: true,
      signup_account_link: true,
      space_approved: true,
      milestone_owner_reminder: true,
      minimum_alert: true,
      answers_changed: true,
      sector_leader_answers_changed: true,
      addresses_to_verify_summary: true,
      address_to_verify_alert: true,
      past_event_notice: true,
      org_reactivation: true,
      org_inactivity_notice: true,
      org_inactivity_deactivated: true,
      open_shifts: true,
      replacement_call: true,
      shift_swap_applied: true,
      shift_swap_ended: true,
      shift_swap_offered: true,
      shift_swap_approval_needed: true,
      availability_request: true,
      availability_changed: true,
      series_recap: true,
      series_confirm: true,
      absence_recorded: true,
      series_handover_offer: true,
      series_handover_done: true,
      series_handover_pending: true,
      series_handover_ended: true,
      series_handover_approval_needed: true,
    series_digest: true,
    }
    const covered = new Set(cases.map(([, p]) => p.kind))
    expect([...covered].sort()).toEqual(Object.keys(all).sort())
  })
})

// An activity (#2049): a course or a workshop has its own words in the emails that need them.
describe("render — the emails of an activity", () => {
  const all = (payload: NotificationPayload) => { const { subject, text, html } = render(payload); return `${subject}\n${text}\n${html}` }
  const WORDED = ["member_invite", "manual_reminder", "open_shifts", "registration_confirmation", "registration_refused", "registration_removed", "reminder_dd", "reminder_j1", "reminder_j2", "reminder_rule"]

  /** To the organisers and the leaders (#1981). */
  const TEAM_WORDED = ["address_to_verify_alert", "answers_changed", "availability_changed", "minimum_alert", "sector_leader_answers_changed", "sector_leader_invite", "sector_leader_new_signup", "sector_leader_withdrawal", "shift_swap_approval_needed"]
  const ALL_WORDED = [...WORDED, ...TEAM_WORDED]

  /** Files whose kind is only known at run time, and is never one of those. */
  const OTHER_KINDS: Record<string, string> = {
    "src/lib/org-link-send.ts": "the link to « Toutes mes inscriptions », about no event",
  }

  it("differ from volunteering for these kinds only", () => {
    const differs = cases.filter(([, payload]) => all(payload) !== all({ ...payload, eventKind: "activite" })).map(([, payload]) => payload.kind)
    expect([...new Set(differs)].sort()).toEqual([...ALL_WORDED].sort())
  })

  it("never speak of volunteering", () => {
    for (const [name, payload] of cases.filter(([, p]) => ALL_WORDED.includes(p.kind))) {
      expect(all({ ...payload, eventKind: "activite" }), name).not.toMatch(/bénévol|mission|(?<!\p{L})postes?(?!\p{L})|M E R C I|grosse bise|besoin de toi/iu)
      // « Il manque du monde » is for the organisers only.
      if (WORDED.includes(payload.kind)) expect(all({ ...payload, eventKind: "activite" }), name).not.toMatch(/du monde/iu)
    }
  })

  it("stay as they were for volunteering, and for an email queued before the kind existed", () => {
    for (const [name, payload] of cases) expect(all({ ...payload, eventKind: "benevolat" }), name).toBe(all(payload))
  })

  it("are always prepared with the kind of their event", () => {
    const missing: string[] = []
    let found = 0
    for (const file of globSync("src/**/*.{ts,tsx}").filter((f) => !/__tests__|__integration__/.test(f))) {
      const code = readFileSync(file, "utf8")
      if (!code.includes("recipient")) continue
      const source = ts.createSourceFile(file, code, ts.ScriptTarget.Latest, true)
      const visit = (node: ts.Node) => {
        if (ts.isObjectLiteralExpression(node)) {
          const named = new Map(node.properties.flatMap((p) => (p.name ? [[p.name.getText(source), p] as const] : [])))
          const kind = named.get("kind")
          if (kind && named.has("recipient") && named.has("data") && ts.isPropertyAssignment(kind)) {
            // A kind chosen at run time (`win.kind`, a constant) may be one of them.
            const value = ts.isAsExpression(kind.initializer) ? kind.initializer.expression : kind.initializer
            if (!ts.isStringLiteralLike(value) || ALL_WORDED.includes(value.text)) {
              found++
              if (!named.has("eventKind")) missing.push(`${file}:${source.getLineAndCharacterOfPosition(node.getStart(source)).line + 1}`)
            }
          }
        }
        ts.forEachChild(node, visit)
      }
      visit(source)
    }
    expect(found).toBeGreaterThan(8)
    expect(missing.filter((m) => !Object.keys(OTHER_KINDS).some((f) => m.startsWith(`${f}:`)))).toEqual([])
    // A file listed for nothing is taken off the list.
    expect(Object.keys(OTHER_KINDS).filter((f) => !missing.some((m) => m.startsWith(`${f}:`)))).toEqual([])
  })
})
