// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { isHostedService } from "@/lib/site"
import LoginForm from "./LoginForm"

// The hosted service is told from the environment of the running server, not of the build (#1671).
export const dynamic = "force-dynamic"

// The form is a client component (LoginForm): this thin server page reads the environment for it.
export default function LoginPage() {
  return <LoginForm showSignupLink={isHostedService()} />
}
