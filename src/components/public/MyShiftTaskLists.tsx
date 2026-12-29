"use client"

// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { useLocale, useTranslations } from "next-intl"
import { frenchLang } from "@/i18n/locales"
import ShiftTaskLists from "@/components/ShiftTaskLists"

/** « Tâches de mes créneaux » (#1928) on the personal page: the lists shared with « Jour J », in the volunteer's words. */
export default function MyShiftTaskLists(props: { url: string; timeZone: string; refreshKey?: number }) {
  const t = useTranslations("myPage.tasks")
  return (
    <ShiftTaskLists
      {...props}
      voice="mine"
      ownLang={frenchLang(useLocale())}
      texts={{
        title: t("title"),
        intro: t("intro"),
        opens: (time) => t.rich("opens", { time: () => time }),
        saved: t("saved"),
        failed: (task, wanted, reason) => t(wanted ? "failed.tick" : "failed.untick", { task, reason: reason ?? t("retry") }),
      }}
    />
  )
}
