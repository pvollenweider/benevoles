// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { NextResponse } from "next/server"

// Kubernetes liveness probe (k8s/deployment.yaml, #1870): the server process answers, nothing
// more. It never reads the database: restarting the app cannot bring a stopped database back, and
// restarting every pod during a database outage only lengthens it. The database check stays on
// the readiness probe (/api/health/ready), which takes a pod out of the service instead.
export async function GET() {
  return NextResponse.json({ ok: true }, { headers: { "Cache-Control": "no-store" } })
}
