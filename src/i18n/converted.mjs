// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

/**
 * Files whose texts are all in the catalogue (#648): eslint.config.mjs refuses a text written in
 * them. Add a file here in the same change that converts it.
 */
export const CONVERTED_FILES = [
  "src/app/waitlist/**/*.tsx",
  "src/components/public/WaitlistOfferConfirm.tsx",
  "src/lib/notifications/templates/waitlist-offer.ts",
]

const MESSAGE = "This file's texts are in the catalogue: add this one to messages/fr and read it with t() (docs/textes-et-langues.md)."

/** A text between tags, a text attribute, or any string with a French letter or quote. */
export const NO_HARD_CODED_TEXT = [
  { selector: "JSXText[value=/\\p{L}/u]", message: MESSAGE },
  { selector: "JSXAttribute[name.name=/^(title|alt|placeholder|label|aria-label|aria-description|aria-roledescription|aria-valuetext)$/] > Literal[value=/\\p{L}/u]", message: MESSAGE },
  { selector: "Literal[value=/[àâçéèêëîïôûùüœÀÂÇÉÈÊËÎÏÔÛÙÜŒ’«»]/]", message: MESSAGE },
  { selector: "TemplateElement[value.raw=/[àâçéèêëîïôûùüœÀÂÇÉÈÊËÎÏÔÛÙÜŒ’«»]/]", message: MESSAGE },
]
