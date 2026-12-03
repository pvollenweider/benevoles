// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

/**
 * The drawings of the sections of the content pages that have no still of their own (a section with
 * a video poster or a screenshot shows that instead): /fonctionnalites and the audience pages. One
 * picture per section, drawn for it, in the same family as the pictograms (StepIcons.tsx,
 * PagePictures.tsx): the action blue for the lines, its tints for the fills, no text. They sit in the
 * slot a still would take, on the side the section alternates to. Decorative (aria-hidden): the
 * heading and the list say it all. In forced colours every line and fill takes the system's
 * CanvasText and Canvas. A section is found by its page's path and the id of its heading.
 */

const LINE = "fill-none stroke-blue-600 forced-colors:stroke-[CanvasText]"
const TINT = "fill-blue-100 stroke-blue-600 forced-colors:fill-[Canvas] forced-colors:stroke-[CanvasText]"
const SOLID = "fill-blue-600 stroke-blue-600 forced-colors:fill-[CanvasText] forced-colors:stroke-[CanvasText]"
const PAPER = "fill-white stroke-blue-600 forced-colors:fill-[Canvas] forced-colors:stroke-[CanvasText]"
const ROAD = "fill-blue-100 stroke-none forced-colors:fill-[Canvas]"
const TICK = "fill-none stroke-white forced-colors:stroke-[Canvas]"
const BLUE_TICK = "fill-none stroke-blue-600 forced-colors:stroke-[CanvasText]"

/** A person: a head and shoulders, `solid` for one who is there, dashed for a place still open. */
function Person({ x, y, open = false, solid = false }: { x: number; y: number; open?: boolean; solid?: boolean }) {
  const cls = open ? LINE : solid ? SOLID : TINT
  const dash = open ? "3 3" : undefined
  return (
    <g>
      <circle className={cls} cx={x} cy={y} r="8" strokeDasharray={dash} />
      <path className={cls} d={`M${x - 13} ${y + 28}C${x - 13} ${y + 14} ${x + 13} ${y + 14} ${x + 13} ${y + 28}Z`} strokeDasharray={dash} />
    </g>
  )
}

/** A small flag on a pole, planted at (x, y). */
function Flag({ x, y, solid = false }: { x: number; y: number; solid?: boolean }) {
  return (
    <g>
      <path className={LINE} d={`M${x} ${y}V${y - 28}`} />
      <path className={solid ? SOLID : TINT} d={`M${x} ${y - 28}H${x + 18}L${x + 12} ${y - 21}L${x + 18} ${y - 14}H${x}Z`} />
    </g>
  )
}

/** A clock face. */
function Clock({ cx, cy, r = 40, hands = "up" }: { cx: number; cy: number; r?: number; hands?: "up" | "later" | "night" }) {
  const minute = hands === "later" ? [cx + r * 0.55, cy - r * 0.15] : [cx, cy - r * 0.65]
  const hour = hands === "later" ? [cx + r * 0.3, cy + r * 0.3] : hands === "night" ? [cx - r * 0.1, cy - r * 0.45] : [cx + r * 0.35, cy]
  return (
    <g>
      <circle className={TINT} cx={cx} cy={cy} r={r} />
      <path className={LINE} d={`M${cx} ${cy}L${minute[0]} ${minute[1]}M${cx} ${cy}L${hour[0]} ${hour[1]}`} />
    </g>
  )
}

/* ------------------------------------------------------------------ /fonctionnalites */

/** The big events, in beta: an event split into three sectors, each with its people and an open place. */
function BigEvents() {
  const sectors = [20, 150, 280]
  const open = new Set(["0-3", "1-2", "2-1", "2-3"])
  return (
    <>
      <rect className={PAPER} x="140" y="22" width="120" height="44" rx="10" />
      <path className={LINE} d="M158 44H242M158 54H206" />
      <path className={LINE} d="M200 66V90M70 90H330M70 90V114M200 90V114M330 90V114" />
      {sectors.map((x, s) => (
        <g key={x}>
          <rect className={PAPER} x={x} y="114" width="100" height="130" rx="12" />
          <rect className={TINT} x={x + 10} y="124" width="80" height="16" rx="5" />
          {[0, 1].map((row) =>
            [0, 1, 2, 3].map((col) => {
              const key = `${s}-${row * 2 + col}`
              const cx = x + 20 + col * 20
              const cy = 170 + row * 34
              return open.has(key) ? <circle key={key} className={LINE} cx={cx} cy={cy} r="7" strokeDasharray="3 3" /> : <circle key={key} className={s === 1 ? SOLID : TINT} cx={cx} cy={cy} r="7" />
            }),
          )}
        </g>
      ))}
    </>
  )
}

/** After the event: a report sheet with a bar chart and a ticked badge. */
function AfterEvent() {
  return (
    <>
      <rect className={PAPER} x="110" y="22" width="180" height="236" rx="14" />
      <rect className={SOLID} x="130" y="42" width="90" height="10" rx="5" />
      <path className={LINE} d="M130 70H270M130 86H250M130 214H270" />
      <rect className={TINT} x="140" y="160" width="30" height="54" />
      <rect className={TINT} x="185" y="132" width="30" height="82" />
      <rect className={SOLID} x="230" y="104" width="30" height="110" />
      <circle className={SOLID} cx="276" cy="234" r="24" />
      <path className={TICK} d="M265 234L273 242L289 224" strokeWidth="3.5" />
    </>
  )
}

/** In the image of the association: the registration page with its logo, its colours and its shifts. */
function YourImage() {
  return (
    <>
      <rect className={PAPER} x="40" y="30" width="320" height="220" rx="14" />
      <path className={LINE} d="M40 58H360" />
      <circle className={TINT} cx="58" cy="44" r="4" />
      <circle className={TINT} cx="72" cy="44" r="4" />
      <circle className={TINT} cx="86" cy="44" r="4" />
      <rect className={TINT} x="41" y="59" width="318" height="44" />
      <circle className={SOLID} cx="72" cy="81" r="15" />
      <rect className={SOLID} x="98" y="70" width="104" height="10" rx="5" />
      <rect className={LINE} x="98" y="86" width="64" height="8" rx="4" />
      <circle className={SOLID} cx="290" cy="81" r="8" />
      <circle className={TINT} cx="312" cy="81" r="8" />
      <circle className={PAPER} cx="334" cy="81" r="8" />
      {[0, 1, 2].map((i) => (
        <g key={i}>
          <rect className={i === 1 ? TINT : PAPER} x="60" y={120 + i * 42} width="280" height="32" rx="8" />
          <path className={LINE} d={`M76 ${136 + i * 42}H190`} />
          <rect className={i === 2 ? LINE : SOLID} x="292" y={126 + i * 42} width="34" height="20" rx="6" strokeDasharray={i === 2 ? "4 3" : undefined} />
        </g>
      ))}
    </>
  )
}

/** A tool to count on: a shield with a tick, its data on one side, a lock on the other. */
function Reliable() {
  return (
    <>
      <path className={TINT} d="M200 40L262 64V128C262 178 232 212 200 230C168 212 138 178 138 128V64Z" />
      <path className={BLUE_TICK} d="M170 134L192 156L232 108" strokeWidth="5" />
      <path className={TINT} d="M28 160a32 12 0 0 1 64 0v44a32 12 0 0 1-64 0Z" />
      <path className={LINE} d="M28 160a32 12 0 0 0 64 0M28 182a32 12 0 0 0 64 0M96 182H136M264 182H304" strokeDasharray="4 4" />
      <rect className={TINT} x="306" y="170" width="68" height="50" rx="10" />
      <path className={LINE} d="M322 170V156a18 18 0 0 1 36 0V170" />
      <circle className={SOLID} cx="340" cy="194" r="5" />
    </>
  )
}

/** Learning it: a screen with a play button, and the guides beside it. */
function Learn() {
  return (
    <>
      <rect className={TINT} x="26" y="50" width="206" height="136" rx="14" />
      <path className={SOLID} d="M112 86L152 118L112 150Z" />
      <path className={LINE} d="M106 214H152M129 186V214" />
      <rect className={PAPER} x="276" y="42" width="100" height="142" rx="10" />
      <rect className={PAPER} x="264" y="56" width="100" height="142" rx="10" />
      <rect className={TINT} x="252" y="70" width="100" height="142" rx="10" />
      <path className={LINE} d="M268 100H336M268 120H336M268 140H316" />
    </>
  )
}

