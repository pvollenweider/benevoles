// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import ViewTexts from "@/i18n/ViewTexts"

// The page is a client component: its texts come from here.
export default function ResetPasswordLayout({ children }: { children: React.ReactNode }) {
  return <ViewTexts views={["passwordRules", "signIn"]}>{children}</ViewTexts>
}
