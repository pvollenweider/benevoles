import type { Metadata } from "next"
import { connection } from "next/server"
import { cookies, headers } from "next/headers"
import { getLocale, getTranslations } from "next-intl/server"
import { LANGUAGES_HEADER, LOCALE_COOKIE } from "@/i18n/locales"
import { offersLanguageLine } from "@/i18n/language-choice"
import { EnglishSiteProvider } from "@/components/EnglishSite"
import { englishSiteOpen } from "@/i18n/english-site"
import { LanguageOffer, LanguagesProvider } from "@/components/LanguageSwitch"
import "./globals.css"
import { CLEAN_PATH_SCRIPT } from "@/lib/clean-path"
import { apexBaseUrl, orgPageFooterSite } from "@/lib/urls"
import { FooterSiteProvider } from "@/components/OrgPageFooter"
import { siteName } from "@/lib/site"

// Every page's absolute URLs (metadataBase, canonical, Open Graph, structured data) come from
// NEXT_PUBLIC_APP_URL, which only the running container has: the image is built without it. So no
// page is prerendered at build time, where they would all say http://localhost:3000; awaiting
// connection() here renders them per request, with the deployment's real address.
export async function generateMetadata(): Promise<Metadata> {
  await connection()
  return {
    // Resolves relative image URLs (the social cards) to absolute ones, as crawlers require.
    metadataBase: new URL(apexBaseUrl()),
    // The instance's name (#1340): the default tab title, and <meta name="application-name">,
    // which client components read back for their own titles (src/lib/document-title.ts).
    title: siteName(),
    applicationName: siteName(),
    description: "Planning et inscriptions des bénévoles pour associations et événements.",
  }
}

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const current = await getLocale()
  const h = await headers()
  // Set by the proxy for every page (src/proxy.ts); French only where it did not run.
  const offered = (h.get(LANGUAGES_HEADER) ?? current).split(",")
  const offer = offersLanguageLine(offered, (await cookies()).get(LOCALE_COOKIE)?.value, h.get("accept-language"))
  const changed = (await getTranslations("footer"))("languageChanged")
  return (
    <html lang={current} className="h-full" suppressHydrationWarning>
      <head>
        {/* Before the router starts: `//events` would crash it (#474). See src/lib/clean-path.ts. */}
        <script dangerouslySetInnerHTML={{ __html: CLEAN_PATH_SCRIPT }} />
      </head>
      <body className="min-h-full flex flex-col bg-gray-50 text-gray-900">
        {/* The footer site for the client pages (#1796): the browser cannot read the server's environment. */}
        <LanguagesProvider value={{ current, offered }}>
          <LanguageOffer shown={offer} changed={changed} />
          <EnglishSiteProvider value={{ open: englishSiteOpen(), units: {} }}>
            <FooterSiteProvider site={orgPageFooterSite()}>{children}</FooterSiteProvider>
          </EnglishSiteProvider>
        </LanguagesProvider>
      </body>
    </html>
  )
}
