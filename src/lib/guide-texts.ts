// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { viewTexts } from "@/i18n/spoken-texts"
import english from "../../messages/en/site/site-guides.json"
import french from "../../messages/fr/site/site-guides.json"

/** The words around the guides (#1981): their index, menu, filter and links, in the language of the page. */
export const siteGuides = viewTexts("siteGuides", { fr: french, en: english })
