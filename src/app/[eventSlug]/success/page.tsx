import type { Metadata } from "next"
import { NextIntlClientProvider } from "next-intl"
import { getLocale, getTranslations } from "next-intl/server"
import { eventMessages } from "@/i18n/event-messages"
import { kindOfPublicEvent } from "@/lib/event-kind-server"
import { successHeading } from "@/lib/registration-success"
import { siteName } from "@/lib/site"
import SuccessPageClient from "./SuccessPageClient"

// The tab title says the outcome (#1707): the page is reached without a full load, and with the
// site's name alone as its title a screen reader announced nothing about the sign-up on arrival.
// Set here, not from the client component: Next.js writes the route's title after the page has
// mounted, and put the site's name back over a title set in an effect.
export async function generateMetadata({ searchParams }: {
  searchParams: Promise<Record<string, string | string[] | undefined>>
}): Promise<Metadata> {
  const query = await searchParams
  const first = (name: string) => { const v = query[name]; return (Array.isArray(v) ? v[0] : v) ?? null }
  const { key, count } = successHeading({ get: first })
  const t = await getTranslations("signupSuccess.heading")
  return { title: `${t(key, { count })} — ${siteName()}` }
}

export default async function SuccessPage({ params }: { params: Promise<{ eventSlug: string }> }) {
  // Only this page's texts reach the browser, for the kind of its event (#2049).
  const { common, footer, push, signupAbsence, signupSuccess, waitlistSteps } = await eventMessages(await kindOfPublicEvent((await params).eventSlug))
  return (
    <NextIntlClientProvider locale={await getLocale()} messages={{ common, footer, push, signupAbsence, signupSuccess, waitlistSteps }}>
      <SuccessPageClient />
    </NextIntlClientProvider>
  )
}