/** What it does not do, on purpose: three things, each crossed out. */
function NotDone() {
  return (
    <>
      {[0, 1, 2].map((i) => {
        const y = 36 + i * 76
        return (
          <g key={i}>
            <rect className={PAPER} x="50" y={y} width="300" height="56" rx="12" />
            <circle className={TINT} cx="84" cy={y + 28} r="14" />
            <path className={LINE} d={`M112 ${y + 22}H250M112 ${y + 38}H204`} />
            <path className={LINE} d={`M104 ${y + 30}H262`} strokeWidth="3" />
            <circle className={SOLID} cx="318" cy={y + 28} r="14" />
            <path className={TICK} d={`M311 ${y + 21}L325 ${y + 35}M325 ${y + 21}L311 ${y + 35}`} strokeWidth="3" />
          </g>
        )
      })}
    </>
  )
}

/* ------------------------------------------------------------------ the festival page */

/** A three-day festival: three columns, one per day, each with its shifts as bars. */
function ThreeDays() {
  const bars = [
    [[10, 60, 1], [30, 40, 0], [60, 70, 1], [84, 50, 0]],
    [[0, 80, 1], [22, 56, 1], [44, 84, 0], [66, 40, 1], [88, 66, 1]],
    [[18, 70, 0], [40, 52, 1], [62, 80, 1]],
  ]
  return (
    <>
      {[30, 150, 270].map((x, d) => (
        <g key={x}>
          <rect className={PAPER} x={x} y="26" width="100" height="228" rx="12" />
          <rect className={d === 1 ? SOLID : TINT} x={x + 8} y="34" width="84" height="18" rx="6" />
          {bars[d].map(([dy, w, filled], i) => (
            <rect key={i} className={filled ? TINT : LINE} x={x + 10} y={70 + dy * 1.8} width={w} height="18" rx="5" strokeDasharray={filled ? undefined : "4 3"} />
          ))}
        </g>
      ))}
    </>
  )
}

/** Short nights: a shift that runs across midnight, a moon and a clock. */
function ShortNights() {
  return (
    <>
      <path className={LINE} d="M30 200H370" />
      {[70, 130, 190, 250, 310].map((x) => (
        <path key={x} className={LINE} d={`M${x} 194V206`} />
      ))}
      <path className={LINE} d="M230 60V214" strokeDasharray="5 5" />
      <rect className={SOLID} x="148" y="130" width="178" height="40" rx="12" />
      <rect className={TINT} x="60" y="132" width="76" height="36" rx="10" />
      <rect className={TINT} x="338" y="132" width="40" height="36" rx="10" />
      <path className={TINT} d="M92 40a30 30 0 1 0 28 42a24 24 0 1 1-28-42Z" />
      <Clock cx={330} cy={80} r={30} hands="night" />
    </>
  )
}

/** T-shirts, the convention and access to the site: a shirt, a signed sheet, a wristband. */
function ShirtAndRules() {
  return (
    <>
      <path className={TINT} d="M48 76L88 52Q112 74 136 52L176 76L160 112L140 102V196H84V102L64 112Z" />
      <rect className={PAPER} x="214" y="40" width="140" height="176" rx="12" />
      <path className={LINE} d="M232 70H336M232 90H336M232 110H310" />
      <path className={BLUE_TICK} d="M234 178C250 150 262 190 276 164C288 142 296 186 316 170" strokeWidth="3" />
      <rect className={SOLID} x="214" y="232" width="140" height="22" rx="11" />
      <circle className={PAPER} cx="236" cy="243" r="6" />
    </>
  )
}

/** During the festival: the check-in list on a phone, some people ticked off, one still missing. */
function CheckIn() {
  return (
    <>
      <rect className={PAPER} x="110" y="16" width="180" height="248" rx="24" />
      <path className={LINE} d="M176 32H224" />
      {[0, 1, 2, 3].map((i) => {
        const y = 56 + i * 52
        const missing = i === 3
        return (
          <g key={i}>
            <circle className={missing ? LINE : TINT} cx="142" cy={y + 18} r="12" strokeDasharray={missing ? "3 3" : undefined} />
            <path className={LINE} d={`M164 ${y + 12}H236M164 ${y + 26}H212`} />
            <circle className={missing ? LINE : SOLID} cx="266" cy={y + 18} r="10" strokeDasharray={missing ? "3 3" : undefined} />
            {!missing && <path className={TICK} d={`M261 ${y + 18}L265 ${y + 22}L272 ${y + 14}`} strokeWidth="2.5" />}
          </g>
        )
      })}
    </>
  )
}

/* ------------------------------------------------------------------ the sports event page */

/** A race morning: the course, with a flag at the start, a finish line and marshals along it. */
function RaceCourse() {
  return (
    <>
      <path className="fill-none stroke-blue-100 forced-colors:stroke-[Canvas]" d="M50 220C130 220 120 150 200 150S280 80 350 70" strokeWidth="22" />
      <path className={LINE} d="M50 220C130 220 120 150 200 150S280 80 350 70" strokeDasharray="6 6" />
      <Flag x={50} y={240} solid />
      <path className={LINE} d="M350 100V44" />
      <rect className={PAPER} x="350" y="44" width="34" height="22" />
      <path className={SOLID} d="M350 44H358V55H350ZM366 44H374V55H366ZM358 55H366V66H358ZM374 55H384V66H374Z" />
      <circle className={SOLID} cx="104" cy="206" r="8" />
      <circle className={SOLID} cx="200" cy="150" r="8" />
      <circle className={SOLID} cx="296" cy="100" r="8" />
    </>
  )
}

/** Each marshal at a crossroads: four corners, a person and a flag at each. */
function Crossroads() {
  return (
    <>
      <rect className={ROAD} x="168" y="14" width="64" height="252" />
      <rect className={ROAD} x="14" y="108" width="372" height="64" />
      <path className={LINE} d="M168 14V108M232 14V108M168 172V266M232 172V266M14 108H168M232 108H386M14 172H168M232 172H386" />
      {[[120, 66], [280, 66], [120, 214], [280, 214]].map(([x, y]) => (
        <g key={`${x}-${y}`}>
          <circle className={SOLID} cx={x} cy={y} r="9" />
          <Flag x={x + 16} y={y + 12} />
        </g>
      ))}
    </>
  )
}

/** The start put back an hour: two clocks, an arrow between them. */
function LaterStart() {
  return (
    <>
      <Clock cx={110} cy={110} r={56} hands="up" />
      <Clock cx={290} cy={110} r={56} hands="later" />
      <path className={LINE} d="M176 110H224M212 98L224 110L212 122" />
      <rect className={TINT} x="60" y="198" width="100" height="22" rx="8" />
      <rect className={SOLID} x="240" y="198" width="100" height="22" rx="8" />
      <path className={LINE} d="M164 209H236" strokeDasharray="4 4" />
    </>
  )
}

/** After the race: a medal on its ribbon above a ticked result sheet. */
function AfterRace() {
  return (
    <>
      <path className={TINT} d="M150 30L176 100H224L250 30Z" />
      <circle className={SOLID} cx="200" cy="130" r="42" />
      <circle className={TICK} cx="200" cy="130" r="28" strokeWidth="3" />
      <path className={TICK} d="M186 130L196 140L216 118" strokeWidth="4" />
      <rect className={PAPER} x="110" y="196" width="180" height="62" rx="10" />
      <path className={LINE} d="M130 220H270M130 238H230" />
    </>
  )
}

/* ------------------------------------------------------------------ the town hall page */

