// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import Image from "next/image"
import Link from "next/link"
import { MAIN_CONTENT_ID } from "@/components/admin/SkipLink"
import { CONTENT_PROSE_CLASS } from "@/components/public/ContentShell"
import { SITE_CONTAINER_CLASS, SITE_READING_COLUMN_CLASS } from "@/components/public/site-container"
import type { BlogPost } from "@/lib/blog"
import { BLOG_FEED_PATH, blogPostPath, releaseAnchor } from "@/lib/blog"
import { releasePath } from "@/lib/changelog-versions"
import { formatReleaseDate } from "@/lib/changelog"
import { SITE_NAME } from "@/lib/seo-metadata"

/**
 * The blog (#944), inside ContentShell's article and its prose recipe (CONTENT_PROSE_CLASS), like
 * /nouveautes: the index lists the posts newest first, each its title (a link, in an <h2>), its
 * date in a <time>, its version and its summary; a post shows its title as the page's single <h1>,
 * its date and version, its Markdown (rendered and sanitized by renderBlogPost,
 * src/lib/public-content.ts), then where to read every change and the way back to the index.
 */

// The links the blog draws itself: colour, underline and the focus outline of DESIGN.md §4, as in
// the content navigation and the documentation.
const linkClass =
  "text-blue-600 dark:text-blue-400 underline underline-offset-2 hover:decoration-2 rounded focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 dark:focus-visible:outline-blue-400"

/** « Version 2.3 », a badge (DESIGN.md: a pill, its tint and its text in the same hue). */
function VersionBadge({ version }: { version: string }) {
  return <span className="inline-flex items-center rounded-full bg-blue-50 px-2 py-0.5 text-xs font-medium text-blue-800 dark:bg-blue-950 dark:text-blue-200">Version {version}</span>
}

/** The date a post was sent, and its version when it announces one (`showVersion={false}` where a vignette already shows it). */
function PostMeta({ post, prefix, showVersion = true }: { post: Pick<BlogPost, "date" | "version">; prefix?: string; showVersion?: boolean }) {
  return (
    <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-gray-600 dark:text-gray-400">
      <span>
        {prefix}
        <time dateTime={post.date}>{formatReleaseDate(post.date)}</time>
      </span>
      {showVersion && post.version && <VersionBadge version={post.version} />}
    </p>
  )
}

/**
 * The picture of a post in the index: its version number, big, on a tint of the action blue, or three
 * lines of text for a post that announces no version. Drawn, decorative (aria-hidden: the title and
 * the date say it, and the badge is not repeated beside it).
 */
function PostVignette({ version, large = false }: { version: string | null | undefined; large?: boolean }) {
  return (
    <span
      aria-hidden="true"
      className={`flex shrink-0 items-center justify-center bg-blue-50 font-extrabold tracking-tight text-blue-800 dark:bg-blue-950 dark:text-blue-200 forced-colors:border forced-colors:border-[CanvasText] ${
        large ? "min-h-32 text-6xl sm:min-h-0 sm:w-56" : "h-16 w-24 rounded-lg text-2xl"
      }`}
    >
      {version ?? (
        <svg viewBox="0 0 32 32" focusable="false" className={large ? "h-16 w-16" : "h-9 w-9"} fill="none" strokeWidth={2} strokeLinecap="round">
          <path className="stroke-blue-600 dark:stroke-blue-400 forced-colors:stroke-[CanvasText]" d="M6 9H26M6 16H26M6 23H18" />
        </svg>
      )}
    </span>
  )
}

// A post's title in the index: ink, not a blue underlined link, so the list reads as headlines;
// the underline comes back on hover and with the focus outline (DESIGN.md §4).
const titleLinkClass =
  "text-gray-900 dark:text-gray-100 no-underline hover:underline underline-offset-4 decoration-2 decoration-blue-600 dark:decoration-blue-400 rounded focus-visible:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-blue-600 dark:focus-visible:outline-blue-400"

/**
 * A post's picture in the index, in the style of the YouTube thumbnails (videos/lib/youtube-thumbnail.ts):
 * the brand blue, and the post's own screenshot (the front matter's `image`, a capture of the feature
 * the post is about) in a browser window, tilted a little and cut by the edge. The version vignette
 * stands in when a post has no image. Decorative (empty alt): the title and the date say what it shows.
 */
