// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { inLanguage } from "@/i18n/language-scope"
import { videoLibraryCard } from "@/lib/video-library-card"

// A route handler, like /og-image.png, not the opengraph-image file convention: that one would also
// apply to every /videos/<ID>, whose own preview is the video's poster. Built once per deployment from
// the committed catalogue; its path ends in .png, which no video id can contain.
export const dynamic = "force-static"

export const GET = () => inLanguage("fr", videoLibraryCard)