/** An edition: the plan of the fête seen from above, its stands around a central square. */
function FetePlan() {
  return (
    <>
      <rect className={PAPER} x="40" y="26" width="320" height="228" rx="14" />
      {[60, 165, 270].map((x, i) => (
        <rect key={x} className={i === 1 ? SOLID : TINT} x={x} y="46" width="70" height="40" rx="6" />
      ))}
      {[60, 270].map((x) => (
        <rect key={x} className={TINT} x={x} y="110" width="70" height="40" rx="6" />
      ))}
      {[60, 165, 270].map((x, i) => (
        <rect key={x} className={i === 0 ? TINT : SOLID} x={x} y="194" width="70" height="40" rx="6" />
      ))}
      <circle className={LINE} cx="200" cy="130" r="26" strokeDasharray="4 4" />
      <circle className={SOLID} cx="188" cy="124" r="5" />
      <circle className={SOLID} cx="206" cy="132" r="5" />
      <circle className={SOLID} cx="196" cy="142" r="5" />
    </>
  )
}

/** One link per local club: a hub and a link to each of four clubs, each its own shape. */
function LinkPerClub() {
  return (
    <>
      <path className={LINE} d="M200 140L80 70M200 140L320 70M200 140L80 210M200 140L320 210" />
      <circle className={SOLID} cx="200" cy="140" r="36" />
      <path className={TICK} d="M186 150L214 130M184 138a9 9 0 0 1 9-9h6M216 142a9 9 0 0 1-9 9h-6" strokeWidth="4" />
      <circle className={TINT} cx="80" cy="70" r="28" />
      <rect className={TINT} x="292" y="42" width="56" height="56" rx="10" />
      <path className={TINT} d="M80 182L108 238H52Z" />
      <path className={TINT} d="M320 182L348 210L320 238L292 210Z" />
    </>
  )
}

/** The day of the fête: the printed sheet, one row per shift, the current one marked. */
function PrintedSheet() {
  return (
    <>
      <rect className={PAPER} x="80" y="26" width="240" height="228" rx="14" />
      <rect className={SOLID} x="100" y="44" width="80" height="10" rx="5" />
      {[0, 1, 2, 3, 4].map((i) => {
        const y = 70 + i * 36
        return (
          <g key={i}>
            {i === 2 && <rect className={TINT} x="92" y={y - 4} width="216" height="30" rx="8" />}
            <rect className={i === 2 ? SOLID : TINT} x="100" y={y + 2} width="40" height="14" rx="5" />
            <path className={LINE} d={`M156 ${y + 9}H280`} />
          </g>
        )
      })}
    </>
  )
}

/** Your data and the software: code brackets, a store of data, an export arrow. */
function OpenAndData() {
  return (
    <>
      <path className={LINE} d="M108 96L58 140L108 184M168 96L218 140L168 184M150 78L126 202" strokeWidth="4" />
      <path className={TINT} d="M270 90a38 14 0 0 1 76 0v52a38 14 0 0 1-76 0Z" />
      <path className={LINE} d="M270 90a38 14 0 0 0 76 0M270 116a38 14 0 0 0 76 0" />
      <path className={LINE} d="M308 176V232M286 212L308 234L330 212" strokeWidth="4" />
    </>
  )
}

/* ------------------------------------------------------------------ the permanences page */

/** A season: a calendar of weeks, the same weekday filled each week. */
function Season() {
  return (
    <>
      <rect className={PAPER} x="40" y="26" width="320" height="228" rx="14" />
      <rect className={TINT} x="41" y="27" width="318" height="38" />
      {[0, 1, 2, 3].map((row) =>
        [0, 1, 2, 3, 4, 5, 6].map((col) => (
          <rect key={`${row}-${col}`} className={col === 2 ? SOLID : col === 5 ? TINT : LINE} x={60 + col * 42} y={84 + row * 42} width="28" height="28" rx="6" />
        )),
      )}
    </>
  )
}

/** Describe the permanence once: a card to fill in, and what it repeats. */
function DescribeOnce() {
  return (
    <>
      <rect className={PAPER} x="40" y="40" width="190" height="200" rx="14" />
      <rect className={SOLID} x="60" y="62" width="90" height="12" rx="6" />
      {[0, 1, 2].map((i) => (
        <rect key={i} className={TINT} x="60" y={92 + i * 42} width="150" height="28" rx="8" />
      ))}
      <path className={LINE} d="M276 100A44 44 0 0 1 340 140" strokeWidth="4" />
      <path className={SOLID} d="M332 118L344 144L320 142Z" />
      <path className={LINE} d="M340 180A44 44 0 0 1 276 220" strokeWidth="4" />
      <path className={SOLID} d="M284 198L272 224L296 222Z" />
    </>
  )
}

/** Bank holidays and closures: a calendar with the closed days crossed out. */
function Closures() {
  const crossed = new Set(["0-3", "1-1", "2-4"])
  return (
    <>
      <rect className={PAPER} x="40" y="26" width="320" height="228" rx="14" />
      <rect className={TINT} x="41" y="27" width="318" height="38" />
      {[0, 1, 2].map((row) =>
        [0, 1, 2, 3, 4].map((col) => {
          const x = 70 + col * 54
          const y = 90 + row * 54
          const cut = crossed.has(`${row}-${col}`)
          return (
            <g key={`${row}-${col}`}>
              <rect className={cut ? TINT : LINE} x={x} y={y} width="38" height="38" rx="8" />
              {cut && <path className={LINE} d={`M${x + 8} ${y + 8}L${x + 30} ${y + 30}M${x + 30} ${y + 8}L${x + 8} ${y + 30}`} />}
            </g>
          )
        }),
      )}
      <circle className={SOLID} cx="340" cy="46" r="8" />
    </>
  )
}

/** What the volunteers see: their dates on a phone, one confirmed. */
function VolunteerView() {
  return (
    <>
      <rect className={PAPER} x="130" y="16" width="140" height="248" rx="24" />
      <path className={LINE} d="M176 32H224" />
      {[0, 1, 2, 3].map((i) => {
        const y = 52 + i * 52
        return (
          <g key={i}>
            <rect className={i === 0 ? SOLID : TINT} x="146" y={y} width="34" height="38" rx="8" />
            <path className={LINE} d={`M190 ${y + 12}H236M190 ${y + 26}H220`} />
            {i === 0 && <path className={BLUE_TICK} d={`M230 ${y + 28}L236 ${y + 34}L248 ${y + 20}`} strokeWidth="3" />}
          </g>
        )
      })}
    </>
  )
}

/** Changing during the season: a row of dates, one moved to another. */
function ChangeMidSeason() {
  return (
    <>
      <path className={LINE} d="M40 190H360" />
      {[0, 1, 2, 3, 4].map((i) => (
        <rect key={i} className={i === 1 ? LINE : i === 3 ? SOLID : TINT} x={50 + i * 62} y="150" width="48" height="40" rx="8" strokeDasharray={i === 1 ? "4 3" : undefined} />
      ))}
      <path className={LINE} d="M136 138Q198 80 260 138" strokeDasharray="5 5" />
      <path className={SOLID} d="M254 124L266 144L244 142Z" />
      <path className={TINT} d="M290 56L326 20L350 44L314 80L286 86Z" />
      <path className={LINE} d="M324 28L342 46" />
    </>
  )
}

/** A team that takes turns: three people, arrows passing the turn from one to the next. */
function Rotation() {
  return (
    <>
      <Person x={200} y={60} solid />
      <Person x={104} y={186} />
      <Person x={296} y={186} />
      <path className={LINE} d="M168 80Q112 110 110 150" strokeWidth="3" />
      <path className={SOLID} d="M102 148L118 146L110 164Z" />
      <path className={LINE} d="M142 232Q200 256 258 232" strokeWidth="3" />
      <path className={SOLID} d="M256 220L262 238L244 236Z" />
      <path className={LINE} d="M290 150Q288 110 232 80" strokeWidth="3" />
      <path className={SOLID} d="M236 70L220 76L232 90Z" />
    </>
  )
}

/* ------------------------------------------------------------------ the audiences page */

/** A village fête: bunting over a long table, people behind it. */
function VillageFete() {
  return (
    <>
      <path className={LINE} d="M20 44Q200 110 380 44" />
      {[[62, 62], [114, 78], [166, 90], [234, 90], [286, 78], [338, 62]].map(([x, y], i) => (
        <path key={x} className={i % 2 === 0 ? TINT : SOLID} d={`M${x - 11} ${y}H${x + 11}L${x} ${y + 22}Z`} />
      ))}
      <Person x={130} y={142} />
      <Person x={200} y={142} solid />
      <Person x={270} y={142} />
      <rect className={PAPER} x="60" y="196" width="280" height="34" rx="8" />
      <path className={LINE} d="M80 230V258M320 230V258" />
    </>
  )
}