function PostPicture({ post, large = false }: { post: BlogPost; large?: boolean }) {
  if (!post.image) return <PostVignette version={post.version} large={large} />
  return (
    <div className={`relative overflow-hidden bg-blue-900 forced-colors:border forced-colors:border-[CanvasText] ${large ? "min-h-64 h-full" : "aspect-[16/10]"}`}>
      <div className="absolute left-[9%] top-[13%] w-[100%] -rotate-3 overflow-hidden rounded-xl bg-gray-200 shadow-2xl">
        <div aria-hidden="true" className="flex h-5 items-center gap-1.5 px-3 sm:h-6">
          <span className="h-2 w-2 rounded-full bg-gray-400" />
          <span className="h-2 w-2 rounded-full bg-gray-400" />
          <span className="h-2 w-2 rounded-full bg-gray-400" />
        </div>
        <Image
          src={post.image}
          alt=""
          width={1280}
          height={800}
          priority={large}
          sizes={large ? "(min-width: 1024px) 640px, calc(100vw - 3rem)" : "(min-width: 768px) 520px, calc(100vw - 3rem)"}
          className="block h-auto w-full"
        />
      </div>
    </div>
  )
}

export function BlogIndex({ posts }: { posts: readonly BlogPost[] }) {
  const [latest, ...earlier] = posts
  return (
    // The index draws its own wide <main> (the layout is « doc »): the latest post spans the whole
    // container, the others sit in two columns. A post page keeps its reading column (BlogPostView).
    <main id={MAIN_CONTENT_ID} tabIndex={-1} className={`${SITE_CONTAINER_CLASS} py-12 focus:outline-none`}>
      <header className="max-w-3xl">
        <h1 className="text-4xl font-extrabold leading-[1.08] tracking-tight text-gray-900 dark:text-gray-50 sm:text-5xl">Le blog</h1>
        <p className="mt-4 text-lg text-gray-700 dark:text-gray-300">Les nouvelles de {SITE_NAME}, telles qu&apos;envoyées aux organisateurs.</p>
        <p className="mt-2 text-sm text-gray-600 dark:text-gray-400">
          Le détail version par version : <Link href="/nouveautes" className={linkClass}>nouveautés</Link>
          <span aria-hidden="true"> · </span>
          <span className="sr-only">. </span>
          <a href={BLOG_FEED_PATH} className={linkClass}>S&apos;abonner au flux Atom<span className="sr-only"> (fichier XML, pour un lecteur de flux)</span></a>
        </p>
      </header>

      {!latest ? (
        <p className="mt-10">Aucun article pour le moment.</p>
      ) : (
        // `role="list"`: Safari drops the list semantics of a list without bullets.
        <ul role="list" className="mt-10 flex flex-col">
          {/* The latest post leads, across the whole width: the one people come for. */}
          <li className="mb-4 grid overflow-hidden rounded-xl border border-gray-200 dark:border-gray-800 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)]">
            <div className="min-w-0 bg-blue-50 dark:bg-blue-950">
              <PostPicture post={latest} large />
            </div>
            <div className="flex min-w-0 flex-col justify-center p-6 sm:p-8 lg:p-10">
              <h2 className="mt-3 text-2xl font-bold leading-tight tracking-tight [overflow-wrap:anywhere] [text-wrap:balance] sm:text-3xl">
                <Link href={blogPostPath(latest)} className={titleLinkClass}>
                  {latest.title}
                </Link>
              </h2>
              {/* After the title in reading order (heading navigation lands on the title, then the date), above it on screen. */}
              <div className="order-first"><PostMeta post={latest} /></div>
              <p className="mt-4 max-w-[65ch] text-lg leading-relaxed text-gray-700 dark:text-gray-300 [text-wrap:pretty]">{latest.summary}</p>
            </div>
          </li>
          {earlier.map((post) => (
            // The earlier posts: one column, a small picture on the left, the text on the right.
            <li key={post.slug} className="grid grid-cols-[7rem_minmax(0,1fr)] items-start gap-4 border-b border-gray-200 py-6 dark:border-gray-800 sm:grid-cols-[13rem_minmax(0,1fr)] sm:gap-6">
              <div className="overflow-hidden rounded-lg border border-gray-200 dark:border-gray-800">
                <PostPicture post={post} />
              </div>
              <div className="flex min-w-0 flex-col">
                <h2 className="mt-1 text-xl font-semibold leading-snug tracking-tight [overflow-wrap:anywhere] [text-wrap:balance]">
                  <Link href={blogPostPath(post)} className={titleLinkClass}>
                    {post.title}
                  </Link>
                </h2>
                <div className="order-first"><PostMeta post={post} /></div>
                <p className="mt-3 max-w-[65ch] text-base leading-relaxed text-gray-700 dark:text-gray-300 [text-wrap:pretty]">{post.summary}</p>
              </div>
            </li>
          ))}
        </ul>
      )}
    </main>
  )
}

