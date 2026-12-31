"use client"

// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { useTranslations } from "next-intl"
import { useEffect, useRef } from "react"
import Link from "next/link"
import { INVALID_KEEP_LINK } from "@/lib/org-keep"

/**
 * A « Conserver mon organisation » link that can't be used (#811), with the two ways left: sign in
 * (any change to the space is an answer too), or reactivate a space already deactivated. `focus`:
 * shown in place of the button, its heading takes the focus.
 */
export default function InvalidKeepLink({ focus = false }: { focus?: boolean }) {
  const t = useTranslations("keepSpace")
  const ref = useRef<HTMLHeadingElement>(null)
  useEffect(() => { if (focus) ref.current?.focus() }, [focus])
  return (
    <div className="space-y-3">
      <h2 ref={ref} tabIndex={-1} className="font-semibold text-gray-900 focus:outline-none">{t("expired")}</h2>
      <p className="text-sm text-gray-700">
        {t("keep.expiredText", { reason: INVALID_KEEP_LINK })}
      </p>
      <ul className="text-sm space-y-1">
        <li><Link href="/admin/login" className="text-blue-700 underline underline-offset-2">{t("signIn")}</Link></li>
        <li><Link href="/admin/reactivate" className="text-blue-700 underline underline-offset-2">{t("reactivate.open")}</Link></li>
      </ul>
    </div>
  )
}
