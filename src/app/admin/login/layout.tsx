// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import type { Metadata } from "next"
import { getTranslations } from "next-intl/server"
import ViewTexts from "@/i18n/ViewTexts"

// The login page is a client component: its title comes from here, the name of the footer link
// that leads to it (#1099).
export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("signIn"))("login.title") }
}

export default function LoginLayout({ children }: { children: React.ReactNode }) {
  return <ViewTexts views={["signIn"]}>{children}</ViewTexts>
}
