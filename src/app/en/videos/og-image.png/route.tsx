// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { inLanguage } from "@/i18n/language-scope"
import { videoLibraryCard } from "@/lib/video-library-card"

export const dynamic = "force-static"

export const GET = () => inLanguage("en", videoLibraryCard)