/** A festival over several days: a big top, its flag, a crowd and three days on a calendar. */
function FestivalDays() {
  return (
    <>
      <path className={TINT} d="M40 220L150 60L260 220Z" />
      <path className={LINE} d="M118 220L150 150L182 220M150 60V28" />
      <path className={SOLID} d="M150 28H176L168 38L176 48H150Z" />
      {[0, 1, 2].map((i) => (
        <rect key={i} className={i === 1 ? SOLID : TINT} x={290} y={50 + i * 56} width="70" height="44" rx="8" />
      ))}
      {[70, 110, 150, 190, 230].map((x, i) => (
        <circle key={x} className={i % 2 === 0 ? SOLID : TINT} cx={x} cy="246" r="8" />
      ))}
    </>
  )
}

/** A forum of associations: a row of stands, each with its awning. */
function Forum() {
  return (
    <>
      {[26, 112, 198, 284].map((x, i) => (
        <g key={x}>
          <path className={i % 2 === 0 ? SOLID : TINT} d={`M${x} 90H${x + 90}L${x + 82} 130H${x + 8}Z`} />
          <rect className={PAPER} x={x + 8} y="130" width="74" height="70" rx="6" />
          <path className={LINE} d={`M${x + 22} 168H${x + 68}`} />
        </g>
      ))}
      <Person x={70} y={228} />
      <Person x={200} y={228} solid />
      <Person x={330} y={228} />
    </>
  )
}

/** Another situation: blank cards to make your own, with a plus. */
function SomethingElse() {
  return (
    <>
      <rect className={PAPER} x="120" y="34" width="190" height="196" rx="14" />
      <rect className={TINT} x="96" y="52" width="190" height="196" rx="14" />
      <rect className={PAPER} x="72" y="70" width="190" height="196" rx="14" strokeDasharray="6 5" />
      <circle className={LINE} cx="167" cy="168" r="34" strokeDasharray="4 4" />
      <path className={LINE} d="M167 150V186M149 168H185" strokeWidth="4" />
    </>
  )
}

/* ------------------------------------------------------------------ the spreadsheet page */

/** What the combination does well: a shared sheet and the messages around it, linked. */
function SheetAndChat() {
  return (
    <>
      <rect className={PAPER} x="26" y="46" width="176" height="160" rx="12" />
      <rect className={TINT} x="27" y="47" width="174" height="28" rx="11" />
      <path className={LINE} d="M26 102H202M26 130H202M26 158H202M26 186H202M84 47V206M142 47V206" strokeWidth="1.8" />
      <rect className={SOLID} x="90" y="108" width="46" height="16" rx="4" />
      <rect className={TINT} x="30" y="136" width="48" height="16" rx="4" />
      <rect className={TINT} x="148" y="164" width="48" height="16" rx="4" />
      <path className={LINE} d="M208 126H228" strokeDasharray="4 4" />
      <path className={PAPER} d="M236 48H368a10 10 0 0 1 10 10v44a10 10 0 0 1-10 10H266l-18 16v-16h-12a10 10 0 0 1-10-10V58a10 10 0 0 1 10-10Z" />
      <path className={LINE} d="M252 68H350M252 86H320" />
      <path className={TINT} d="M236 148H368a10 10 0 0 1 10 10v36a10 10 0 0 1-10 10H350v14l-20-14H236a10 10 0 0 1-10-10v-36a10 10 0 0 1 10-10Z" />
      <path className={BLUE_TICK} d="M250 176L260 186L280 164" strokeWidth="3" />
    </>
  )
}

/** When the event grows: a sheet too big to hold, tabs piling up, a clash in two cells. */
function HeavySheet() {
  const cols = [40, 92, 144, 196, 248, 300]
  return (
    <>
      {[0, 1, 2].map((i) => (
        <rect key={i} className={i === 0 ? TINT : PAPER} x={40 + i * 76} y="14" width="70" height="22" rx="6" />
      ))}
      <rect className={PAPER} x="40" y="36" width="310" height="214" rx="10" />
      {[70, 104, 138, 172, 206].map((y) => (
        <path key={y} className={LINE} d={`M40 ${y}H350`} strokeWidth="1.6" />
      ))}
      {cols.slice(1).map((x) => (
        <path key={x} className={LINE} d={`M${x} 36V250`} strokeWidth="1.6" />
      ))}
      {[[48, 78], [100, 78], [152, 112], [204, 146], [256, 78], [48, 146], [100, 180], [256, 180], [152, 214], [204, 214], [300, 112]].map(([x, y], i) => (
        <rect key={i} className={TINT} x={x} y={y} width="40" height="18" rx="4" />
      ))}
      <rect className={SOLID} x="152" y="146" width="40" height="18" rx="4" />
      <rect className={SOLID} x="204" y="180" width="40" height="18" rx="4" />
      <circle className={SOLID} cx="230" cy="86" r="11" />
      <path className={TICK} d="M230 80V87M230 91V91.5" strokeWidth="3" />
      <rect className={TINT} x="360" y="36" width="14" height="214" rx="7" />
      <rect className={SOLID} x="360" y="52" width="14" height="46" rx="7" />
    </>
  )
}

/** What a dedicated tool changes: one board, a phone for each volunteer, reminders going out. */
function Dedicated() {
  return (
    <>
      <rect className={PAPER} x="130" y="34" width="140" height="116" rx="12" />
      {[0, 1, 2].map((i) => (
        <g key={i}>
          <rect className={i === 1 ? SOLID : TINT} x="144" y={50 + i * 32} width={i === 1 ? 70 : 100} height="18" rx="5" />
        </g>
      ))}
      <rect className={PAPER} x="26" y="68" width="62" height="116" rx="14" />
      <path className={BLUE_TICK} d="M44 126L54 136L72 114" strokeWidth="3" />
      <rect className={PAPER} x="312" y="68" width="62" height="116" rx="14" />
      <path className={BLUE_TICK} d="M330 126L340 136L358 114" strokeWidth="3" />
      <path className={LINE} d="M90 126H128M272 126H310" strokeDasharray="4 4" />
      <path className={LINE} d="M200 152V182" strokeDasharray="4 4" />
      <path className={TINT} d="M182 250C182 236 186 232 186 218A14 14 0 0 1 214 218C214 232 218 236 218 250Z" />
      <path className={LINE} d="M194 258H206" />
    </>
  )
}

/** To decide: a fork, a sheet on one side, a board on the other, the second ticked. */
function Decide() {
  return (
    <>
      <circle className={SOLID} cx="200" cy="38" r="16" />
      <path className={LINE} d="M200 54V84M200 84H110V116M200 84H290V116" />
      <rect className={PAPER} x="56" y="116" width="108" height="100" rx="10" />
      <path className={LINE} d="M56 150H164M56 183H164M92 116V216M128 116V216" strokeWidth="1.8" />
      <rect className={PAPER} x="236" y="116" width="108" height="100" rx="10" />
      <rect className={SOLID} x="250" y="132" width="60" height="14" rx="5" />
      <rect className={TINT} x="250" y="156" width="78" height="14" rx="5" />
      <rect className={TINT} x="250" y="180" width="50" height="14" rx="5" />
      <circle className={SOLID} cx="318" cy="228" r="18" />
      <path className={TICK} d="M309 228L316 235L328 220" strokeWidth="3.5" />
    </>
  )
}

/* ------------------------------------------------------------------ the free software page */

/** In short: three badges, the code, the gift, the guarantee. */
function InShort() {
  return (
    <>
      <circle className={TINT} cx="86" cy="138" r="54" />
      <path className={LINE} d="M70 120L52 138L70 156M102 120L120 138L102 156M92 112L80 164" strokeWidth="4" />
      <circle className={TINT} cx="200" cy="138" r="54" />
      <path className={SOLID} d="M200 168C172 148 172 118 188 118C195 118 200 126 200 126C200 126 205 118 212 118C228 118 228 148 200 168Z" />
      <circle className={TINT} cx="314" cy="138" r="54" />
      <path className={TINT} d="M314 106L340 116V138C340 156 328 168 314 176C300 168 288 156 288 138V116Z" />
      <path className={BLUE_TICK} d="M302 140L311 149L327 128" strokeWidth="4" />
      <path className={LINE} d="M50 234H350" strokeDasharray="5 5" />
    </>
  )
}

