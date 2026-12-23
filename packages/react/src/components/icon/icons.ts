/**
 * The icon set: drawn for hayzoUI on a 24 grid, nothing traced or converted from another set.
 *
 * One logic for all of them:
 *   - strokes only, 1.75 wide, round caps and joins, live area 2.75…21.25, container corners 2.5
 *   - a point is a nuqta: the rhombic dot of Arabic calligraphy, filled, never a circle
 *   - glyphs are drawn for a left-to-right interface; `mirror` says what happens in a right-to-left one
 *
 * `mirror` follows the research corpus (icons/mirror-rules, corpus status needs-review): `rule` is the id of the rule
 * there, `reason` says it in a sentence. `auto` = flipped in RTL. `never` = the same drawing in both directions.
 */
export type IconMirror = 'auto' | 'never'

export interface IconDefinition {
  /** Stroked path data. */
  readonly d: string
  /** Filled path data: the nuqta points. */
  readonly dots?: string
  readonly mirror: IconMirror
  /** Id of the mirroring rule in the corpus. */
  readonly rule: string
  readonly reason: string
}

/** A rhombic dot centred on (x, y). */
const nuqta = (x: number, y: number, r: number): string => `M${x} ${Math.round((y - r) * 100) / 100}l${r} ${r} ${-r} ${r} ${-r} ${-r}z`
const circle = (x: number, y: number, r: number): string => `M${x + r} ${y}a${r} ${r} 0 1 1 ${-2 * r} 0 ${r} ${r} 0 0 1 ${2 * r} 0z`

/** Two overlapped squares: the eight-pointed khatam, which also reads as a gear. */
const khatam = (radius: number): string => {
  const inner = (radius * Math.cos(Math.PI / 4)) / Math.cos(Math.PI / 8)
  const points = Array.from({ length: 16 }, (_, i) => {
    const r = i % 2 === 0 ? radius : inner
    const angle = (i * Math.PI) / 8
    return `${(12 + r * Math.sin(angle)).toFixed(2)} ${(12 - r * Math.cos(angle)).toFixed(2)}`
  })
  return `M${points.join('L')}z`
}

const READING = 'Points along the reading direction: backward is where reading came from.'
const VERTICAL = 'Vertical or symmetric: a flip changes nothing.'
const OBJECT = 'A real object looks the same everywhere.'

const flips = (rule: string, reason: string) => ({ mirror: 'auto', rule, reason }) as const
const stays = (rule: string, reason: string) => ({ mirror: 'never', rule, reason }) as const
const define = <N extends string>(icons: Record<N, IconDefinition>): Readonly<Record<N, IconDefinition>> => icons

const TRAY = 'M4 16.5V18a2.5 2.5 0 0 0 2.5 2.5h11A2.5 2.5 0 0 0 20 18v-1.5'

