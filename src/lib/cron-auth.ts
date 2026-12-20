// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { safeEqual } from "./safe-equal"

/** The loopback names a local development server answers on, with or without a port. */
const LOOPBACK_HOST = /^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/

/**
 * Whether a call to a scheduled task (/api/cron/*) is allowed: `Authorization: Bearer
 * <CRON_SECRET>`, compared in constant time (#1048). Without a configured secret, refused
 * everywhere but the development server (`next dev`), and there only for a loopback host, so a
 * manual run stays easy. The `Host` header is the caller's to choose, so it is never trusted on
 * anything else: a test or staging build left without a secret refuses, and a name that merely
 * starts like one (« localhost.example.org ») is not a loopback host.
 */
export function isCronAuthorized(req: Request, secret: string | undefined, nodeEnv: string | undefined = process.env.NODE_ENV): boolean {
  if (secret) return safeEqual(req.headers.get("authorization"), `Bearer ${secret}`)
  if (nodeEnv !== "development") return false
  return LOOPBACK_HOST.test(req.headers.get("host") ?? "")
}
