// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import type { Metadata } from "next"

// The page of a handover link (#1923) is a client component: its default title comes from here,
// the page sets its own per state. A personal link is never indexed.
export const metadata: Metadata = {
  title: "Proposition de reprise",
  robots: { index: false },
}

export default function HandoverLayout({ children }: { children: React.ReactNode }) {
  return children
}
