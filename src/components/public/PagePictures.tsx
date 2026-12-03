// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

/**
 * The small drawing at the right of a content page's opening (the tinted band of FeaturesPage), one
 * per page and never the same twice: a page that has none, or a still or a video of its own, shows
 * none. Drawn here in one family: 32-unit pictograms in the action blue (lines) and its tint (fills),
 * set in a white card. Decorative, from md up only, and aria-hidden: the title says what the page is.
 * In forced colours every line and fill takes the system's CanvasText and Canvas.
 */

const LINE = "fill-none stroke-blue-600 forced-colors:stroke-[CanvasText]"
const TINT = "fill-blue-100 stroke-blue-600 forced-colors:fill-[Canvas] forced-colors:stroke-[CanvasText]"
const SOLID = "fill-blue-600 stroke-blue-600 forced-colors:fill-[CanvasText] forced-colors:stroke-[CanvasText]"

// Each pictogram is drawn in a 32 x 32 box, so it can be set alone (scaled up) or four to a card.
const planning = (
  <>
    <rect className={LINE} x="3" y="5" width="26" height="23" rx="4" />
    <path className={LINE} d="M3 11.5H29M10 3V8M22 3V8" />
    <rect className={TINT} x="7" y="15" width="5.5" height="4" rx="1.2" />
    <rect className={TINT} x="13.5" y="15" width="5.5" height="4" rx="1.2" />
    <rect className={LINE} x="20" y="15" width="5.5" height="4" rx="1.2" strokeDasharray="2 2" />
    <rect className={TINT} x="7" y="21" width="5.5" height="4" rx="1.2" />
  </>
)
const features = (
  <>
    <rect className={TINT} x="4" y="4" width="11" height="11" rx="3" />
    <rect className={LINE} x="17" y="4" width="11" height="11" rx="3" />
    <rect className={LINE} x="4" y="17" width="11" height="11" rx="3" />
    <rect className={TINT} x="17" y="17" width="11" height="11" rx="3" />
    <path className={LINE} d="M7.5 9.5L9.5 11.5L12.5 7.5M20.5 22.5L22.5 24.5L25.5 20.5" />
  </>
)
const tarif = (
  <>
    <path className={TINT} d="M5 16L16 5H27V16L16 27Z" strokeLinejoin="round" />
    <circle className={LINE} cx="22" cy="10" r="1.8" />
    <path className={SOLID} d="M15 22C11 19 11 15.5 13.5 15.5C14.5 15.5 15 16.2 15 16.2C15 16.2 15.5 15.5 16.5 15.5C19 15.5 19 19 15 22Z" />
  </>
)
const tableur = (
  <>
    <rect className={LINE} x="2" y="8" width="12" height="16" rx="2" />
    <path className={LINE} d="M2 13.3H14M2 18.7H14M8 8V24" />
    <path className={LINE} d="M16 16H20" />
    <rect className={TINT} x="21" y="5" width="9" height="6" rx="1.5" />
    <rect className={TINT} x="21" y="13" width="9" height="6" rx="1.5" />
    <rect className={TINT} x="21" y="21" width="9" height="6" rx="1.5" />
  </>
)
const libre = (
  <>
    <path className={LINE} d="M11 9L4 16L11 23M21 9L28 16L21 23" />
    <path className={LINE} d="M18 6L14 26" />
  </>
)
const former = (
  <>
    <rect className={TINT} x="3" y="5" width="26" height="18" rx="3" />
    <path className={SOLID} d="M13 10L21 14L13 18Z" strokeLinejoin="round" />
    <path className={LINE} d="M12 28H20M16 23V28" />
  </>
)
const continuite = (
  <>
    <path className={TINT} d="M16 3L27 7V15C27 22 22 26.5 16 29C10 26.5 5 22 5 15V7Z" strokeLinejoin="round" />
    <path className={LINE} d="M11 15.5L15 19.5L22 11" />
  </>
)

/** A card with one pictogram, scaled up. */
function Single({ children }: { children: React.ReactNode }) {
  return (
    <g transform="translate(38 11) scale(2.6)" strokeWidth={1.1} strokeLinecap="round" strokeLinejoin="round">
      {children}
    </g>
  )
}

/**
 * /pour-qui: a stall at an association's event, the kind most of the spaces are made for (a school
 * parents' association's Christmas market or fair, a club's open day, a village fête, a concert):
 * bunting, a striped awning, and on the counter a ball, a note and a cup, so no single kind of
 * association is the picture. Drawn on the card's own 160 x 106 grid.
 */
function Stall() {
  const flags: [number, number][] = [[32.4, 19.6], [52.8, 23.2], [80, 25], [107.2, 23.2], [127.6, 19.6]]
  const stripes = Array.from({ length: 8 }, (_, i) => 34 + i * 11.5)
  return (
    <g strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round">
      <path className={LINE} d="M12 14Q80 36 148 14" />
      {flags.map(([x, y], i) => (
        <path key={x} className={i % 2 === 0 ? TINT : SOLID} d={`M${x - 4.5} ${y}H${x + 4.5}L${x} ${y + 9}Z`} />
      ))}
      {stripes.map((x, i) => (
        <path key={x} className={i % 2 === 0 ? SOLID : TINT} d={`M${x} 38h11.5v12a5.75 5.75 0 0 1-11.5 0Z`} />
      ))}
      <path className={LINE} d="M34 38H126M38 56V92M122 56V92" />
      <rect className={TINT} x="30" y="72" width="100" height="20" rx="3" />
      {/* a ball */}
      <circle className={TINT} cx="56" cy="65" r="6.5" />
      <path className={LINE} d="M49.5 65H62.5M56 58.5V71.5" />
      {/* a note */}
      <ellipse className={SOLID} cx="79" cy="67" rx="3.5" ry="2.6" />
      <path className={LINE} d="M82.5 67V54Q88.5 55 88.5 61" />
      {/* a cup */}
      <path className={TINT} d="M101 57H112L110.5 72H102.5Z" />
      <path className={LINE} d="M101 61H112" />
    </g>
  )
}

const PICTURES: Record<string, React.ReactNode> = {
  "/fonctionnalites": <Single>{features}</Single>,
  "/logiciel-planning-benevoles": <Single>{planning}</Single>,
  "/pour-qui": <Stall />,
  "/tarifs": <Single>{tarif}</Single>,
  "/tableur-ou-outil-dedie": <Single>{tableur}</Single>,
  "/logiciel-libre-benevoles": <Single>{libre}</Single>,
  "/se-former": <Single>{former}</Single>,
  "/continuite-du-service": <Single>{continuite}</Single>,
}

/** The drawing of a content page, or null when it has none (it then shows no picture at all). */
export function pagePicture(path: string): React.ReactNode {
  const drawing = PICTURES[path]
  if (!drawing) return null
  return (
    <svg viewBox="0 0 160 106" aria-hidden="true" focusable="false" className="hidden h-auto w-44 md:block lg:w-52">
      <rect x="1.5" y="1.5" width="157" height="103" rx="12" className="fill-white stroke-blue-200 forced-colors:fill-[Canvas] forced-colors:stroke-[CanvasText]" strokeWidth={1.5} />
      {drawing}
    </svg>
  )
}
