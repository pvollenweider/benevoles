import { describe, it, expect } from "vitest"
import { z } from "zod"
import { MARKDOWN_TEXT_MAX, TOO_LONG_MESSAGE } from "../text-limits"
import { tooLong } from "../text-limit-answer"
import { cappedText } from "../text-limits-schema"
import { validationError } from "../api-error"

describe("text limits", () => {
  it("writes the cap in French, with a thousands separator", () => {
    expect(tooLong("description", MARKDOWN_TEXT_MAX)).toBe("La description : 20 000 caractères au maximum.")
    expect(tooLong("title", 200)).toBe("Le titre : 200 caractères au maximum.")
    expect(TOO_LONG_MESSAGE.test(tooLong("location", 500))).toBe(true)
  })

  it("cappedText accepts the cap and refuses one more character", () => {
    expect(cappedText(5, "lastName").safeParse("abcde").success).toBe(true)
    expect(cappedText(5, "lastName").safeParse("abcdef").success).toBe(false)
  })

  it("validationError shows the cap message whatever the route's mode", async () => {
    const schema = z.object({ a: z.string().min(1), b: cappedText(3, "meetingPoint") })
    const error = schema.safeParse({ a: "", b: "abcd" }).error!
    for (const opts of [{}, { useIssueMessage: true }]) {
      const res = validationError(error, opts)
      expect(res.status).toBe(400)
      expect(((await res.json()) as { error: string }).error).toBe("Le lieu de rendez-vous : 3 caractères au maximum.")
    }
  })

  it("validationError keeps the field list for other failures", async () => {
    const error = z.object({ a: z.string().min(1), b: z.string().max(2) }).safeParse({ a: "", b: "abc" }).error!
    expect(((await validationError(error).json()) as { error: string }).error).toBe("Données invalides (a, b).")
  })
})
