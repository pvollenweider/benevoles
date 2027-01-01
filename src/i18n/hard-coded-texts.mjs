// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

/**
 * Every source file takes its texts from the catalogue (#1981): eslint.config.mjs refuses a text
 * written anywhere else in src/. These files still hold some, or keep them for good. Never add a file
 * to the first list: put its texts in messages/fr. A file whose texts have moved leaves its
 * list in the same change; a test checks it.
 */
export const TEXTS_IN_CODE = {
  /** The public site, its documentation, videos and sign-up: to convert later. */
  publicSite: [
    "src/app/chiffres/page.tsx",
    "src/app/continuite-du-service/page.tsx",
    "src/app/doc/DocSideMenu.tsx",
    "src/app/doc/RoleGuide.tsx",
    "src/app/doc/[slug]/page.tsx",
    "src/app/doc/benevole/page.tsx",
    "src/app/doc/page.tsx",
    "src/app/fonctionnalites/toutes/page.tsx",
    "src/app/layout.tsx",
    "src/app/legal/exploitant/page.tsx",
    "src/app/legal/privacy/page.tsx",
    "src/app/legal/terms/page.tsx",
    "src/app/product-updates/unsubscribe/page.tsx",
    "src/app/product-updates/unsubscribed/page.tsx",
    "src/app/videos/[id]/page.tsx",
    "src/app/videos/og-image.png/route.tsx",
    "src/app/videos/page.tsx",
    "src/components/PublicFooter.tsx",
    "src/components/public/Blog.tsx",
    "src/components/public/CatalogueExplorer.tsx",
    "src/components/public/CitationBlock.tsx",
    "src/components/public/DocUnitFilterList.tsx",
    "src/components/public/DocUnitIndex.tsx",
    "src/components/public/FreshnessNote.tsx",
    "src/components/public/ReleaseNotes.tsx",
    "src/components/public/ReleaseVersionPicker.tsx",
    "src/components/public/Ressources.tsx",
    "src/components/public/signup/SignupForm.tsx",
    "src/components/videos/DocVideoInline.tsx",
    "src/components/videos/VideoFeedback.tsx",
    "src/components/videos/VideoGallery.tsx",
    "src/components/videos/VideoPlayer.tsx",
    "src/lib/blog.ts",
    "src/lib/changelog.ts",
    "src/lib/doc-faq.ts",
    "src/lib/doc-navigation.ts",
    "src/lib/doc-pages.ts",
    "src/lib/doc-search.ts",
    "src/lib/doc-units.ts",
    "src/lib/doc-video-references.ts",
    "src/lib/feature-catalogue-view.ts",
    "src/lib/feature-catalogue.ts",
    "src/lib/freshness.ts",
    "src/lib/llms-txt.ts",
    "src/lib/public-content.ts",
    "src/lib/public-figures.ts",
    "src/lib/ressources.ts",
    "src/lib/retention.ts",
    "src/lib/signup-source.ts",
    "src/lib/signup-welcome.ts",
    "src/lib/signup.ts",
    "src/lib/video-catalog-schema.ts",
    "src/lib/video-catalog.ts",
    "src/lib/video-feedback.ts",
    "src/lib/video-seo.ts",
  ],
  /** For good: assistants' connector, server logs, values stored or read in a file, code and typography. */
  onPurpose: [
    "src/app/api/admin/events/[id]/export/pdf/route.ts",
    "src/app/api/admin/events/[id]/pages/[pageId]/route.ts",
    "src/app/api/admin/members/[id]/route.ts",
    "src/app/api/cron/heartbeat/route.ts",
    "src/app/api/mcp/docs/route.ts",
    "src/app/api/mcp/route.ts",
    "src/components/HydrationNotice.tsx",
    "src/components/LanguageSwitch.tsx",
    "src/i18n/language-choice.ts",
    "src/instrumentation.ts",
    "src/lib/admin-bootstrap.ts",
    "src/lib/assign-on-request.ts",
    "src/lib/attendance-state.ts",
    "src/lib/attendance.ts",
    "src/lib/auto-merge-gate.ts",
    "src/lib/bounce-mailbox-config.ts",
    "src/lib/csv-import.ts",
    "src/lib/delivery-counters.ts",
    "src/lib/disposable-database.ts",
    "src/lib/env.ts",
    "src/lib/event-page-markdown.ts",
    "src/lib/french-spacing.ts",
    "src/lib/help-links.ts",
    "src/lib/ics.ts",
    "src/lib/markdown.ts",
    "src/lib/mcp-change-apply.ts",
    "src/lib/mcp-change-propose.ts",
    "src/lib/mcp-message-drafts.ts",
    "src/lib/mcp-organiser-server.ts",
    "src/lib/mcp-organiser-tools.ts",
    "src/lib/mcp-public-server.ts",
    "src/lib/mcp-public.ts",
    "src/lib/mcp-review-links.ts",
    "src/lib/member-erasure.ts",
    "src/lib/member-inventory.ts",
    "src/lib/message-template-category.ts",
    "src/lib/message-template.ts",
    "src/lib/notifications/channels/email.ts",
    "src/lib/notifications/outbox.ts",
    "src/lib/operator-activity-data.ts",
    "src/lib/org-inactivity-clear.ts",
    "src/lib/org-inactivity-steps.ts",
    "src/lib/print-sheets.ts",
    "src/lib/registration-restore-action.ts",
    "src/lib/seed-credentials.ts",
    "src/lib/volunteer-charter.ts",
  ],
}

const MESSAGE = "Texts come from the catalogue: add this one to messages/fr and read it with t() (docs/textes-et-langues.md)."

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
