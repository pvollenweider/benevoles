// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { assertDisposableDatabase } from "@/lib/disposable-database"

// Runs before every integration file (vitest.integration.config.mts, #1874). The files create and
// delete rows, some platform-wide: never against a database that is not disposable. In CI a
// missing DATABASE_URL fails instead of skipping every file and passing green.
if (process.env.DATABASE_URL) {
  assertDisposableDatabase("Integration tests")
} else if (process.env.CI) {
  throw new Error("Integration tests refused: DATABASE_URL is not set in CI, every file would be skipped")
}
