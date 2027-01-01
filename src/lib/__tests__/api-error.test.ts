import { describe, it, expect } from "vitest"
import { z } from "zod"
import { invalidFieldsMessage, validationError, notFoundResponse, tooManyRequestsResponse } from "../api-error"

const schema = z.object({ email: z.string().email(), phone: z.string().min(3), nested: z.object({ a: z.number() }) })
const error = schema.safeParse({ email: "x", phone: "1", nested: { a: "no" } }).error!

describe("API error format (#320)", () => {
  it("names the invalid fields in French", () => {
    expect(invalidFieldsMessage(error)).toBe("Données invalides (email, phone, nested.a).")
  })

  it("validationError: 400 with a string `error` and field details", async () => {
    const res = validationError(error)
    expect(res.status).toBe(400)
    const body = await res.json()
    expect(typeof body.error).toBe("string")
    expect(body.details.fieldErrors).toHaveProperty("email")
  })

  it("can surface the schema's own (French) message instead", async () => {
    const custom = z.object({ t: z.string().regex(/^\d\d:\d\d$/, "Heure invalide (HH:MM).") }).safeParse({ t: "x" }).error!
    expect((await validationError(custom, { useIssueMessage: true }).json()).error).toBe("Heure invalide (HH:MM).")
  })
})

describe("notFoundResponse", () => {
  it("returns 404 with default message 'Non trouvé'", async () => {
    const res = notFoundResponse()
    expect(res.status).toBe(404)
    expect(await res.json()).toEqual({ error: "Non trouvé" })
  })

  it("returns 404 with custom message", async () => {
    const res = notFoundResponse("Événement introuvable")
    expect(res.status).toBe(404)
    expect(await res.json()).toEqual({ error: "Événement introuvable" })
  })
})

describe("tooManyRequestsResponse", () => {
  it("returns 429 with 'Trop de tentatives.'", async () => {
    const res = tooManyRequestsResponse()
    expect(res.status).toBe(429)
    expect(await res.json()).toEqual({ error: "Trop de tentatives." })
  })

  it("returns 429 with a custom message", async () => {
    const res = tooManyRequestsResponse("Trop de tentatives. Réessayez plus tard.")
    expect(res.status).toBe(429)
    expect(await res.json()).toEqual({ error: "Trop de tentatives. Réessayez plus tard." })
  })

  it("returns 429 with custom headers", async () => {
    const res = tooManyRequestsResponse("Trop de tentatives. Réessayez plus tard.", { headers: { "Retry-After": "60" } })
    expect(res.status).toBe(429)
    expect(res.headers.get("Retry-After")).toBe("60")
    expect(await res.json()).toEqual({ error: "Trop de tentatives. Réessayez plus tard." })
  })
})
