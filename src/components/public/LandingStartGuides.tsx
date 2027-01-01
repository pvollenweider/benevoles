import Link from "next/link"
import type { LandingStartLink } from "@/lib/landing-start-guides"
import { siteHome } from "@/lib/home-texts"
import DocIcon from "@/components/DocIcon"
import { SITE_CONTAINER_CLASS } from "@/components/public/site-container"

const focusRing = "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700"

/**
 * « Bien démarrer » on the home page (#764): the essential units, in the order an organiser needs
 * them (an ordered list, so its order and length are announced), each linked by its title with its
 * summary below; then, outside that sequence, the volunteers' guide and the whole documentation.
 */
export default function LandingStartGuides({ links, guide }: { links: readonly LandingStartLink[]; guide?: LandingStartLink }) {
  if (links.length === 0) return null
  return (
    <section aria-labelledby="start-heading" className="border-t border-gray-200 py-20 sm:py-24">
      <div className={SITE_CONTAINER_CLASS}>
        <h2 id="start-heading" className="text-3xl sm:text-4xl font-bold tracking-tight" style={{ textWrap: "balance" } as React.CSSProperties}>
          {siteHome("start.title")}
        </h2>
        <p className="mt-4 text-base sm:text-lg text-gray-600 leading-relaxed max-w-2xl">
          {siteHome("start.lead")}
        </p>
        <ol role="list" className="mt-10 grid gap-x-12 gap-y-8 sm:grid-cols-2 lg:grid-cols-3">
          {links.map((link) => (
            <li key={link.href}>
              <Link href={link.href} className={`text-lg font-semibold text-blue-700 underline underline-offset-4 hover:text-blue-900 rounded ${focusRing}`}>
                <DocIcon />
                {link.title}
              </Link>
              <p className="mt-2 text-base text-gray-600 leading-relaxed">{link.summary}</p>
            </li>
          ))}
        </ol>
        {guide && (
          <p className="mt-12 text-base text-gray-600 leading-relaxed max-w-2xl">
            {siteHome("start.volunteers")}{" "}
            <Link href={guide.href} className={`font-semibold text-blue-700 underline underline-offset-4 hover:text-blue-900 rounded ${focusRing}`}>
              <DocIcon />
              {guide.title}
            </Link>
            .{" "}{guide.summary}
          </p>
        )}
        <p className="mt-8">
          <Link href="/doc" className={`text-lg font-semibold text-blue-700 underline underline-offset-4 hover:text-blue-900 rounded ${focusRing}`}>
            <DocIcon />
            {siteHome("start.all")}<span aria-hidden="true"> →</span>
          </Link>
        </p>
      </div>
    </section>
  )
}
