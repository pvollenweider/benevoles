// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import type { Metadata } from "next"
import { getTranslations } from "next-intl/server"
import ViewTexts from "@/i18n/ViewTexts"

// The activation page is a client component: its title comes from here, as for the login page
// (#1099, #1142). Without it the browser tab shows only the site name.
export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("signIn"))("invite.pageTitle") }
}

export default function AcceptInviteLayout({ children }: { children: React.ReactNode }) {
  return <ViewTexts views={["passwordRules", "signIn"]}>{children}</ViewTexts>
}
