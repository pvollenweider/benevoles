// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import ContentShell from "@/components/public/ContentShell"
import { CONTENT_VIEWPORT } from "@/lib/seo-metadata"

export const viewport = CONTENT_VIEWPORT

// The blog (#944) in the site header and footer; each page draws its own <main> (layout="doc"): the
// index is wide, a post keeps the prose recipe and its reading column (src/components/public/Blog.tsx).
export default function BlogLayout({ children }: { children: React.ReactNode }) {
  return <ContentShell layout="doc">{children}</ContentShell>
}
