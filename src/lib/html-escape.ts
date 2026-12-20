// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

/**
 * Text placed in HTML, in a text node or a double-quoted attribute: the one escape of the code base
 * (#1892), used by the emails, the Markdown renderer, the maintenance page and the documentation's
 * video cards. Every attribute written by hand here is double-quoted, so `'` needs no escape; an
 * attribute in single quotes would have to escape it too.
 */
export function escapeHtml(text: string): string {
  return text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;")
}
