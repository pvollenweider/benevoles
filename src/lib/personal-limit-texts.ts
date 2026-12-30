// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import type { useTranslations } from "next-intl"
import { fmtDuration } from "./signup-recap"
import type { LimitReason } from "./workload-policy"

type LimitTexts = ReturnType<typeof useTranslations<"myPage.limits">>

/** Why a limit typed in « Mes limites » is refused (#648); null for a reason this page does not know. */
export function limitProblemText(r: LimitReason | undefined, t: LimitTexts): string | null {
  switch (r?.code) {
    case "range":
      return t("problem.range", { field: t(`field.${r.limit}`), min: fmtDuration(r.min), max: fmtDuration(r.max) })
    case "looser":
      return t("problem.looser", { field: t(`field.${r.limit}`), event: fmtDuration(r.event) })
    case "unknown":
    case "none":
    case "continuousOverDaily":
      return t(`problem.${r.code}`)
    default:
      return null
  }
}
