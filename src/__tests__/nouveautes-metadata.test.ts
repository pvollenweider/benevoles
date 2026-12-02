import { describe, it, expect } from "vitest"
import { generateMetadata } from "@/app/nouveautes/page"
import { renderChangelog } from "@/lib/public-content"

// /nouveautes shows one version at a time: another version than the latest is its own page, with its
// own title (the page's title is `{ absolute }`, not a string), its own canonical address and its own
// social titles. The latest keeps the page's metadata.
const versions = renderChangelog().map((r) => r.version)
const titleOf = (m: Awaited<ReturnType<typeof generateMetadata>>) => (m.title as { absolute: string }).absolute

describe("/nouveautes metadata", () => {
  it("keeps the page's own title and canonical for the latest version, asked or not", async () => {
    const plain = await generateMetadata({ searchParams: Promise.resolve({}) })
    const asked = await generateMetadata({ searchParams: Promise.resolve({ version: versions[0] }) })
    expect(titleOf(plain)).toMatch(/^Nouveautés/)
    expect(titleOf(plain)).not.toMatch(/: version /)
    expect(asked).toEqual(plain)
    expect(String(plain.alternates?.canonical)).toMatch(/\/nouveautes$/)
  })

  it("gives another version its own title, canonical address and social titles", async () => {
    const version = versions[1]
    const m = await generateMetadata({ searchParams: Promise.resolve({ version }) })
    expect(titleOf(m)).toContain(`: version ${version}`)
    expect(titleOf(m)).toMatch(/\| benevol\.app$/)
    expect(String(m.alternates?.canonical)).toMatch(new RegExp(`/nouveautes\\?version=${version.replace(/\./g, "\\.")}$`))
    expect((m.openGraph as { title?: string }).title).toBe(titleOf(m))
    expect((m.twitter as { title?: string }).title).toBe(titleOf(m))
  })

  it("keeps the latest version's metadata for a version that does not exist (the page answers 404)", async () => {
    const plain = await generateMetadata({ searchParams: Promise.resolve({}) })
    expect(await generateMetadata({ searchParams: Promise.resolve({ version: "0.0.0" }) })).toEqual(plain)
  })
})
