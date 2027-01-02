// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { viewTexts } from "@/i18n/spoken-texts"
import english from "../../messages/en/site/video-player.json"
import french from "../../messages/fr/site/video-player.json"

/** The words around a video (#1981), on its page, in a guide and on the home: apart from the library's, which those pages do not load. */
export const videoPlayerTexts = viewTexts("videoPlayer", { fr: french, en: english })
