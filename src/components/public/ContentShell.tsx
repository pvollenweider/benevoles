// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import SiteFooter from "@/components/public/SiteFooter"
import SkipLink, { MAIN_CONTENT_ID } from "@/components/admin/SkipLink"
import DocThemeToggle from "@/app/doc/DocThemeToggle"
import ContentNav from "@/components/public/ContentNav"
import SiteLoginButton from "@/components/public/SiteLoginButton"
import ContentShellRoot from "@/components/public/ContentShellRoot"
import SiteBrandLink from "@/components/public/SiteBrandLink"
import { SITE_CONTAINER_CLASS, SITE_READING_COLUMN_CLASS } from "@/components/public/site-container"
import { audienceNav, availablePublicPages } from "@/lib/doc-pages"
import { THEME_INIT_SCRIPT } from "@/lib/inline-scripts"
import SiteLanguageLink from "@/components/public/SiteLanguageLink"
import { SITE_PATHS } from "@/i18n/site-paths"
import { siteFrame } from "@/lib/site-texts"

// Sets the `dark` class on the shell's own root before first paint — from a saved choice
// (doc-theme in localStorage) or, absent one, the OS/browser preference — so there's no flash of
// the wrong theme. Scoped to this element, never <html>: going back to the home page must not keep
// the dark theme (its footer would lose contrast); the page canvas under the frame follows it in
// CSS (globals.css, html:has). DocThemeToggle applies it again, before paint, after a client
// navigation, where inline scripts don't run.
// THEME_INIT_SCRIPT: a constant of src/lib/inline-scripts.ts, allowed by its hash in the script policy.

/**
 * The prose recipe of the content pages (changelog, accessibility), shared with
 * src/app/legal/layout.tsx: 16 px text in gray-700 (gray-300 in dark) with a line height of 1.75,
 * as on /fonctionnalites and in the documentation; each paragraph and list item capped at 65ch (a
 * maximum, never a width: about 80 characters a line), the article (headings, tables) at 65ch of
 * the same 16 px, so as wide as the text, centred in the site container
 * (SITE_READING_COLUMN_CLASS), never stretched to its width. A clear heading scale over the body,
 * in rem, never fluid: h1 30 px bold, h2 24 px, h3 18 px, h4 16 px, all semibold except h1,
 * gray-900 (gray-100 in dark); h4 is set apart from the body by its weight and colour. Table
 * headers in sentence case, never uppercase (DESIGN.md, No-Caps). Links of the content (the
 * Markdown, the indexes) get the same visible focus outline as the links a page draws itself. The
 * documentation has its own, larger recipe (DOC_PROSE_CLASS, src/components/public/DocFrame.tsx).
 */
export const CONTENT_PROSE_CLASS = `prose prose-gray dark:prose-invert max-w-[65ch]
          prose-headings:font-semibold prose-headings:tracking-tight prose-headings:scroll-mt-4 prose-headings:break-words prose-headings:text-gray-900 dark:prose-headings:text-gray-100
          prose-h1:text-3xl prose-h1:font-bold prose-h1:leading-[1.2] prose-h1:mb-2 prose-h1:pb-4 prose-h1:border-b prose-h1:border-gray-200 dark:prose-h1:border-gray-800
          prose-h2:text-2xl prose-h2:leading-[1.3] prose-h2:mt-12 prose-h2:mb-3
          prose-h3:text-lg prose-h3:leading-[1.4] prose-h3:mt-8 prose-h3:mb-2
          prose-h4:text-base prose-h4:leading-[1.5] prose-h4:mt-6 prose-h4:mb-1
          prose-p:text-base prose-p:text-gray-700 dark:prose-p:text-gray-300 prose-p:leading-[1.75] prose-p:max-w-[65ch]
          prose-li:text-base prose-li:text-gray-700 dark:prose-li:text-gray-300 prose-li:leading-[1.75] prose-li:max-w-[65ch]
          prose-a:text-blue-600 dark:prose-a:text-blue-400 prose-a:underline prose-a:underline-offset-2 prose-a:hover:decoration-2
          prose-a:rounded prose-a:focus-visible:outline prose-a:focus-visible:outline-2 prose-a:focus-visible:outline-offset-2 prose-a:focus-visible:outline-blue-600 dark:prose-a:focus-visible:outline-blue-400
          prose-strong:text-gray-900 dark:prose-strong:text-gray-100 prose-strong:font-semibold
          prose-code:text-sm prose-code:bg-gray-100 dark:prose-code:bg-gray-800 prose-code:px-1 prose-code:py-0.5 prose-code:rounded prose-code:font-mono prose-code:text-gray-700 dark:prose-code:text-gray-300 prose-code:before:content-none prose-code:after:content-none
          prose-pre:whitespace-pre-wrap prose-pre:break-words prose-pre:bg-gray-50 dark:prose-pre:bg-gray-800 prose-pre:border prose-pre:border-gray-200 dark:prose-pre:border-gray-700
          prose-table:text-sm prose-th:text-sm prose-th:text-gray-900 dark:prose-th:text-gray-100 prose-th:font-semibold
          prose-td:text-gray-700 dark:prose-td:text-gray-300 prose-td:align-top
          prose-img:rounded-lg prose-img:border prose-img:border-gray-200 dark:prose-img:border-gray-700 prose-img:shadow-sm`

