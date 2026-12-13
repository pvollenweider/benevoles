import type { Metadata } from "next"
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
  return { title: `${successHeading({ get: first })} — ${siteName()}` }
}

export default function SuccessPage() {
  return <SuccessPageClient />
}
