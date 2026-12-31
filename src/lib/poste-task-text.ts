// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import type { useTranslations } from "next-intl"
import { POSTE_TASK_LABEL_MAX, POSTE_TASKS_MAX, type TaskListProblem } from "./poste-tasks"

/** What to correct in a poste's list of tasks (view `posteSettings`), for the form and the server. */
export const taskListProblemText = (t: ReturnType<typeof useTranslations<"posteSettings">>, p: TaskListProblem): string =>
  t(`tasks.problems.${p.code}`, { max: p.code === "tooMany" ? POSTE_TASKS_MAX : POSTE_TASK_LABEL_MAX, label: p.label })
