"use client"

// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { useTranslations } from "next-intl"
import DocMoreLink from "@/components/DocMoreLink"

/** « En savoir plus » about one topic, on the organisers' screens: the topic is read, not shown. */
export default function DocTopicLink({ href, about }: { href: string; about: string }) {
  const t = useTranslations("organiserCommon")
  return <DocMoreLink href={href}>{t.rich("docMore", { about, span: (chunks) => <span className="sr-only">{chunks}</span> })}</DocMoreLink>
}
