import { beforeEach, describe, expect, it, vi } from "vitest"
import { SOCIAL_CARD_CACHE_CONTROL, cachedSocialCard, clearSocialCardCache } from "../social-card-cache"

const png = (byte: number) => new Response(new Uint8Array([byte]))

beforeEach(() => clearSocialCardCache())

describe("cachedSocialCard (#1802)", () => {
  it("draws a card once per path and serves the same bytes after", async () => {
    const draw = vi.fn(() => png(1))
    const first = await cachedSocialCard("/doc/admin", draw)
    const second = await cachedSocialCard("/doc/admin", draw)
    expect(draw).toHaveBeenCalledTimes(1)
    expect(new Uint8Array(await first.arrayBuffer())).toEqual(new Uint8Array([1]))
    expect(new Uint8Array(await second.arrayBuffer())).toEqual(new Uint8Array([1]))
  })

  it("draws once for requests arriving together", async () => {
    const draw = vi.fn(() => png(2))
    await Promise.all([cachedSocialCard("/", draw), cachedSocialCard("/", draw), cachedSocialCard("/", draw)])
    expect(draw).toHaveBeenCalledTimes(1)
  })

  it("keeps one card per path", async () => {
    await cachedSocialCard("/", () => png(1))
    const other = await cachedSocialCard("/doc/benevole", () => png(3))
    expect(new Uint8Array(await other.arrayBuffer())).toEqual(new Uint8Array([3]))
  })

  it("answers a PNG that shared caches may keep a day", async () => {
    const res = await cachedSocialCard("/", () => png(1))
    expect(res.headers.get("Content-Type")).toBe("image/png")
    expect(res.headers.get("Cache-Control")).toBe(SOCIAL_CARD_CACHE_CONTROL)
  })

  it("does not keep a failed drawing", async () => {
    const broken = () => ({ arrayBuffer: () => Promise.reject(new Error("font")) }) as unknown as Response
    await expect(cachedSocialCard("/", broken)).rejects.toThrow("font")
    const draw = vi.fn(() => png(4))
    await cachedSocialCard("/", draw)
    expect(draw).toHaveBeenCalledTimes(1)
  })
})
