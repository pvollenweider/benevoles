// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import type { Metadata } from "next"
import { getTranslations } from "next-intl/server"
import ViewTexts from "@/i18n/ViewTexts"

// The request page is a client component: its title comes from here (#811).
export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("signIn"))("reactivate.title"), robots: { index: false } }
}

export default function ReactivateLayout({ children }: { children: React.ReactNode }) {
  return <ViewTexts views={["signIn"]}>{children}</ViewTexts>
}
