import { describe, it, expect } from "vitest"
import { readFileSync } from "fs"
import { join } from "path"

const config = readFileSync(join(process.cwd(), "next.config.ts"), "utf8")
const lock = JSON.parse(readFileSync(join(process.cwd(), "package-lock.json"), "utf8")) as { packages: Record<string, unknown> }

describe("server external packages", () => {
  // A webpack build (the video production build) bundled isomorphic-dompurify with its own jsdom,
  // which then opened browser/default-stylesheet.css next to the bundle: page-data collection failed.
  it("keeps isomorphic-dompurify on node_modules while it carries its own jsdom", () => {
    if (!("node_modules/isomorphic-dompurify/node_modules/jsdom" in lock.packages)) return
    expect(config).toMatch(/serverExternalPackages:\s*\[[^\]]*"isomorphic-dompurify"/)
  })

  // unzipper 0.12.5 (forced for GHSA-2756-j7rr-9464) requires @aws-sdk/client-s3 in a reader the app
  // never calls; bundled through exceljs, the production build stopped on « Can't resolve ».
  it("keeps exceljs on node_modules while unzipper carries its optional S3 require", () => {
    expect(config).toMatch(/serverExternalPackages:\s*\[[^\]]*"exceljs"/)
  })
})
