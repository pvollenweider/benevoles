// SPDX-FileCopyrightText: 2026 Les contributeurs de benevol.app
// SPDX-License-Identifier: AGPL-3.0-only

// `requestJson` in `src/lib/use-submit.ts` remains the existing submission helper used
// by forms/actions with its own per-call fallback; `apiFetch` provides a shared typed
// HTTP/JSON client with structured `ApiError` handling (`status`, `message`, `details`)
// that can gradually replace or complement direct `fetch` calls without breaking existing callers.

export interface ApiFetchOptions {
  /** Said when the answer has no sentence of its own. */
  fallback: string
}

export class ApiError extends Error {
  readonly status: number
  // Contains `payload.details` when present, or the full parsed JSON object payload otherwise
  // (for example when a caller reads fields like `problems` from a non-2xx JSON response).
  readonly details?: unknown

  constructor(message: string, status: number, details?: unknown) {
    super(message)
    this.name = "ApiError"
    this.status = status
    this.details = details
  }
}

function parseBodySafely(rawText: string): unknown {
  if (!rawText.trim()) return undefined
  try {
    return JSON.parse(rawText) as unknown
  } catch {
    return undefined
  }
}

export async function apiFetch<T = unknown>(
  input: RequestInfo | URL,
  init: RequestInit | undefined,
  options: ApiFetchOptions,
): Promise<T | undefined> {
  const res = await fetch(input, init)
  const parsed = parseBodySafely(await res.text())

  if (!res.ok) {
    const payload = parsed && typeof parsed === "object" ? (parsed as Record<string, unknown>) : undefined
    const fallbackMessage = options.fallback
    const apiMessage =
      typeof payload?.error === "string" && payload.error.trim() ? payload.error : fallbackMessage
    const details = payload ? ("details" in payload ? payload.details : payload) : undefined
    throw new ApiError(apiMessage, res.status, details)
  }

  return parsed as T | undefined
}
