import { describe, it, expect, vi, afterEach } from "vitest"
import fs from "fs"

/**
 * The video catalogue and the llms sources are in the image and don't change while the server
 * runs (#1850): production reads them once, development on each call so an edit shows up.
 */

afterEach(() => {
  vi.unstubAllEnvs()
  vi.restoreAllMocks()
  vi.resetModules()
})

const readsOf = (spy: ReturnType<typeof vi.spyOn>) => spy.mock.calls.length

describe("loadVideoCatalog", () => {
  it("reads the catalogue once in production", async () => {
    vi.stubEnv("NODE_ENV", "production")
    const { loadVideoCatalog } = await import("../video-catalog-load")
    const spy = vi.spyOn(fs, "readFileSync")
    const first = loadVideoCatalog()
    const reads = readsOf(spy)
    expect(reads).toBeGreaterThan(1)
    expect(loadVideoCatalog()).toBe(first)
    expect(readsOf(spy)).toBe(reads)
  })

  it("reads it again on each call in development", async () => {
    vi.stubEnv("NODE_ENV", "development")
    const { loadVideoCatalog } = await import("../video-catalog-load")
    const spy = vi.spyOn(fs, "readFileSync")
    loadVideoCatalog()
    const reads = readsOf(spy)
    loadVideoCatalog()
    expect(readsOf(spy)).toBe(2 * reads)
  })

  it("never keeps a catalogue read from another root, even in production", async () => {
    vi.stubEnv("NODE_ENV", "production")
    const { loadVideoCatalog, videosRoot } = await import("../video-catalog-load")
    const spy = vi.spyOn(fs, "readFileSync")
    loadVideoCatalog(videosRoot + "/.")
    const reads = readsOf(spy)
    loadVideoCatalog(videosRoot + "/.")
    expect(readsOf(spy)).toBe(2 * reads)
  })
})

describe("loadLlmsSources", () => {
  it("reads each variant once in production", async () => {
    vi.stubEnv("NODE_ENV", "production")
    const { loadLlmsSources } = await import("../llms-sources")
    const spy = vi.spyOn(fs, "readFileSync")
    const full = loadLlmsSources(true)
    const reads = readsOf(spy)
    expect(reads).toBeGreaterThan(0)
    expect(loadLlmsSources(true)).toBe(full)
    expect(readsOf(spy)).toBe(reads)
    // The short variant is its own: read once too, then kept.
    const short = loadLlmsSources(false)
    expect(short.pages).toEqual([])
    const afterShort = readsOf(spy)
    expect(loadLlmsSources(false)).toBe(short)
    expect(readsOf(spy)).toBe(afterShort)
  })

  it("reads the files again on each call in development", async () => {
    vi.stubEnv("NODE_ENV", "development")
    const { loadLlmsSources } = await import("../llms-sources")
    const spy = vi.spyOn(fs, "readFileSync")
    loadLlmsSources(false)
    const reads = readsOf(spy)
    loadLlmsSources(false)
    expect(readsOf(spy)).toBe(2 * reads)
  })
})
