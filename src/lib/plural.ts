// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

export function pluralSuffix(count: number): string {
  return count > 1 ? "s" : ""
}