export function BlogPostView({ post, html, releaseAnchors, newer = null, older = null }: { post: BlogPost; html: string; releaseAnchors: readonly string[]; newer?: BlogPost | null; older?: BlogPost | null }) {
  const anchor = post.version ? releaseAnchor(post.version) : null
  const release = anchor && releaseAnchors.includes(anchor) ? anchor : null
  return (
    // The post draws its own <main> with the shared prose recipe (the layout is « doc », for the wide index).
    <main id={MAIN_CONTENT_ID} tabIndex={-1} className={`${SITE_CONTAINER_CLASS} py-12 focus:outline-none`}>
      <article className={`${CONTENT_PROSE_CLASS} ${SITE_READING_COLUMN_CLASS}`}>
      <p className="not-prose mb-6 text-sm">
        <Link href="/blog" className={linkClass}>
          <span aria-hidden="true">← </span>Toutes les nouvelles
        </Link>
      </p>
      <h1 className="[overflow-wrap:anywhere]">{post.title}</h1>
      <div className="not-prose mt-4">
        <PostMeta post={post} prefix="Envoyé le " />
      </div>
      <div className="[overflow-wrap:anywhere]" dangerouslySetInnerHTML={{ __html: html }} />
      <hr />
      <p>
        {release ? (
          <>
            Chaque changement de la version {post.version}, en clair :{" "}
            <Link href={releasePath(release, releaseAnchors)}>les nouveautés de la version {post.version}</Link>. Toutes les versions
            sont dans les <Link href="/nouveautes">nouveautés</Link>.
          </>
        ) : (
          <>
            Tout ce qui change, version par version, en clair : les <Link href="/nouveautes">nouveautés</Link>.
          </>
        )}
      </p>
      {(older || newer) && (
        // Reading on from one post to the next, without going back to the list.
        <nav aria-label="Autres nouvelles" className="not-prose mt-10 grid gap-4 sm:grid-cols-2">
          {older && (
            <Link href={blogPostPath(older)} className="group block rounded-xl border border-gray-200 dark:border-gray-800 p-4 hover:border-blue-600 dark:hover:border-blue-400 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 dark:focus-visible:outline-blue-400">
              <span className="block text-sm text-gray-600 dark:text-gray-400"><span aria-hidden="true">← </span>Précédent<span className="sr-only"> : </span></span>
              <span className="mt-1 block font-semibold text-gray-900 dark:text-gray-100 group-hover:underline underline-offset-4 [overflow-wrap:anywhere]">{older.title}</span>
            </Link>
          )}
          {newer && (
            <Link href={blogPostPath(newer)} className="group block rounded-xl border border-gray-200 dark:border-gray-800 p-4 sm:col-start-2 sm:text-right hover:border-blue-600 dark:hover:border-blue-400 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 dark:focus-visible:outline-blue-400">
              <span className="block text-sm text-gray-600 dark:text-gray-400">Suivant<span aria-hidden="true"> →</span><span className="sr-only"> : </span></span>
              <span className="mt-1 block font-semibold text-gray-900 dark:text-gray-100 group-hover:underline underline-offset-4 [overflow-wrap:anywhere]">{newer.title}</span>
            </Link>
          )}
        </nav>
      )}
      <p className="not-prose mt-8 text-sm">
        <Link href="/blog" className={linkClass}>Toutes les nouvelles</Link>
      </p>
      </article>
    </main>
  )
}