/** What free means here: the code can be read, copied, changed and shared, each copy its own. */
function FreeMeans() {
  return (
    <>
      <rect className={PAPER} x="40" y="60" width="116" height="152" rx="12" />
      <path className={LINE} d="M76 116L62 136L76 156M120 116L134 136L120 156M104 106L92 166" strokeWidth="3.5" />
      <path className={LINE} d="M158 112L240 60M158 136H240M158 160L240 212" strokeDasharray="5 4" />
      {[34, 108, 182].map((y, i) => (
        <g key={y}>
          <rect className={i === 1 ? SOLID : TINT} x="244" y={y} width="112" height="52" rx="10" />
          <path className={i === 1 ? TICK : LINE} d={`M268 ${y + 26}L280 ${y + 14}M268 ${y + 26}L280 ${y + 38}M332 ${y + 26}L320 ${y + 14}M332 ${y + 26}L320 ${y + 38}`} strokeWidth="3" />
        </g>
      ))}
    </>
  )
}

/** What the tool covers: a short list, each line ticked. */
function Covers() {
  return (
    <>
      <rect className={PAPER} x="80" y="30" width="240" height="220" rx="14" />
      {[0, 1, 2, 3].map((i) => {
        const y = 66 + i * 48
        return (
          <g key={i}>
            <circle className={SOLID} cx="116" cy={y} r="14" />
            <path className={TICK} d={`M108 ${y}L114 ${y + 6}L125 ${y - 7}`} strokeWidth="3" />
            <path className={LINE} d={`M144 ${y - 7}H288M144 ${y + 9}H252`} />
          </g>
        )
      })}
    </>
  )
}

/** What it leaves to other tools: dashed tiles around the core, joined to it by a plug. */
function LeavesOut() {
  return (
    <>
      <rect className={TINT} x="150" y="98" width="100" height="84" rx="14" />
      <rect className={SOLID} x="170" y="118" width="60" height="14" rx="5" />
      <rect className={LINE} x="170" y="144" width="40" height="12" rx="4" />
      {[[34, 34], [296, 34], [165, 206]].map(([x, y]) => (
        <rect key={`${x}-${y}`} className={LINE} x={x} y={y} width="72" height="58" rx="12" strokeDasharray="5 4" />
      ))}
      <path className={LINE} d="M106 74L150 112M296 74L250 112M200 206V182" strokeDasharray="4 4" />
      <circle className={PAPER} cx="106" cy="74" r="6" />
      <circle className={PAPER} cx="296" cy="74" r="6" />
      <circle className={PAPER} cx="200" cy="206" r="6" />
    </>
  )
}

/** How the project lives: a main line of changes, a branch coming back into it, people above. */
function ProjectLife() {
  return (
    <>
      <path className={LINE} d="M36 190H364" strokeWidth="3" />
      <path className={LINE} d="M110 190C126 130 150 112 196 112H262C288 112 296 150 290 190" strokeWidth="3" />
      {[64, 110, 232, 290, 340].map((x) => (
        <circle key={x} className={SOLID} cx={x} cy="190" r="9" />
      ))}
      {[196, 240].map((x) => (
        <circle key={x} className={TINT} cx={x} cy="112" r="9" />
      ))}
      <Person x={150} y={30} />
      <Person x={226} y={30} solid />
      <Person x={302} y={30} />
      <path className={LINE} d="M150 84V100M226 84V100M302 84V100" strokeDasharray="3 3" />
      <rect className={PAPER} x="130" y="226" width="140" height="30" rx="8" />
      <path className={LINE} d="M148 241H252" />
    </>
  )
}

/** Reporting a problem, suggesting an improvement: a message with an alert, a card to change. */
function ReportIdea() {
  return (
    <>
      <path className={PAPER} d="M70 46H230a14 14 0 0 1 14 14v96a14 14 0 0 1-14 14H128l-34 34v-34H70a14 14 0 0 1-14-14V60a14 14 0 0 1 14-14Z" />
      <path className={LINE} d="M150 76V118" strokeWidth="5" />
      <circle className={SOLID} cx="150" cy="140" r="6" />
      <rect className={TINT} x="268" y="92" width="100" height="140" rx="12" />
      <path className={LINE} d="M284 118H350M284 136H336" />
      <path className={PAPER} d="M296 214L338 172L356 190L314 232L292 236Z" />
      <path className={LINE} d="M330 180L348 198" />
      <path className={LINE} d="M248 116H262" strokeDasharray="4 4" />
    </>
  )
}

/* ------------------------------------------------------------------ the service continuity page */

/** Saved data: the data, copied to a second place on a regular rhythm. */
function Backups() {
  return (
    <>
      <path className={TINT} d="M50 96a40 14 0 0 1 80 0v70a40 14 0 0 1-80 0Z" />
      <path className={LINE} d="M50 96a40 14 0 0 0 80 0M50 130a40 14 0 0 0 80 0" />
      <path className={PAPER} d="M270 126a40 14 0 0 1 80 0v70a40 14 0 0 1-80 0Z" strokeDasharray="5 4" />
      <path className={LINE} d="M270 126a40 14 0 0 0 80 0M270 160a40 14 0 0 0 80 0" strokeDasharray="5 4" />
      <path className={LINE} d="M138 146H262M250 134L264 146L250 158" strokeDasharray="5 4" />
      <Clock cx={200} cy={84} r={28} hands="up" />
    </>
  )
}

/** The plan stays usable when the service does not answer: a cloud crossed out, a printed sheet. */
function PaperFallback() {
  return (
    <>
      <path className={TINT} d="M74 176a32 32 0 0 1 4-62 44 44 0 0 1 84 6 30 30 0 0 1 4 56Z" />
      <path className={LINE} d="M58 198L178 82" strokeWidth="6" />
      <path className={LINE} d="M184 146H238M226 134L240 146L226 158" />
      <rect className={PAPER} x="252" y="44" width="116" height="180" rx="12" />
      {[0, 1, 2, 3].map((i) => (
        <g key={i}>
          <rect className={i === 1 ? SOLID : TINT} x="266" y={64 + i * 38} width="30" height="14" rx="5" />
          <path className={LINE} d={`M306 ${71 + i * 38}H352`} />
        </g>
      ))}
    </>
  )
}

/** Knowing whether the service runs: a status card, each line up, a pulse across the top. */
function Status() {
  return (
    <>
      <rect className={PAPER} x="60" y="40" width="280" height="200" rx="14" />
      <rect className={TINT} x="61" y="41" width="278" height="44" rx="13" />
      <path className={LINE} d="M80 64H130L142 48L158 80L170 64H320" />
      {[0, 1, 2].map((i) => {
        const y = 118 + i * 38
        return (
          <g key={i}>
            <circle className={SOLID} cx="94" cy={y} r="11" />
            <path className={TICK} d={`M88 ${y}L93 ${y + 5}L101 ${y - 5}`} strokeWidth="2.6" />
            <path className={LINE} d={`M120 ${y}H250`} />
            <rect className={TINT} x="276" y={y - 8} width="44" height="16" rx="8" />
          </g>
        )
      })}
    </>
  )
}

/** Not locked in: the data leaves in three ways, a file, a server of your own, the code. */
function NotLocked() {
  return (
    <>
      <rect className={PAPER} x="150" y="100" width="100" height="80" rx="12" />
      <rect className={SOLID} x="166" y="118" width="56" height="12" rx="5" />
      <rect className={TINT} x="166" y="142" width="68" height="12" rx="5" />
      <path className={PAPER} d="M40 40H84L106 62V114H40Z" />
      <path className={LINE} d="M84 40V62H106M52 80H94M52 96H84" />
      <rect className={TINT} x="170" y="214" width="60" height="22" rx="6" />
      <rect className={TINT} x="170" y="240" width="60" height="22" rx="6" />
      <circle className={SOLID} cx="184" cy="225" r="3" />
      <circle className={SOLID} cx="184" cy="251" r="3" />
      <path className={LINE} d="M304 108L284 134L304 160M340 108L360 134L340 160M328 100L316 168" strokeWidth="3.5" />
      <path className={LINE} d="M146 128L110 100M254 138H280M200 184V210" strokeDasharray="4 4" />
    </>
  )
}

