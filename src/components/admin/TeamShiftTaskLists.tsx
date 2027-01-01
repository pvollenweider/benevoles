"use client"

// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { useTranslations } from "next-intl"
import ShiftTaskLists from "@/components/ShiftTaskLists"

/** « Tâches des équipes » (#1928) on « Jour J », for the organisers and the front desk. */
export default function TeamShiftTaskLists(props: { url: string; timeZone: string; onForbidden?: () => void }) {
  const t = useTranslations("dayOf.tasks")
  return (
    <ShiftTaskLists
      {...props}
      voice="team"
      texts={{
        title: t("title"),
        intro: t("intro"),
        moment: t,
        hours: (values) => t("hours", values),
        opens: (time) => t.rich("opens", { time: () => time }),
        saved: t("saved"),
        failed: (task, wanted, reason) => t(wanted ? "failed.tick" : "failed.untick", { task, reason: reason ?? t("retry") }),
        team: {
          refresh: t("refresh"),
          refreshed: t("refreshed"),
          refreshFailed: t("refreshFailed"),
          allTicked: t("allTicked"),
          unticked: (left, count) => t("unticked", { left: String(left), count: String(count) }),
          earlier: (count) => t("earlier", { count }),
        },
      }}
    />
  )
}
