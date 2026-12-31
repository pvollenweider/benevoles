"use client"

// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { useTranslations } from "next-intl"
import DialogShell, { type DialogShellProps } from "@/components/DialogShell"

/** The dialog of the organisers' screens: « Fermer » comes from the texts every one of them has. */
export default function ModalShell(props: Omit<DialogShellProps, "closeLabel">) {
  const t = useTranslations("organiserCommon")
  return <DialogShell closeLabel={t("close")} {...props} />
}
