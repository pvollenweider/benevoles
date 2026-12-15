// SPDX-FileCopyrightText: 2026 Les contributeurs de benevol.app
// SPDX-License-Identifier: AGPL-3.0-only

import { afterEach, describe, expect, it, vi } from "vitest"
import { apiFetch } from "../api-client"
import { GENERIC_ERROR } from "../use-submit"

afterEach(() => {
  vi.restoreAllMocks()
})

function mockResponse(body: string, init: ResponseInit = {}): Response {
  return new Response(body, { status: 200, ...init })
}

describe("apiFetch", () => {
  it("returns parsed JSON for a normal response", async () => {
    const fetchMock = vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(mockResponse("{\"id\":42,\"ok\":true}"))
    const data = await apiFetch<{ id: number; ok: boolean }>("/api/test")
    expect(data).toEqual({ id: 42, ok: true })
    expect(fetchMock).toHaveBeenCalledWith("/api/test", undefined)
  })

  it("tolerates an empty 200 response body", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(mockResponse("", { status: 200 }))
    const data = await apiFetch("/api/empty")
    expect(data).toBeUndefined()
  })

  it("tolerates a non-JSON response body", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(mockResponse("OK", { status: 200 }))
    const data = await apiFetch("/api/plain")
    expect(data).toBeUndefined()
  })

  it("throws ApiError with status, error message, and details on non-2xx", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      mockResponse(JSON.stringify({ error: "Données invalides.", details: { field: "email" } }), { status: 400 }),
    )
    await expect(apiFetch("/api/fail")).rejects.toMatchObject({
      name: "ApiError",
      message: "Données invalides.",
      status: 400,
      details: { field: "email" },
    })
  })

  it("uses caller fallback when non-2xx body has no error string", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(mockResponse("not-json", { status: 500 }))
    await expect(
      apiFetch("/api/boom", undefined, { fallback: "Horaires non enregistrés." }),
    ).rejects.toMatchObject({
      name: "ApiError",
      message: "Horaires non enregistrés.",
      status: 500,
    })
  })

  it("falls back to GENERIC_ERROR when non-2xx has empty body and no fallback option", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(mockResponse("", { status: 502 }))
    await expect(apiFetch("/api/empty-error")).rejects.toMatchObject({
      name: "ApiError",
      message: GENERIC_ERROR,
      status: 502,
    })
  })
})
