// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { describe, it, expect } from "vitest"
import { neighbourVersions, parseReleaseVersion, releasePath } from "../changelog-versions"

// Newest first, as /nouveautes lists them.
const VERSIONS = ["2.9.0", "2.8.0", "1.0.0-beta.1"]

describe("releasePath", () => {
  it("gives the latest version the plain address, so every link to /nouveautes stays valid", () => {
    expect(releasePath("2.9.0", VERSIONS)).toBe("/nouveautes")
  })

  it("asks for any other version in the query", () => {
    expect(releasePath("2.8.0", VERSIONS)).toBe("/nouveautes?version=2.8.0")
    expect(releasePath("1.0.0-beta.1", VERSIONS)).toBe("/nouveautes?version=1.0.0-beta.1")
  })

  it("falls back to the plain address when there is no version", () => {
    expect(releasePath("2.9.0", [])).toBe("/nouveautes")
  })
})

describe("parseReleaseVersion", () => {
  it("shows the latest version when none is asked", () => {
    expect(parseReleaseVersion(undefined, VERSIONS)).toBe("2.9.0")
    expect(parseReleaseVersion("", VERSIONS)).toBe("2.9.0")
  })

  it("accepts a version that exists, from a plain value or the first of several", () => {
    expect(parseReleaseVersion("2.8.0", VERSIONS)).toBe("2.8.0")
    expect(parseReleaseVersion(["1.0.0-beta.1", "2.9.0"], VERSIONS)).toBe("1.0.0-beta.1")
  })

  it("answers null for a version that does not exist, so the route is a 404", () => {
    expect(parseReleaseVersion("9.9.9", VERSIONS)).toBeNull()
    expect(parseReleaseVersion("2.8", VERSIONS)).toBeNull()
    expect(parseReleaseVersion("<script>", VERSIONS)).toBeNull()
  })

  it("has nothing to show without any version", () => {
    expect(parseReleaseVersion(undefined, [])).toBeNull()
  })
})

describe("neighbourVersions", () => {
  it("gives the newer and the older version, null at either end", () => {
    expect(neighbourVersions("2.8.0", VERSIONS)).toEqual({ newer: "2.9.0", older: "1.0.0-beta.1" })
    expect(neighbourVersions("2.9.0", VERSIONS)).toEqual({ newer: null, older: "2.8.0" })
    expect(neighbourVersions("1.0.0-beta.1", VERSIONS)).toEqual({ newer: "2.8.0", older: null })
  })

  it("gives nothing for an unknown version", () => {
    expect(neighbourVersions("3.0.0", VERSIONS)).toEqual({ newer: null, older: null })
  })
})