/**
 * Frame of every public content page (features, documentation, blog, changelog, accessibility,
 * video library, legal documents; one test checks their layouts, site-shell.react.test.tsx):
 * site header with the content navigation and the theme toggle, and the real PublicFooter.
 * Header, content and footer share one container (SITE_CONTAINER_CLASS), so their edges line up.
 * `layout="article"` (default) puts the page in a <main> with the shared prose recipe;
 * `layout="doc"` lets the page draw its own <main> (DocFrame, FeaturesPage, the video library), so
 * a unit's side menu can sit beside it, outside the main landmark that « Aller au contenu » jumps to.
 * Text that sets no colour of its own inherits gray-900 (gray-100 in dark), and native controls
 * (scrollbars, select lists, the search field's clear button) follow the theme (color-scheme).
 * Its root (ContentShellRoot) turns the page's plain links to other content pages into client
 * navigations and places the focus after one.
 */
export default function ContentShell({ children, layout = "article" }: { children: React.ReactNode; layout?: "article" | "doc" }) {
  return (
    // The colours only fade while the reader switches the theme (data-theme-switching, set by
    // DocThemeToggle), never when the saved theme is applied to a page that is appearing.
    <ContentShellRoot
      pages={availablePublicPages().flatMap((p) => [p.path, ...(SITE_PATHS[p.path] ? [SITE_PATHS[p.path]] : [])])}
      className="min-h-screen bg-white text-gray-900 dark:bg-gray-900 dark:text-gray-100 dark:[color-scheme:dark] motion-safe:data-[theme-switching]:transition-colors"
    >
      <script dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} />
      <SkipLink>{siteFrame("skip")}</SkipLink>

      <header className="border-b border-gray-100 dark:border-gray-800">
        {/* relative: the « Pour qui ? » list of ContentNav opens under the header on a phone. */}
        <div className={`${SITE_CONTAINER_CLASS} relative py-4 flex items-center justify-between flex-wrap gap-x-2 gap-y-4`}>
          <SiteBrandLink className="text-gray-900 dark:text-gray-100 hover:text-gray-600 dark:hover:text-gray-300 focus-visible:outline-blue-600 dark:focus-visible:outline-blue-400" />
          {/* « Se connecter » (#1668): in the page right after the brand, so Tab reaches it before the
              navigation when it sits on the brand's line (below `lg`, at the right, the navigation
              wrapped under it, as wide as the header); from `lg` it is drawn after the theme toggle.
              One link, placed by `order`, so it is not in the page twice. The link to the other
              language stands beside it (#1981), as on the home: the navigation keeps its two lines. */}
          <div className="order-2 ml-auto flex items-center gap-3 lg:order-3 lg:ml-3">
            <SiteLanguageLink />
            <SiteLoginButton className="-my-3" />
          </div>
          <div className="order-3 flex w-full items-center gap-3 lg:order-2 lg:ml-auto lg:w-auto">
            <ContentNav audiences={audienceNav()} />
            <DocThemeToggle />
          </div>
        </div>
      </header>

      {layout === "doc" ? (
        children
      ) : (
        <main id={MAIN_CONTENT_ID} tabIndex={-1} className={`${SITE_CONTAINER_CLASS} py-12 focus:outline-none`}>
          <article className={`${CONTENT_PROSE_CLASS} ${SITE_READING_COLUMN_CLASS}`}>{children}</article>
        </main>
      )}

      <div className={SITE_CONTAINER_CLASS}>
        <SiteFooter />
      </div>
    </ContentShellRoot>
  )
}
