import type { NextConfig } from "next"
import { withSentryConfig } from "@sentry/nextjs/config"
import { CALENDAR_FEED_HEADER_RULES, ORG_PERSONAL_PAGE_HEADER_RULES, SECURITY_HEADERS } from "./src/lib/security-headers"
import { STATIC_CACHE_HEADERS } from "./src/lib/static-cache-headers"
import { IMAGE_LOCAL_PATTERNS } from "./src/lib/image-local-patterns"
import { IMAGE_DISK_CACHE_MAX_BYTES } from "./src/lib/image-disk-cache"
import { PERSONAL_API_HEADER_RULES } from "./src/lib/personal-api-headers"
import createNextIntlPlugin from "next-intl/plugin"
import pkg from "./package.json"

const nextConfig: NextConfig = {
  output: "standalone",
  // No `X-Powered-By: Next.js` on the responses (#759 F7): it tells nothing a visitor needs.
  poweredByHeader: false,
  // isomorphic-dompurify ships its own jsdom (the root jsdom is a newer test-only copy). Bundled by
  // webpack, that jsdom opens browser/default-stylesheet.css next to the bundle and the build stops
  // while collecting page data: keep the package on node_modules, as Turbopack already does.
  // exceljs (member import) stays on node_modules too: unzipper 0.12.5, forced for GHSA-2756-j7rr-9464,
  // has an optional require("@aws-sdk/client-s3") in a reader the app never calls, which a bundler
  // cannot resolve. Loaded by Node at run time, that require only runs if that reader is used.
  serverExternalPackages: ["isomorphic-dompurify", "exceljs"],
  allowedDevOrigins: ["localhost", "127.0.0.1"],
  // The version shown by client components (src/lib/app-version.ts), inlined at build time: importing
  // package.json there shipped the whole file in the public pages' JavaScript (#773).
  env: { APP_VERSION: pkg.version },
  async headers() {
    return [
      { source: "/:path*", headers: [...SECURITY_HEADERS] },
      ...STATIC_CACHE_HEADERS,
      ...CALENDAR_FEED_HEADER_RULES.map((r) => ({ source: r.source, headers: [...r.headers] })),
      ...ORG_PERSONAL_PAGE_HEADER_RULES.map((r) => ({ source: r.source, headers: [...r.headers] })),
      // Personal data and tokens: never kept in a cache (src/lib/personal-api-headers.ts).
      ...PERSONAL_API_HEADER_RULES,
    ]
  },
  images: {
    // 512 between the default 384 and 640 (#773): the home page's phone capture is 280 CSS px
    // wide, so a 1.75x screen asks for 490 px and got the 640 px file; it now gets 512 px.
    imageSizes: [32, 48, 64, 96, 128, 256, 384, 512],
    // Only the doc screenshots: the optimiser never fetches another local path (API routes included).
    localPatterns: IMAGE_LOCAL_PATTERNS.map((p) => ({ ...p })),
    // A fixed ceiling for .next/cache/images instead of half the free disk (src/lib/image-disk-cache.ts).
    maximumDiskCacheSize: IMAGE_DISK_CACHE_MAX_BYTES,
  },
}

const withNextIntl = createNextIntlPlugin("./src/i18n/request.ts")

export default withSentryConfig(withNextIntl(nextConfig), {
  org: "benevolapp",
  project: "benevoles",
  authToken: process.env.SENTRY_AUTH_TOKEN,
  widenClientFileUpload: true,
  // No `tunnelRoute`: its rewrite relays to any Sentry project. The browser SDK sends to
  // /monitoring (src/app/monitoring/route.ts), which forwards to this project's DSN only.
  silent: !process.env.CI,
  telemetry: false,
})
