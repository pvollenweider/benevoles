// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { cache } from "react"
import { auth } from "@/auth"

/**
 * The session of the request being rendered, read once (#1842). Each `auth()` revalidates the
 * admin against the database (account, organisation, revoked sessions: see refreshAdminToken), and
 * an admin event page asked for it four times or more (admin layout, the event layout's metadata
 * and render, the page's guard). React's `cache` keeps one answer per server render; outside a
 * render (a route handler) it does not memoise, so every API call still reads the session afresh.
 */
export const requestSession = cache(() => auth())
