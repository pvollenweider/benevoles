// SPDX-FileCopyrightText: 2026 Les contributeurs de benevol.app
// SPDX-License-Identifier: AGPL-3.0-only

import { GENERIC_ERROR } from "./use-submit"

export class ApiError extends Error {
  readonly status: number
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

export async function apiFetch<T = unknown>(input: RequestInfo | URL, init?: RequestInit): Promise<T> {
  const res = await fetch(input, init)
  let parsed: unknown
  if (typeof res.text === "function") {
    parsed = parseBodySafely(await res.text())
  } else if (typeof res.json === "function") {
    parsed = await res.json().catch(() => undefined)
  }

  if (!res.ok) {
    const payload = parsed && typeof parsed === "object" ? (parsed as Record<string, unknown>) : undefined
    const apiMessage =
      typeof payload?.error === "string" && payload.error.trim() ? payload.error : GENERIC_ERROR
    const details = payload ? ("details" in payload ? payload.details : payload) : undefined
    throw new ApiError(apiMessage, res.status, details)
  }

  return parsed as T
}