/** The present limits of the hosted service: a gauge with its ceiling marked. */
function Ceiling() {
  return (
    <>
      <rect className={TINT} x="50" y="112" width="300" height="40" rx="20" />
      <rect className={SOLID} x="50" y="112" width="176" height="40" rx="20" />
      <path className={LINE} d="M290 84V180" strokeDasharray="5 4" />
      <path className={SOLID} d="M290 84H316L308 94L316 104H290Z" />
      <rect className={PAPER} x="150" y="200" width="100" height="26" rx="7" />
      <rect className={PAPER} x="150" y="230" width="100" height="26" rx="7" />
      <circle className={SOLID} cx="168" cy="213" r="4" />
      <circle className={SOLID} cx="168" cy="243" r="4" />
    </>
  )
}

/* ------------------------------------------------------------------ the prices page */

/** What is included: a gift box with its ribbon, small ticks around it. */
function Included() {
  return (
    <>
      <rect className={PAPER} x="110" y="130" width="180" height="116" rx="12" />
      <rect className={TINT} x="98" y="98" width="204" height="40" rx="10" />
      <path className={LINE} d="M200 98V246" />
      <path className={TINT} d="M200 98C168 50 142 84 200 98C258 84 232 50 200 98Z" />
      {[[62, 66], [338, 66], [338, 200]].map(([x, y]) => (
        <g key={`${x}-${y}`}>
          <circle className={SOLID} cx={x} cy={y} r="15" />
          <path className={TICK} d={`M${x - 7} ${y}L${x - 2} ${y + 5}L${x + 8} ${y - 6}`} strokeWidth="3" />
        </g>
      ))}
    </>
  )
}

/** The only safeguards: a barrier arm across the way, striped. */
function Barrier() {
  return (
    <>
      <rect className={PAPER} x="64" y="104" width="26" height="132" rx="8" />
      <rect className={PAPER} x="310" y="104" width="26" height="132" rx="8" />
      {[0, 1, 2, 3, 4].map((i) => (
        <rect key={i} className={i % 2 === 0 ? SOLID : TINT} x={90 + i * 44} y="138" width="44" height="24" />
      ))}
      <circle className={SOLID} cx="77" cy="90" r="9" />
      <circle className={TINT} cx="323" cy="90" r="9" />
      <path className={LINE} d="M40 236H360" />
    </>
  )
}

/** Why hosting is free today: a server and a heart. */
function FreeHosting() {
  return (
    <>
      {[0, 1, 2].map((i) => (
        <g key={i}>
          <rect className={PAPER} x="120" y={128 + i * 44} width="160" height="36" rx="9" />
          <circle className={SOLID} cx="142" cy={146 + i * 44} r="5" />
          <path className={LINE} d={`M162 ${146 + i * 44}H250`} />
        </g>
      ))}
      <path className={SOLID} d="M200 108C158 80 158 36 182 36C192 36 200 48 200 48C200 48 208 36 218 36C242 36 242 80 200 108Z" />
    </>
  )
}

/** What it does not do: a banner crossed out, in a page. */
function NoAds() {
  return (
    <>
      <rect className={PAPER} x="60" y="36" width="280" height="208" rx="14" />
      <path className={LINE} d="M60 66H340" />
      <circle className={TINT} cx="80" cy="51" r="4" />
      <circle className={TINT} cx="96" cy="51" r="4" />
      <rect className={TINT} x="84" y="98" width="232" height="52" rx="8" />
      <path className={LINE} d="M70 164L330 84" strokeWidth="5" />
      <path className={LINE} d="M84 176H300M84 196H260M84 216H210" />
      <circle className={SOLID} cx="320" cy="60" r="0" />
    </>
  )
}

/** Your data and your freedom: an open padlock and the way out. */
function DataFreedom() {
  return (
    <>
      <rect className={TINT} x="110" y="132" width="110" height="88" rx="14" />
      <path className={LINE} d="M130 132V108a35 35 0 0 1 66-16" />
      <circle className={SOLID} cx="165" cy="170" r="9" />
      <path className={LINE} d="M165 178V200" strokeWidth="4" />
      <path className={LINE} d="M230 176H340M322 158L340 176L322 194" strokeWidth="4" />
    </>
  )
}

/* ------------------------------------------------------------------ the training path page */

/** Step 1, setting up your space: a house with its door, and a plus. */
function SetUp() {
  return (
    <>
      <path className={TINT} d="M80 130L200 44L320 130V236H80Z" />
      <path className={PAPER} d="M170 236V170H230V236Z" />
      <circle className={SOLID} cx="318" cy="62" r="26" />
      <path className={TICK} d="M318 48V76M304 62H332" strokeWidth="4" />
    </>
  )
}

/** Step 3, opening registrations: a switch turned on, and the link beneath. */
function OpenSignups() {
  return (
    <>
      <rect className={SOLID} x="110" y="84" width="180" height="88" rx="44" />
      <circle className={PAPER} cx="246" cy="128" r="32" />
      <rect className={TINT} x="96" y="206" width="208" height="34" rx="17" />
      <path className={LINE} d="M122 223H220" />
    </>
  )
}

/** Step 4, following and completing: a bar that fills, people placed, two places open. */
function FollowUp() {
  return (
    <>
      <rect className={TINT} x="60" y="50" width="280" height="26" rx="13" />
      <rect className={SOLID} x="60" y="50" width="196" height="26" rx="13" />
      {[0, 1, 2, 3, 4].map((i) => (
        <Person key={i} x={84 + i * 58} y={120} open={i === 1 || i === 3} solid={i === 2} />
      ))}
      <path className={LINE} d="M50 196H350" strokeDasharray="4 4" />
      <rect className={PAPER} x="130" y="214" width="140" height="30" rx="8" />
      <path className={LINE} d="M150 229H250" />
    </>
  )
}

/** Step 5, writing to the volunteers: an envelope and what is in it. */
function WriteTo() {
  return (
    <>
      <rect className={PAPER} x="70" y="70" width="260" height="170" rx="14" />
      <path className={LINE} d="M70 86L200 176L330 86" />
      <rect className={TINT} x="104" y="190" width="90" height="12" rx="5" />
      <circle className={SOLID} cx="326" cy="70" r="20" />
      <path className={LINE} d="M92 218H170" />
    </>
  )
}

/* ------------------------------------------------------------------ the planning software page */

/** The principle in three steps: a plan, a link, a phone, joined by arrows. */
function ThreeSteps() {
  return (
    <>
      {[28, 150, 272].map((x, i) => (
        <rect key={x} className={i === 2 ? TINT : PAPER} x={x} y="76" width="100" height="128" rx="14" />
      ))}
      <path className={LINE} d="M44 108H112M44 130H112M44 152H100M60 100V164" strokeWidth="1.8" />
      <rect className={TINT} x="46" y="170" width="40" height="14" rx="5" />
      <path className={LINE} d="M176 140a10 10 0 0 1 10-10h14M224 140a10 10 0 0 1-10 10h-14M190 140H210" strokeWidth="4" />
      <rect className={PAPER} x="302" y="92" width="40" height="96" rx="10" />
      <path className={BLUE_TICK} d="M312 142L320 150L334 132" strokeWidth="3" />
      <path className={LINE} d="M132 140H146M254 140H268M258 130L268 140L258 150" />
    </>
  )
}

/** The frise: one lane per post, each shift a bar along the day. */
function Frise() {
  const lanes: [number, number][][] = [
    [[0, 90], [100, 80]],
    [[30, 100], [150, 70]],
    [[60, 120]],
  ]
  return (
    <>
      <path className={LINE} d="M60 50H350" />
      {[60, 130, 200, 270, 340].map((x) => (
        <path key={x} className={LINE} d={`M${x} 44V56`} />
      ))}
      {lanes.map((lane, r) => (
        <g key={r}>
          <circle className={r === 1 ? SOLID : TINT} cx="36" cy={96 + r * 56} r="12" />
          {lane.map(([dx, w], i) => (
            <rect key={i} className={r === 1 && i === 0 ? SOLID : TINT} x={62 + dx} y={82 + r * 56} width={w} height="28" rx="8" />
          ))}
        </g>
      ))}
      <rect className={LINE} x="262" y="82" width="60" height="28" rx="8" strokeDasharray="4 3" />
    </>
  )
}

