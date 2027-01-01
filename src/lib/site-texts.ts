// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { currentLocale, isFrench } from "@/i18n/current"
import { viewTexts } from "@/i18n/spoken-texts"
import { siteHref } from "@/i18n/site-paths"
import frameEn from "../../messages/en/site/site-frame.json"
import requestEn from "../../messages/en/site/site-request.json"
import frameFr from "../../messages/fr/site/site-frame.json"
import requestFr from "../../messages/fr/site/site-request.json"

/** The public site's short texts (#1981), in the language of the page, on the server and in the browser. */
export const siteFrame = viewTexts("siteFrame", { fr: frameFr, en: frameEn })
export const siteRequest = viewTexts("siteRequest", { fr: requestFr, en: requestEn })

/** A link to a page of the site, written with its French address, in the language of the page. */
export const localHref = (href: string): string => siteHref(href, currentLocale())

/** The route of a form of the site: one address for both languages, told which one to answer in. */
export const formRoute = (route: string): string => (isFrench() ? route : `${route}?lang=${currentLocale()}`)
