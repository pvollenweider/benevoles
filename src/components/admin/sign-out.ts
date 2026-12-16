// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { signOut } from "next-auth/react"

let pending: Promise<void> | null = null

/**
 * « Se déconnecter » of the admin, one definition: the user menu of the top bar and the
 * front-desk landing page (#1142) both call it. next-auth ends the session on the server too
 * (events.signOut in src/auth.ts, revokeSession), then opens the login page.
 *
 * One sign-out at a time: a second click while the first is under way gets the same promise,
 * instead of a second request pair that the page change cuts off (Safari then reports an
 * unhandled « Load failed », Sentry 168462385). Once it ends, well or not, the next click starts a
 * new one; it is never an unhandled rejection.
 */
export function signOutOfAdmin(): Promise<void> {
  // Promise.resolve: whatever signOut gives back (a stub may give nothing) is awaited the same way.
  pending ??= Promise.resolve(signOut({ callbackUrl: "/admin/login" })).then(
    () => undefined,
    () => undefined,
  ).finally(() => {
    pending = null
  })
  return pending
}

/** Tests only: forget a sign-out under way. */
export function resetSignOutForTests(): void {
  pending = null
}
