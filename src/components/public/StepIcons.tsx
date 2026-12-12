// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

// The pictures of the three steps and of what follows: drawn here, one stroke weight and one blue
// (the action blue for lines, its tints for the touches of fill), decorative (aria-hidden: the
// heading says it). In forced colours the lines take CanvasText and the fills fall back to Canvas.
const ICON_LINE = "fill-none stroke-blue-600 forced-colors:stroke-[CanvasText]"
const ICON_TINT = "fill-blue-100 stroke-blue-600 forced-colors:fill-[Canvas] forced-colors:stroke-[CanvasText]"

export function StepIcon({ children, onTint = false }: { children: React.ReactNode; onTint?: boolean }) {
  return (
    <span aria-hidden="true" className={`flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl forced-colors:border forced-colors:border-[CanvasText] ${onTint ? "bg-white" : "bg-blue-50"}`}>
      <svg viewBox="0 0 32 32" focusable="false" className="h-11 w-11" strokeWidth={1.75} strokeLinecap="round" strokeLinejoin="round">
        {children}
      </svg>
    </span>
  )
}

/** Step 1: a planning, a grid of shifts with the first ones taken. */
export const PlanningIcon = () => (
  <StepIcon>
    <rect className={ICON_LINE} x="4" y="6" width="24" height="21" rx="4" />
    <path className={ICON_LINE} d="M4 12.5H28M10 3.5V8.5M22 3.5V8.5" />
    <rect className={ICON_TINT} x="8" y="16" width="5" height="4" rx="1.2" />
    <rect className={ICON_TINT} x="13.5" y="16" width="5" height="4" rx="1.2" />
    <rect className={ICON_LINE} x="19" y="16" width="5" height="4" rx="1.2" strokeDasharray="2 2" />
    <rect className={ICON_TINT} x="8" y="21" width="5" height="3" rx="1.2" />
  </StepIcon>
)

/** Step 2: a link, sent: a paper plane. */
export const ShareIcon = () => (
  <StepIcon>
    <path className={ICON_TINT} d="M4.5 15.5L27 5L20.5 27L15 18.5Z" />
    <path className={ICON_LINE} d="M27 5L15 18.5M15 18.5L14 25L11.5 19.5L4.5 15.5" />
  </StepIcon>
)

/** Step 3: the volunteer's phone, a shift ticked. */
export const PhoneIcon = () => (
  <StepIcon>
    <rect className={ICON_TINT} x="9" y="3.5" width="14" height="25" rx="3.5" />
    <path className={ICON_LINE} d="M13.5 24.5H18.5" />
    <path className={ICON_LINE} d="M12.5 13L15 15.5L19.5 10.5" />
  </StepIcon>
)

/** What follows: three places on a team, one still empty. */
export const GapIcon = () => (
  <StepIcon onTint>
    <circle className={ICON_TINT} cx="8.5" cy="12" r="4" />
    <circle className={ICON_TINT} cx="23.5" cy="12" r="4" />
    <circle className={ICON_LINE} cx="16" cy="21" r="4" strokeDasharray="2.2 2.2" />
    <path className={ICON_LINE} d="M4 24.5C4.8 22.4 6.5 21 8.5 21M28 24.5C27.2 22.4 25.5 21 23.5 21" />
  </StepIcon>
)
