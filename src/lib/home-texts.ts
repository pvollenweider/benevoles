// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { viewTexts } from "@/i18n/spoken-texts"
import homeEn from "../../messages/en/site/site-home.json"
import homeFr from "../../messages/fr/site/site-home.json"

/** The home page's texts (#1981), in the language of the page: apart, as no other page needs them. */
export const siteHome = viewTexts("siteHome", { fr: homeFr, en: homeEn })
