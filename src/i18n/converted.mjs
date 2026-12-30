// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

/**
 * Files whose texts are all in the catalogue (#648): eslint.config.mjs refuses a text written in
 * them. Add a file here in the same change that converts it.
 */
export const CONVERTED_FILES = [
  "src/app/confirmation/**/*.tsx",
  "src/app/disponibilites/**/*.{ts,tsx}",
  "src/app/mes-inscriptions/\\[token\\]/page.tsx",
  "src/app/my/**/*.tsx",
  "src/app/ne-peux-pas/**/*.tsx",
  "src/app/remplacement/**/*.tsx",
  "src/app/waitlist/**/*.tsx",
  "src/app/\\[eventSlug\\]/success/*.tsx",
  "src/components/AvailabilityEditor.tsx",
  "src/components/AvailabilityForm.tsx",
  "src/components/DayTimeline.tsx",
  "src/components/EmergencyNote.tsx",
  "src/components/LinkRequestForm.tsx",
  "src/components/MapLink.tsx",
  "src/components/OrgPageFooter.tsx",
  "src/components/PersonalLinkPanel.tsx",
  "src/components/PhoneLink.tsx",
  "src/components/PushSubscribeButton.tsx",
  "src/components/ShiftDayList.tsx",
  "src/components/ShiftInfoList.tsx",
  "src/components/public/AllRegistrationsLinkCard.tsx",
  "src/components/public/CalendarSubscribeCard.tsx",
  "src/components/public/EmailLinkPage.tsx",
  "src/components/public/LinkNotWorking.tsx",
  "src/components/public/MissionBriefCard.tsx",
  "src/components/public/MonthPicker.tsx",
  "src/components/public/MyAnswersCard.tsx",
  "src/components/public/MySeriesCard.tsx",
  "src/components/public/MyShiftTaskLists.tsx",
  "src/components/public/MyWorkloadCard.tsx",
  "src/components/public/MyWorkloadLimits.tsx",
  "src/components/public/DeclineInvite.tsx",
  "src/components/public/OrgUnavailableNotice.tsx",
  "src/components/public/ReplacementCallPage.tsx",
  "src/components/public/ReplacementPoolCard.tsx",
  "src/components/public/RosterName.tsx",
  "src/components/public/RosterVisibilityChoice.tsx",
  "src/components/public/AbsenceSection.tsx",
  "src/components/public/OrgPersonalPage.tsx",
  "src/components/public/SeriesHandoverBlock.tsx",
  "src/components/public/SeriesOfferPanel.tsx",
  "src/components/public/SeriesPanel.tsx",
  "src/components/public/SeriesStop.tsx",
  "src/components/public/ShiftDeclineConfirm.tsx",
  "src/components/public/ShiftRosterCard.tsx",
  "src/components/public/ShiftRow.tsx",
  "src/components/public/ShiftSwapsCard.tsx",
  "src/components/public/SignupEmailConfirmation.tsx",
  "src/components/public/SignupQuestions.tsx",
  "src/components/public/SignupRecap.tsx",
  "src/components/public/SignupSeriesOption.tsx",
  "src/components/public/TeamNotesCard.tsx",
  "src/components/public/TooManyAttemptsNotice.tsx",
  "src/components/public/WaitlistOfferConfirm.tsx",
  "src/components/public/WithdrawDialog.tsx",
  "src/components/public/WithdrawMessageField.tsx",
  "src/lib/event-page-texts.ts",
  "src/lib/frise-keyboard.ts",
  "src/lib/absence-texts.ts",
  "src/lib/signup-absence-texts.ts",
  "src/lib/rhythm-texts.ts",
  "src/lib/workload-texts.ts",
  "src/lib/personal-limit-texts.ts",
  "src/lib/notifications/templates/absence.ts",
  "src/lib/notifications/templates/targeted-message.ts",
  "src/lib/notifications/templates/availability.ts",
  "src/lib/notifications/templates/member-invite.ts",
  "src/lib/notifications/templates/open-shifts.ts",
  "src/lib/notifications/templates/org-link.ts",
  "src/lib/notifications/templates/registration.ts",
  "src/lib/notifications/templates/reminders.ts",
  "src/lib/notifications/templates/replacement-call.ts",
  "src/lib/notifications/templates/series.ts",
  "src/lib/notifications/templates/series-handover.ts",
  "src/lib/notifications/templates/shift-swaps.ts",
  "src/lib/notifications/templates/texts.ts",
  "src/lib/notifications/templates/waitlist.ts",
  "src/lib/notifications/templates/waitlist-offer.ts",
  "src/lib/public-timeline.ts",
  "src/lib/registration-state-texts.ts",
  "src/lib/series-arrival.ts",
  "src/lib/series-texts.ts",
  "src/lib/shift-details.ts",
  "src/lib/shift-roster-sentence.ts",
  "src/lib/signup-error-texts.ts",
  "src/lib/signup-form-texts.ts",
  "src/lib/withdraw-texts.ts",
]

const MESSAGE = "This file's texts are in the catalogue: add this one to messages/fr and read it with t() (docs/textes-et-langues.md)."

const LETTER = "/\\p{L}/u"
const FRENCH = "/[àâçéèêëîïôûùüœÀÂÇÉÈÊËÎÏÔÛÙÜŒ’«»]/"
const TEXT_ATTRIBUTE = "JSXAttribute[name.name=/^(title|alt|placeholder|label|aria-label|aria-description|aria-roledescription|aria-valuetext)$/]"

/** Where a string is shown as is: between tags or in a text attribute, alone or chosen by a condition. */
const SHOWN = [":matches(JSXElement, JSXFragment) > JSXExpressionContainer", `${TEXT_ATTRIBUTE} > JSXExpressionContainer`]
  .flatMap((at) => [at, `${at} > ConditionalExpression`, `${at} > LogicalExpression`])

/** A text on the page, a text attribute, or any string with a French letter or quote. */
export const NO_HARD_CODED_TEXT = [
  `JSXText[value=${LETTER}]`,
  `${TEXT_ATTRIBUTE} > Literal[value=${LETTER}]`,
  ...SHOWN.flatMap((at) => [`${at} > Literal[value=${LETTER}]:not([value=${FRENCH}])`, `${at} > TemplateLiteral > TemplateElement[value.raw=${LETTER}]:not([value.raw=${FRENCH}])`]),
  `Literal[value=${FRENCH}]:not(${TEXT_ATTRIBUTE} > Literal)`,
  `TemplateElement[value.raw=${FRENCH}]`,
].map((selector) => ({ selector, message: MESSAGE }))
