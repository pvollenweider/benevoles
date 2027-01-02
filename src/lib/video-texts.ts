// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { viewTexts } from "@/i18n/spoken-texts"
import videosEn from "../../messages/en/site/site-videos.json"
import videosFr from "../../messages/fr/site/site-videos.json"

/** The words of the video library and of a video's page (#1981), in the language of the page. */
export const siteVideos = viewTexts("siteVideos", { fr: videosFr, en: videosEn })