/** For the volunteer: a link, no account, no app. */
function NoAccount() {
  return (
    <>
      <rect className={PAPER} x="130" y="16" width="140" height="248" rx="24" />
      <path className={LINE} d="M176 32H224" />
      <rect className={TINT} x="150" y="52" width="100" height="26" rx="13" />
      <path className={LINE} d="M164 65H226" />
      <circle className={LINE} cx="200" cy="124" r="14" strokeDasharray="3 3" />
      <path className={LINE} d="M174 162C174 148 226 148 226 162Z" strokeDasharray="3 3" />
      <path className={LINE} d="M168 176L232 106" strokeWidth="5" />
      <rect className={SOLID} x="160" y="204" width="80" height="30" rx="15" />
    </>
  )
}

/** Before the event: the grid of shifts, the open ones dashed. */
function GapsGrid() {
  const open = new Set(["0-2", "1-0", "2-3"])
  return (
    <>
      {[0, 1, 2].map((r) =>
        [0, 1, 2, 3].map((c) => {
          const gap = open.has(`${r}-${c}`)
          return <rect key={`${r}-${c}`} className={gap ? LINE : (r + c) % 2 === 0 ? SOLID : TINT} x={36 + c * 88} y={46 + r * 72} width="74" height="56" rx="10" strokeDasharray={gap ? "5 4" : undefined} />
        }),
      )}
      <circle className={SOLID} cx="360" cy="246" r="0" />
    </>
  )
}

/** The day itself: the printed sheet, and the page on a phone. */
function DayOf() {
  return (
    <>
      <rect className={PAPER} x="30" y="36" width="190" height="208" rx="12" />
      <rect className={SOLID} x="48" y="54" width="70" height="10" rx="5" />
      {[0, 1, 2, 3, 4].map((i) => (
        <g key={i}>
          <rect className={TINT} x="48" y={80 + i * 32} width="34" height="14" rx="5" />
          <path className={LINE} d={`M94 ${87 + i * 32}H198`} />
        </g>
      ))}
      <rect className={PAPER} x="256" y="36" width="116" height="208" rx="22" />
      <path className={LINE} d="M296 52H332" />
      {[0, 1, 2].map((i) => (
        <g key={i}>
          <circle className={i === 2 ? LINE : SOLID} cx="280" cy={96 + i * 46} r="10" strokeDasharray={i === 2 ? "3 3" : undefined} />
          <path className={LINE} d={`M300 ${96 + i * 46}H350`} />
        </g>
      ))}
    </>
  )
}

/* ------------------------------------------------------------------ the citation page */

/** The name: a name tag, with the logo and the exact name. */
function NameTag() {
  return (
    <>
      <rect className={PAPER} x="80" y="70" width="240" height="140" rx="16" />
      <circle className={PAPER} cx="200" cy="70" r="10" />
      <rect className={TINT} x="81" y="71" width="238" height="40" rx="15" />
      <rect className={SOLID} x="108" y="132" width="44" height="44" rx="11" />
      <path className={TICK} d="M118 146H142M118 154H142M118 162H134" strokeWidth="3" />
      <path className={LINE} d="M170 144H290M170 162H250" />
    </>
  )
}

/** Descriptions to take over as they are: a quotation, a copy icon. */
function Quotation() {
  return (
    <>
      <rect className={PAPER} x="50" y="46" width="300" height="188" rx="16" />
      <path className={SOLID} d="M84 126C84 98 96 86 114 84V96C106 98 102 104 102 112H114V132H84ZM132 126C132 98 144 86 162 84V96C154 98 150 104 150 112H162V132H132Z" />
      <path className={LINE} d="M84 160H316M84 182H280M84 204H220" />
      <rect className={TINT} x="296" y="190" width="38" height="30" rx="6" />
      <rect className={PAPER} x="286" y="180" width="38" height="30" rx="6" />
    </>
  )
}

/** The facts, each with the page that backs it: a list with ticks and links. */
function Facts() {
  return (
    <>
      <rect className={PAPER} x="60" y="36" width="280" height="208" rx="14" />
      {[0, 1, 2, 3].map((i) => {
        const y = 78 + i * 44
        return (
          <g key={i}>
            <circle className={SOLID} cx="92" cy={y} r="12" />
            <path className={TICK} d={`M85 ${y}L90 ${y + 5}L99 ${y - 6}`} strokeWidth="3" />
            <path className={LINE} d={`M118 ${y}H240`} />
            <path className={LINE} d={`M280 ${y + 4}a8 8 0 0 1 0-16h8M304 ${y - 12}a8 8 0 0 1 0 16h-8M284 ${y - 4}H308`} />
          </g>
        )
      })}
    </>
  )
}

/** What not to write: sentences, one struck out. */
function NotToWrite() {
  return (
    <>
      <rect className={PAPER} x="60" y="40" width="280" height="200" rx="14" />
      <path className={LINE} d="M86 82H312M86 112H280" />
      <path className={LINE} d="M86 150H312" strokeWidth="5" />
      <path className={LINE} d="M86 150H312M86 182H260M86 208H220" />
      <circle className={SOLID} cx="324" cy="150" r="18" />
      <path className={TICK} d="M316 142L332 158M332 142L316 158" strokeWidth="3.4" />
    </>
  )
}

/** The logo: the mark, with its clear space marked. */
function LogoMark() {
  return (
    <>
      <rect className={LINE} x="116" y="56" width="168" height="168" rx="18" strokeDasharray="6 5" />
      <rect className={SOLID} x="152" y="92" width="96" height="96" rx="22" />
      <rect className={TINT} x="172" y="116" width="40" height="10" rx="5" />
      <rect className={TINT} x="180" y="136" width="48" height="10" rx="5" />
      <rect className={TINT} x="172" y="156" width="36" height="10" rx="5" />
    </>
  )
}

/** Contact and source code: a letter, and the code. */
function ContactAndCode() {
  return (
    <>
      <rect className={PAPER} x="40" y="86" width="150" height="108" rx="12" />
      <path className={LINE} d="M40 100L115 156L190 100" />
      <rect className={PAPER} x="218" y="70" width="142" height="140" rx="14" />
      <path className={LINE} d="M262 118L242 140L262 162M316 118L336 140L316 162M298 108L280 172" strokeWidth="3.5" />
    </>
  )
}

/* ------------------------------------------------------------------ the village fête page */

/** Taking up last year's edition: two calendars, the dates shifted. */
function LastYear() {
  return (
    <>
      <rect className={PAPER} x="28" y="56" width="140" height="150" rx="12" strokeDasharray="5 4" />
      <rect className={PAPER} x="232" y="56" width="140" height="150" rx="12" />
      <rect className={TINT} x="233" y="57" width="138" height="30" rx="11" />
      {[0, 1, 2].map((r) =>
        [0, 1, 2].map((c) => (
          <rect key={`${r}-${c}`} className={r === 1 && c > 0 ? SOLID : LINE} x={46 + c * 38} y={80 + r * 40} width="26" height="26" rx="6" strokeDasharray="3 3" />
        )),
      )}
      {[0, 1, 2].map((r) =>
        [0, 1, 2].map((c) => (
          <rect key={`b${r}-${c}`} className={r === 1 && c < 2 ? SOLID : TINT} x={250 + c * 38} y={100 + r * 36} width="26" height="24" rx="6" />
        )),
      )}
      <path className={LINE} d="M174 130H226M214 118L228 130L214 142" strokeWidth="3.5" />
    </>
  )
}