export const ICONS = define({
  // Direction. `start` and `end` are sides of the line, so no caller ever chooses left or right.
  'chevron-start': { d: 'M14.5 5.5 8 12l6.5 6.5', ...flips('back-forward-navigation', READING) },
  'chevron-end': { d: 'M9.5 5.5 16 12l-6.5 6.5', ...flips('back-forward-navigation', READING) },
  'chevron-up': { d: 'M5.5 14.5 12 8l6.5 6.5', ...stays('vertical-and-symmetric', VERTICAL) },
  'chevron-down': { d: 'M5.5 9.5 12 16l6.5-6.5', ...stays('vertical-and-symmetric', VERTICAL) },
  'chevrons-up-down': { d: 'M7.5 9.5 12 5l4.5 4.5M7.5 14.5 12 19l4.5-4.5', ...stays('vertical-and-symmetric', VERTICAL) },
  'arrow-start': { d: 'M20.5 12h-17M10 5.5 3.5 12l6.5 6.5', ...flips('back-forward-navigation', READING) },
  'arrow-end': { d: 'M3.5 12h17M14 5.5l6.5 6.5-6.5 6.5', ...flips('back-forward-navigation', READING) },
  'arrow-up': { d: 'M12 20.5v-17M5.5 10 12 3.5l6.5 6.5', ...stays('vertical-and-symmetric', VERTICAL) },
  'arrow-down': { d: 'M12 3.5v17M5.5 14l6.5 6.5 6.5-6.5', ...stays('vertical-and-symmetric', VERTICAL) },
  'external-link': { d: 'M11 5H6.5A2.5 2.5 0 0 0 4 7.5v10A2.5 2.5 0 0 0 6.5 20h10a2.5 2.5 0 0 0 2.5-2.5V13M11.5 12.5l9-9M14.5 3.5h6v6', ...flips('diagonal-arrows', 'The arrow leaves toward the end side of the line.') },
  undo: { d: 'M4 5v5.5h5.5M4.6 10.3C6.6 7 9.4 5.5 12.5 5.5c4.6 0 8 3.4 8 7.8 0 3.3-1.9 5.7-4.7 6.9', ...flips('undo-redo', 'Undo goes back in a linear history, so it points to where reading came from.') },
  redo: { d: 'M20 5v5.5h-5.5M19.4 10.3C17.4 7 14.6 5.5 11.5 5.5c-4.6 0-8 3.4-8 7.8 0 3.3 1.9 5.7 4.7 6.9', ...flips('undo-redo', 'Redo goes forward in a linear history, along the reading direction.') },
  reply: { d: 'M9.5 5l-6 6 6 6M3.5 11H13c4.5 0 7.2 2.7 7.5 8', ...flips('reply-forward-mail', 'Reply points back toward the sender, at the start side.') },

  // Marks.
  close: { d: 'M5.5 5.5l13 13M18.5 5.5l-13 13', ...stays('vertical-and-symmetric', VERTICAL) },
  check: { d: 'M4 12.8l5.2 5.2L20 6.5', ...stays('checkmark', 'A universal mark with one shape.') },
  plus: { d: 'M12 4v16M4 12h16', ...stays('vertical-and-symmetric', VERTICAL) },
  minus: { d: 'M4 12h16', ...stays('vertical-and-symmetric', VERTICAL) },
  more: { d: '', dots: nuqta(5, 12, 2) + nuqta(12, 12, 2) + nuqta(19, 12, 2), ...stays('vertical-and-symmetric', VERTICAL) },
  menu: { d: 'M4 6h16M4 12h16M4 18h16', ...stays('vertical-and-symmetric', VERTICAL) },
  refresh: { d: 'M19.9 13.4A8.08 8.08 0 1 1 18.5 7.2M18.5 2.75V7.2H14', ...stays('refresh-sync-rotate', 'Clockwise is clockwise in every script.') },

  // Actions.
  search: { d: `${circle(10.5, 10.5, 6.75)}M15.5 15.5l5 5`, ...stays('search-magnifier', 'The handle shows a right hand holding the glass, not a direction.') },
  edit: { d: 'M4 20l1-4.6L15.9 4.5a2 2 0 0 1 2.8 0l.8.8a2 2 0 0 1 0 2.8L8.6 19 4 20zM13.6 6.8l3.6 3.6', ...stays('right-hand-tools', 'The slant shows a right hand holding the pencil.') },
  trash: { d: 'M4 6.5h16M9 6.5V4.75c0-.75.5-1.25 1.25-1.25h3.5c.75 0 1.25.5 1.25 1.25V6.5M6 6.5l.9 12a2.2 2.2 0 0 0 2.2 2h5.8a2.2 2.2 0 0 0 2.2-2l.9-12M10 11v5M14 11v5', ...stays('physical-objects', OBJECT) },
  copy: { d: 'M11 8.5h7a2.5 2.5 0 0 1 2.5 2.5v7a2.5 2.5 0 0 1-2.5 2.5h-7A2.5 2.5 0 0 1 8.5 18v-7A2.5 2.5 0 0 1 11 8.5zM15.5 8.5V6A2.5 2.5 0 0 0 13 3.5H6A2.5 2.5 0 0 0 3.5 6v7A2.5 2.5 0 0 0 6 15.5h2.5', ...stays('copy-duplicate', 'Stacked sheets carry no direction.') },
  download: { d: `M12 3.5V15M7 10l5 5 5-5${TRAY}`, ...stays('vertical-and-symmetric', VERTICAL) },
  upload: { d: `M12 15V3.5M7 8.5l5-5 5 5${TRAY}`, ...stays('vertical-and-symmetric', VERTICAL) },
  print: { d: 'M7 8.5v-5h10v5M7 17H5.5a2 2 0 0 1-2-2v-4.5a2 2 0 0 1 2-2h13a2 2 0 0 1 2 2V15a2 2 0 0 1-2 2H17M7 13.5h10v7H7z', ...stays('physical-objects', OBJECT) },
  filter: { d: 'M3.5 4.5h17L14 12.5v5.2L10 20v-7.5z', ...stays('vertical-and-symmetric', VERTICAL) },
  sort: { d: 'M4 6h16M4 12h11M4 18h6', ...flips('sort-lines', 'The bars are lines of text that start where Arabic lines start.') },
  settings: { d: khatam(9.4) + circle(12, 12, 2.9), ...stays('vertical-and-symmetric', VERTICAL) },

  // Status. Four different outlines, so the state is readable without colour.
  info: { d: `${circle(12, 12, 8.75)}M12 11.25v5.25`, dots: nuqta(12, 7.6, 1.35), ...stays('non-directional', VERTICAL) },
  success: { d: `${circle(12, 12, 8.75)}M7.9 12.4l2.9 2.9 5.4-5.8`, ...stays('checkmark', 'A universal mark with one shape.') },
  warning: { d: 'M10.25 4.5a2 2 0 0 1 3.5 0l7.15 12.6a2 2 0 0 1-1.75 3H4.85a2 2 0 0 1-1.75-3zM12 9v4.25', dots: nuqta(12, 16.7, 1.35), ...stays('non-directional', VERTICAL) },
  error: { d: 'M8.4 3.5h7.2l4.9 4.9v7.2l-4.9 4.9H8.4l-4.9-4.9V8.4zM9 9l6 6M15 9l-6 6', ...stays('vertical-and-symmetric', VERTICAL) },

  // Things.
  calendar: { d: 'M6 5h12a2.5 2.5 0 0 1 2.5 2.5V18a2.5 2.5 0 0 1-2.5 2.5H6A2.5 2.5 0 0 1 3.5 18V7.5A2.5 2.5 0 0 1 6 5zM3.5 10h17M8 3v4M16 3v4', dots: nuqta(8, 15.25, 1.3) + nuqta(12, 15.25, 1.3) + nuqta(16, 15.25, 1.3), ...stays('calendar', 'Drawn without a marked day, so the page is symmetric.') },
  clock: { d: `${circle(12, 12, 8.75)}M12 7v5.2l3.6 2.3`, ...stays('clock-time', 'Clocks turn clockwise everywhere.') },
  user: { d: `${circle(12, 7.75, 4)}M4.5 20.5c.6-4 3.6-6 7.5-6s6.9 2 7.5 6`, ...stays('non-directional', VERTICAL) },
  users: { d: `${circle(9, 8.5, 3.5)}M2.75 20c.5-3.6 3-5.5 6.25-5.5s5.75 1.9 6.25 5.5M15.5 5.2a3.5 3.5 0 0 1 0 6.6M17.5 14.9c2.1.7 3.4 2.4 3.75 5.1`, ...stays('non-directional', 'Who stands in front says nothing about reading order.') },
  phone: { d: 'M7.6 3.8l2.6 4.4-2 2.2c1.1 2.3 3.1 4.3 5.4 5.4l2.2-2 4.4 2.6c-.2 2.6-2 4.1-4.2 4.1C9.6 20.2 3.8 14.4 3.5 8c0-2.2 1.5-4 4.1-4.2z', ...stays('phone-handset', 'The handset is an object. An arrow added to it would follow reading direction.') },
  mail: { d: 'M5.5 5h13A2.5 2.5 0 0 1 21 7.5v9a2.5 2.5 0 0 1-2.5 2.5h-13A2.5 2.5 0 0 1 3 16.5v-9A2.5 2.5 0 0 1 5.5 5zM3.6 7l8.4 6.5L20.4 7', ...stays('physical-objects', OBJECT) },
  eye: { d: `M2.75 12C5 7.9 8.2 5.75 12 5.75S19 7.9 21.25 12C19 16.1 15.8 18.25 12 18.25S5 16.1 2.75 12z${circle(12, 12, 2.9)}`, ...stays('vertical-and-symmetric', VERTICAL) },
  'eye-off': { d: 'M2.75 9.25c2.3 3.8 5.4 5.75 9.25 5.75s6.95-1.95 9.25-5.75M12 15v3.75M6.2 13.1l-1.9 3M17.8 13.1l1.9 3', ...stays('vertical-and-symmetric', 'A closed eye instead of a slash, so nothing here has a slant to keep.') },
  lock: { d: 'M7 10.5h10a2.5 2.5 0 0 1 2.5 2.5v5a2.5 2.5 0 0 1-2.5 2.5H7A2.5 2.5 0 0 1 4.5 18v-5A2.5 2.5 0 0 1 7 10.5zM8 10.5v-3a4 4 0 0 1 8 0v3', dots: nuqta(12, 15.5, 1.7), ...stays('physical-objects', OBJECT) },
  home: { d: 'M3.5 11.5 12 4l8.5 7.5M5.75 9.6V18a2.5 2.5 0 0 0 2.5 2.5h7.5a2.5 2.5 0 0 0 2.5-2.5V9.6M10 20.5v-5h4v5', ...stays('vertical-and-symmetric', VERTICAL) },

  // Selling.
  cart: { d: 'M2.75 4h2.2a1 1 0 0 1 1 .8l1.9 9.2a2 2 0 0 0 2 1.6h7.1a2 2 0 0 0 2-1.5l1.8-6.6H6.5', dots: nuqta(10, 19.4, 1.8) + nuqta(17, 19.4, 1.8), ...stays('cart-bag', OBJECT) },
  receipt: { d: 'M5 3.5h14v17l-2.35-1.8-2.35 1.8-2.3-1.8-2.3 1.8-2.35-1.8L5 20.5zM8.5 8h7M8.5 12h4', ...flips('document-with-text', 'The lines on the paper are text and start where Arabic lines start.') },
  cash: { d: `M4.75 6h14.5a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H4.75a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2z${circle(12, 12, 2.75)}`, dots: nuqta(6.25, 12, 1.2) + nuqta(17.75, 12, 1.2), ...stays('currency-signs', 'Money is not flipped. No currency sign is drawn on it: the sign is text and belongs to the amount.') },
  card: { d: 'M5.25 5h13.5a2.5 2.5 0 0 1 2.5 2.5v9a2.5 2.5 0 0 1-2.5 2.5H5.25a2.5 2.5 0 0 1-2.5-2.5v-9A2.5 2.5 0 0 1 5.25 5zM2.75 9.75h18.5M6.5 15h4', ...stays('physical-objects', 'A bank card has the same layout everywhere.') },
  barcode: { d: 'M3.75 5v14M7.25 5v14M8.75 5v14M12.25 5v14M16 5v14M17.25 5v14M20.25 5v14', ...stays('codes-barcode-qr', 'A flipped code is another code.') },
})

export type IconName = keyof typeof ICONS

/** Every name in the set, in drawing order. For galleries and pickers. */
export const ICON_NAMES = Object.keys(ICONS) as readonly IconName[]
