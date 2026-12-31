// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

export default function StatusBadge({ status }: { status: string }) {
  const t = useTranslations("statusBadge")
  const map: Record<string, { label: string; className: string }> = {
    draft: { label: t("draft"), className: "bg-gray-100 text-gray-600" },
    published: { label: t("published"), className: "bg-green-100 text-green-700" },
    archived: { label: t("archived"), className: "bg-yellow-100 text-yellow-700" },
    open: { label: t("open"), className: "bg-green-100 text-green-700" },
    full: { label: t("full"), className: "bg-blue-100 text-blue-700" },
    closed: { label: t("closed"), className: "bg-gray-100 text-gray-600" },
    cancelled: { label: t("cancelled"), className: "bg-red-100 text-red-700" },
    waiting: { label: t("waiting"), className: "bg-amber-100 text-amber-800" },
    offered: { label: t("offered"), className: "bg-purple-100 text-purple-800" },
    requested: { label: t("requested"), className: "bg-amber-100 text-amber-900" },
    unconfirmed: { label: t("unconfirmed"), className: "bg-amber-100 text-amber-800" },
    refused: { label: t("refused"), className: "bg-gray-100 text-gray-700" },
  }

  const config = map[status] ?? { label: status, className: "bg-gray-100 text-gray-600" }

  return (
    <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium ${config.className}`}>
      {config.label}
    </span>
  )
}import { useTranslations } from "next-intl"

