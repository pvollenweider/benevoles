import { describe, it, expect } from "vitest"
import { codeDigits, frenchLongDate, recoveryCodesFile } from "../second-factor-display"
import { textsOf } from "@/i18n/testing"

const t = textsOf("twoFactor")

describe("codeDigits", () => {
  it("keeps plain digits unchanged", () => {
    expect(codeDigits("123456")).toBe("123456")
  })

  it("drops ASCII spaces, non-breaking spaces, narrow non-breaking spaces and dashes", () => {
    expect(codeDigits("123 456")).toBe("123456")
    expect(codeDigits("123\u00a0456")).toBe("123456")
    expect(codeDigits("123\u202f456")).toBe("123456")
    expect(codeDigits("12-34-56")).toBe("123456")
    expect(codeDigits(" 12-3\u00a04\u202f5-6\t")).toBe("123456")
  })

  it("returns an empty string for empty or separator-only input and keeps non-separator characters", () => {
    expect(codeDigits("")).toBe("")
    expect(codeDigits(" - \u00a0\u202f ")).toBe("")
    expect(codeDigits("12a-34")).toBe("12a34")
  })
})

describe("frenchLongDate", () => {
  it("uses the ordinal « 1er » only for the first day of the month", () => {
    expect(frenchLongDate(new Date("2026-11-01T12:00:00Z"), "Europe/Zurich")).toBe("1er novembre 2026")
    expect(frenchLongDate(new Date("2027-01-01T12:00:00Z"), "Europe/Zurich")).toBe("1er janvier 2027")
    expect(frenchLongDate(new Date("2026-11-11T12:00:00Z"), "Europe/Zurich")).toBe("11 novembre 2026")
    expect(frenchLongDate(new Date("2026-11-21T12:00:00Z"), "Europe/Zurich")).toBe("21 novembre 2026")
    expect(frenchLongDate(new Date("2026-12-31T12:00:00Z"), "Europe/Zurich")).toBe("31 décembre 2026")
  })

  it("respects the time zone near midnight", () => {
    // 23:30 UTC on Nov 1 is already Nov 2 in Europe/Zurich (UTC+1).
    const nov1LateUtc = new Date("2026-11-01T23:30:00Z")
    expect(frenchLongDate(nov1LateUtc, "UTC")).toBe("1er novembre 2026")
    expect(frenchLongDate(nov1LateUtc, "Europe/Zurich")).toBe("2 novembre 2026")

    // 23:30 UTC on Oct 31 is already Nov 1 in Europe/Zurich (UTC+1).
    const oct31LateUtc = new Date("2026-10-31T23:30:00Z")
    expect(frenchLongDate(oct31LateUtc, "UTC")).toBe("31 octobre 2026")
    expect(frenchLongDate(oct31LateUtc, "Europe/Zurich")).toBe("1er novembre 2026")
  })

  it("formats a date in the local time zone when timeZone is omitted", () => {
    expect(frenchLongDate(new Date(2026, 4, 1, 12, 0, 0))).toBe("1er mai 2026")
    expect(frenchLongDate(new Date(2026, 4, 15, 12, 0, 0))).toBe("15 mai 2026")
  })
})

describe("recoveryCodesFile", () => {
  it("writes the site, email, creation date, blank separator, one code per line, and trailing newline", () => {
    const codes = ["AAAA-1111", "BBBB-2222", "CCCC-3333"]
    const text = recoveryCodesFile(t, codes, {
      site: "benevol.app",
      email: "admin@example.org",
      createdAt: new Date(2026, 10, 15, 12),
    })

    expect(text).toBe(
      [
        "Codes de secours de la double authentification, benevol.app",
        "Compte : admin@example.org",
        "Créés le 15 novembre 2026. Chaque code ne sert qu'une fois.",
        "",
        "AAAA-1111",
        "BBBB-2222",
        "CCCC-3333",
        "",
      ].join("\n"),
    )
    expect(text.endsWith("\n")).toBe(true)
    const lines = text.split("\n")
    expect(lines[0]).toContain("benevol.app")
    expect(lines[1]).toContain("admin@example.org")
    expect(lines.slice(4, -1)).toEqual(codes)
  })

  it("uses « 1er » in the creation date when downloaded on the first day of a month", () => {
    const text = recoveryCodesFile(t, ["AAAA-1111"], {
      site: "benevol.app",
      email: "admin@example.org",
      createdAt: new Date(2026, 10, 1, 12),
    })
    expect(text.split("\n")[2]).toBe("Créés le 1er novembre 2026. Chaque code ne sert qu'une fois.")
  })

  it("handles an empty code list and still ends with a line break", () => {
    const text = recoveryCodesFile(t, [], {
      site: "benevol.app",
      email: "admin@example.org",
      createdAt: new Date(2026, 10, 15, 12),
    })
    expect(text).toBe(
      [
        "Codes de secours de la double authentification, benevol.app",
        "Compte : admin@example.org",
        "Créés le 15 novembre 2026. Chaque code ne sert qu'une fois.",
        "",
        "",
      ].join("\n"),
    )
  })
})