/** Reaching the whole village: a link at the centre, rings, people all around. */
function WholeVillage() {
  const ring = [[200, 52], [276, 80], [310, 148], [270, 214], [130, 214], [90, 148], [124, 80]]
  return (
    <>
      <circle className={LINE} cx="200" cy="140" r="64" strokeDasharray="5 5" />
      <circle className={LINE} cx="200" cy="140" r="104" strokeDasharray="5 5" />
      <circle className={SOLID} cx="200" cy="140" r="26" />
      <path className={TICK} d="M190 146L210 134M186 138a7 7 0 0 1 7-7h5M214 142a7 7 0 0 1-7 7h-5" strokeWidth="3.4" />
      {ring.map(([x, y], i) => (
        <circle key={i} className={i % 2 === 0 ? SOLID : TINT} cx={x} cy={y} r="11" />
      ))}
    </>
  )
}

/** One person in charge of the bar: a person with a flag behind a counter. */
function BarLead() {
  return (
    <>
      <Person x={200} y={84} solid />
      <Flag x={254} y={130} solid />
      <rect className={PAPER} x="90" y="156" width="220" height="64" rx="10" />
      <path className={LINE} d="M90 180H310" />
      <path className={TINT} d="M118 130H142L138 156H122Z" />
      <path className={TINT} d="M156 134H178L175 156H159Z" />
      <path className={LINE} d="M70 220H330" />
    </>
  )
}

/** The weekend: two days side by side, the shifts as bars. */
function TwoDays() {
  const bars = [[0, 90, 1], [24, 60, 0], [48, 100, 1], [72, 70, 1], [96, 84, 0]]
  return (
    <>
      {[44, 224].map((x, d) => (
        <g key={x}>
          <rect className={PAPER} x={x} y="26" width="132" height="228" rx="12" />
          <rect className={d === 0 ? TINT : SOLID} x={x + 10} y="36" width="112" height="22" rx="7" />
          {bars.map(([dy, w, f], i) => (
            <rect key={i} className={f ? TINT : LINE} x={x + 12} y={72 + dy * 1.6} width={Math.min(w, 108)} height="18" rx="5" strokeDasharray={f ? undefined : "4 3"} />
          ))}
        </g>
      ))}
    </>
  )
}

const SCENES: Record<string, Record<string, React.ReactNode>> = {
  "/fonctionnalites": {
    "les-grands-evenements-en-beta": <BigEvents />,
    "apres-l-evenement": <AfterEvent />,
    "a-l-image-de-votre-association": <YourImage />,
    "un-outil-sur-lequel-compter": <Reliable />,
    "se-former": <Learn />,
    "ce-que-benevol-app-ne-fait-pas-volontairement": <NotDone />,
  },
  "/benevoles-festival": {
    "un-festival-type-sur-trois-jours": <ThreeDays />,
    "des-nuits-courtes-sans-erreur-d-horaire": <ShortNights />,
    "les-t-shirts-la-convention-et-l-acces-au-site": <ShirtAndRules />,
    "pendant-le-festival": <CheckIn />,
  },
  "/benevoles-manifestation-sportive": {
    "une-matinee-de-course-type": <RaceCourse />,
    "chaque-signaleur-a-son-carrefour": <Crossroads />,
    "le-depart-est-decale-d-une-heure": <LaterStart />,
    "apres-la-course": <AfterRace />,
  },
  "/benevoles-mairie-commune": {
    "une-edition-type": <FetePlan />,
    "un-lien-par-societe-locale": <LinkPerClub />,
    "le-jour-de-la-fete": <PrintedSheet />,
    "vos-donnees-et-le-logiciel": <OpenAndData />,
  },
  "/planning-permanences-benevoles": {
    "une-saison-type": <Season />,
    "decrire-la-permanence-une-fois": <DescribeOnce />,
    "les-jours-feries-et-les-fermetures": <Closures />,
    "ce-que-voient-les-benevoles": <VolunteerView />,
    "changer-en-cours-de-saison": <ChangeMidSeason />,
    "une-equipe-qui-tourne": <Rotation />,
  },
  "/tableur-ou-outil-dedie": {
    "ce-que-la-combinaison-fait-bien": <SheetAndChat />,
    "ce-qui-devient-plus-lourd-quand-l-evenement-grandit": <HeavySheet />,
    "ce-qu-un-outil-dedie-change": <Dedicated />,
    "pour-decider": <Decide />,
  },
  "/logiciel-libre-benevoles": {
    "en-bref": <InShort />,
    "ce-que-libre-veut-dire-ici": <FreeMeans />,
    "ce-que-l-outil-couvre": <Covers />,
    "ce-qu-il-laisse-a-d-autres-outils": <LeavesOut />,
    "comment-le-projet-vit": <ProjectLife />,
    "signaler-un-probleme-proposer-une-amelioration": <ReportIdea />,
  },
  "/continuite-du-service": {
    "vos-donnees-sont-sauvegardees-et-restent-recuperables": <Backups />,
    "votre-planning-reste-utilisable-meme-si-le-service-ne-repond-pas": <PaperFallback />,
    "savoir-si-le-service-fonctionne": <Status />,
    "le-logiciel-ne-vous-enferme-pas": <NotLocked />,
    "les-limites-actuelles-du-service-heberge": <Ceiling />,
  },
  "/tarifs": {
    "ce-qui-est-compris": <Included />,
    "les-seuls-garde-fous": <Barrier />,
    "pourquoi-l-hebergement-est-gratuit-aujourd-hui": <FreeHosting />,
    "ce-que-benevol-app-ne-fait-pas": <NoAds />,
    "vos-donnees-et-votre-liberte": <DataFreedom />,
  },
  "/se-former": {
    "1-mettre-en-place-votre-espace": <SetUp />,
    "2-preparer-le-planning": <Season />,
    "3-ouvrir-les-inscriptions": <OpenSignups />,
    "4-suivre-et-completer": <FollowUp />,
    "5-ecrire-aux-benevoles": <WriteTo />,
    "6-le-jour-j": <CheckIn />,
    "7-le-bilan": <AfterEvent />,
    "aller-plus-loin": <Learn />,
  },
  "/logiciel-planning-benevoles": {
    "le-principe-en-trois-etapes": <ThreeSteps />,
    "pour-l-organisateur-postes-creneaux-et-frise": <Frise />,
    "pour-le-benevole-un-lien-sans-compte-ni-application": <NoAccount />,
    "avant-l-evenement-voir-ou-il-manque-du-monde": <GapsGrid />,
    "le-jour-j-feuilles-imprimees-et-page-sur-le-telephone": <DayOf />,
    "apres-l-evenement-heures-attestation-et-exports": <AfterEvent />,
    "un-outil-sur-lequel-compter": <Reliable />,
  },
  "/citer": {
    "le-nom": <NameTag />,
    "des-descriptions-a-reprendre": <Quotation />,
    "les-faits": <Facts />,
    "ce-que-benevol-app-n-est-pas": <NotDone />,
    "a-ne-pas-ecrire": <NotToWrite />,
    "logo": <LogoMark />,
    "contact-et-code-source": <ContactAndCode />,
  },
  "/benevoles-fete-de-village": {
    "une-edition-type": <VillageFete />,
    "reprendre-l-edition-de-l-an-dernier": <LastYear />,
    "toucher-tout-le-village-pas-seulement-le-comite": <WholeVillage />,
    "une-responsable-pour-la-buvette": <BarLead />,
    "le-week-end-de-la-fete": <TwoDays />,
  },
  "/pour-qui": {
    "une-fete-de-village": <VillageFete />,
    "un-festival-sur-plusieurs-jours": <FestivalDays />,
    "une-course-ou-une-manifestation-sportive": <RaceCourse />,
    "une-fete-communale-ou-un-forum-des-associations": <Forum />,
    "des-permanences-toute-l-annee": <Season />,
    "une-autre-situation": <SomethingElse />,
  },
}

/** The drawing of a section of a content page, by the page's path and the id of the heading, or null. */
export function sectionPicture(path: string, id: string): React.ReactNode {
  const scene = SCENES[path]?.[id]
  if (!scene) return null
  return (
    <svg viewBox="0 0 400 280" aria-hidden="true" focusable="false" className="h-auto w-full max-w-lg rounded-2xl" strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round">
      <rect x="1.5" y="1.5" width="397" height="277" rx="18" className="fill-blue-50 stroke-blue-100 forced-colors:fill-[Canvas] forced-colors:stroke-[CanvasText]" strokeWidth={1.5} />
      {scene}
    </svg>
  )
}
