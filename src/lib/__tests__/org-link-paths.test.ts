// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { describe, it, expect } from "vitest"
import {
  ORG_PERSONAL_EVENT_SEGMENT,
  ORG_PERSONAL_PAGE_PATH,
  orgPersonalEventPath,
  orgPersonalPagePath,
} from "../org-link-paths"

describe("organisation-wide personal link paths", () => {
  const dirtyToken = "tok/1 a?b#é"
  const dirtyEventId = "evt/2 c?d#à"

  it("keeps the token as a single encoded path segment", () => {
    const path = orgPersonalPagePath(dirtyToken)

    expect(path).toBe(`${ORG_PERSONAL_PAGE_PATH}/tok%2F1%20a%3Fb%23%C3%A9`)
    expect(path.split("/")).toHaveLength(3)
    expect(decodeURIComponent(path.split("/")[2])).toBe(dirtyToken)
  })

  it("keeps both the token and the event id as single encoded path segments", () => {
    const path = orgPersonalEventPath(dirtyToken, dirtyEventId)
    const segments = path.split("/")

    expect(path).toBe(
      `${ORG_PERSONAL_PAGE_PATH}/tok%2F1%20a%3Fb%23%C3%A9/${ORG_PERSONAL_EVENT_SEGMENT}/evt%2F2%20c%3Fd%23%C3%A0`,
    )
    expect(segments).toHaveLength(5)
    expect(decodeURIComponent(segments[4])).toBe(dirtyEventId)
  })
})
