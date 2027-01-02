// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import type { siteViews as frenchViews } from "../site"
import siteFrame from "../../../../messages/en/site/site-frame.json"
import siteGuides from "../../../../messages/en/site/site-guides.json"
import siteHome from "../../../../messages/en/site/site-home.json"
import siteRequest from "../../../../messages/en/site/site-request.json"

/** The views of messages/en/site/, one file each: the public site. Its long texts are in content/en/. */
export const siteViews: typeof frenchViews = { siteFrame, siteGuides, siteHome, siteRequest }
