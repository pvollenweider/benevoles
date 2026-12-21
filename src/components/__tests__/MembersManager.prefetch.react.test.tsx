/**
 * @vitest-environment jsdom
 */
// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { describe, it, expect, afterEach, vi } from "vitest"
import "@testing-library/jest-dom/vitest"
import { cleanup, render } from "@testing-library/react"
import MembersManager from "@/components/admin/MembersManager"
import type { Member } from "@/lib/members-list"

vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn(), push: vi.fn(), replace: vi.fn() }) }))
// next/link keeps `prefetch` out of the DOM: the mock writes it where the test can read it.
vi.mock("next/link", () => ({
  default: ({ children, prefetch, ...rest }: React.AnchorHTMLAttributes<HTMLAnchorElement> & { prefetch?: boolean }) => (
    <a data-prefetch={String(prefetch)} {...rest}>{children}</a>
  ),
}))

const member = (id: string, lastName: string): Member => ({
  id, firstName: "Alice", lastName, email: `${id}@x.ch`, phone: null, tags: [], active: true,
  hoursTotal: 0, hoursAttested: 0, lastShiftDate: null, lastPresenceDate: null, notes: null,
  addressStatus: { kind: "ok" }, deletion: { eligible: false, reason: "Cette fiche est encore active. Désactivez-la d'abord." },
})

afterEach(() => cleanup())

describe("MembersManager: the row links do not prefetch", () => {
  it("every member's record link is rendered with prefetch off, so a long list does not load every record in the background", () => {
    const { container } = render(
      <MembersManager
        initialMembers={[member("a", "Martin"), member("b", "Dupont"), member("c", "Rochat")]}
        allTags={[]}
        defaultHoursPeriod={{ from: "2026-01-01", to: "2026-12-31" }}
      />,
    )
    const rowLinks = Array.from(container.querySelectorAll<HTMLAnchorElement>('a[href^="/admin/members/"]'))
      .filter((a) => /^\/admin\/members\/[^/]+$/.test(a.getAttribute("href") ?? "") && !["/admin/members/duplicates", "/admin/members/report"].includes(a.getAttribute("href") ?? ""))
    expect(rowLinks).toHaveLength(3)
    for (const a of rowLinks) expect(a.getAttribute("data-prefetch"), a.getAttribute("href") ?? "").toBe("false")
  })
})
