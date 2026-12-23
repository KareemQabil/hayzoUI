import type { AtomContract } from '../contracts'

const RECIPE = 'components/text/text.css'
const CONTEXTS = ['erp-compact', 'pos-touch', 'saas-responsive']
const EVIDENCE = 'Unit-verified in jsdom; looked at in Chromium. Not checked with a screen reader or in another browser'

/** The fields that are the same for every inline value: one element, no variants, no keyboard. */
const value = (contract: Pick<AtomContract, 'id' | 'purpose' | 'nonGoals' | 'element' | 'direction' | 'limitations' | 'tests'> & Partial<AtomContract>): AtomContract => ({
  version: '0.1.0',
  accessibleName: 'Its text.',
  anatomy: ['root'],
  variants: {},
  states: ['value', 'no value → fallback', 'data-invalid: shown as it came, reported in the console'],
  keyboard: [],
  aria: [],
  recipe: RECIPE,
  supportedContexts: CONTEXTS,
  ...contract,
  limitations: [EVIDENCE, ...contract.limitations],
})

const CUTTING = [
  'With `truncate` and `lines` the native tooltip appears for a pointer only; a sighted keyboard user needs another way to the full text (a detail page, a wrapped layout)',
  'The amount of tashkeel, and so the line height, is read from string children only',
  '`lines` clips the block axis: with the three interface families a last line keeps its marks, another family needs its own check',
  '`lines` on a text whose direction is not the interface’s: the ellipsis is drawn in the 1em beside the box, so a container without that much padding or gap clips it or overflows by it',
]

export const TEXT_CONTRACT: AtomContract = {
  id: 'atomic.text',
  version: '0.1.0',
  purpose: 'Body text whose mixed scripts, tashkeel and cutting are right without configuration.',
  nonGoals: ['Rich text and Markdown', 'Editing', 'A copy button'],
  element: 'p by default; `as` chooses another',
  accessibleName: 'Its full text, also when it is cut.',
  anatomy: ['root', 'short', 'full'],
  variants: { size: ['sm', 'md', 'lg'], weight: ['regular', 'medium', 'strong'], tone: ['neutral', 'muted', 'accent', 'danger'], truncate: ['line', 'lines', 'characters'] },
  states: ['whole', 'cut', 'data-tashkeel some | full'],
  keyboard: [],
  aria: ['cut by characters: the short form is aria-hidden and the full text is visually hidden'],
  direction: '`dir` on the root from the dominant script of string children; alignment from the scope’s mixedScriptAlignment. Without letters it inherits.',
  recipe: RECIPE,
  supportedContexts: CONTEXTS,
  limitations: [EVIDENCE, ...CUTTING, 'Element children take the interface’s direction: use AutoText for a foreign part among them', 'No `success` and `warning` tones: the semantic tokens have no colour for them'],
  tests: ['TX-01', 'TX-02', 'TX-03', 'TX-04', 'TX-05', 'TX-06', 'TX-07', 'TX-08', 'TX-09', 'TX-10', 'TX-40', 'TX-41', 'TX-42', 'TX-43', 'TX-32', 'TX-34', 'TX-35', 'TX-39', 'TX-44'],
}

export const HEADING_CONTRACT: AtomContract = {
  ...TEXT_CONTRACT,
  id: 'atomic.heading',
  purpose: 'A heading: its level is its place in the outline, its size is a separate choice.',
  nonGoals: ['Choosing the level from how big it looks'],
  element: 'h1 … h6 from `level`',
  aria: ['native heading role and level', ...TEXT_CONTRACT.aria],
  limitations: [EVIDENCE, ...CUTTING, 'The two larger sizes are ratios of one title size: there is no type scale in the semantic tokens'],
  tests: ['TX-06', 'TX-11', 'TX-40', 'TX-41', 'TX-42', 'TX-43', 'TX-35'],
}

export const AUTO_TEXT_CONTRACT: AtomContract = value({
  id: 'atomic.auto-text',
  purpose: 'Free text of unknown language: line direction from the dominant script, foreign runs isolated. No look of its own.',
  nonGoals: ['Styling (use Text)', 'A value known to be left to right (use LtrIsland)'],
  element: 'span by default; `as` chooses another',
  states: ['text', 'text with a Highlight'],
  direction: 'As Text. An inline AutoText is an isolate; a block one is aligned by mixedScriptAlignment.',
  limitations: ['The language of a foreign run is not known, so no `lang` is written on it', 'Text that arrives in pieces may change direction once: createStreamDirection in @hayzo/arabic/text is made for that'],
  tests: ['TX-12', 'TX-13', 'TX-14', 'TX-40', 'TX-42', 'TX-43', 'TX-32'],
})

export const HIGHLIGHT_CONTRACT: AtomContract = value({
  id: 'atomic.highlight',
  purpose: 'Mark the matched parts of a text, on its original characters.',
  nonGoals: ['Searching or ranking a list (use the search module)'],
  element: 'bdi > mark',
  anatomy: ['root', 'mark'],
  states: ['with matches', 'without matches'],
  aria: ['native mark role; most screen readers do not announce it, so the match count belongs to the search field'],
  direction: 'As AutoText. A mark that crosses from one script to the other becomes two marks.',
  limitations: ['Marking part of a word keeps its joining because a mark adds no box; that was checked in Chromium only', 'A mark inside «لا» cannot split the ligature: it is drawn in one colour'],
  tests: ['TX-15', 'TX-16', 'TX-17', 'TX-40', 'TX-42', 'TX-43', 'TX-32', 'TX-33', 'TX-38'],
})

export const LTR_ISLAND_CONTRACT: AtomContract = value({
  id: 'atomic.ltr-island',
  purpose: 'Keep an identifier, code, email, URL, path or phone number in its own order inside any text.',
  nonGoals: ['Formatting a phone number or an IBAN (their modules do)', 'Free text (use AutoText)'],
  element: 'bdi[dir=ltr][translate=no]',
  variants: {},
  states: ['one line', 'data-wrap', 'data-mono'],
  direction: 'Always LTR. Arabic path parts and Arabic-Indic digit groups inside are isolated one by one.',
  limitations: ['The parts of a path are found by its separators (/ \\ : ? & = # @ |); an unusual separator is part of the name', 'Splitting needs string children', 'Digits that touch an Arabic name belong to it («صور2»); after a space or a hyphen they belong to the path'],
  tests: ['TX-18', 'TX-19', 'TX-20', 'TX-40', 'TX-42', 'TX-43', 'TX-36'],
})

export const KBD_CONTRACT: AtomContract = value({
  id: 'atomic.kbd',
  purpose: 'Show a key or a shortcut in reading order.',
  nonGoals: ['Binding the shortcut', 'Choosing Ctrl or ⌘ for the platform'],
  element: 'kbd > kbd',
  anatomy: ['root', 'key', 'plus'],
  states: ['one key', 'combination'],
  direction: 'Always LTR.',
  limitations: ['Key names are shown as given; there is no table of Arabic key names'],
  tests: ['TX-21', 'TX-40', 'TX-42', 'TX-43', 'TX-37'],
})

export const NUM_CONTRACT: AtomContract = value({
  id: 'atomic.num',
  purpose: 'An exact number in the scope’s numerals.',
  nonGoals: ['Money (AmountText)', 'A count with its noun (Counted)', 'Identifiers (LtrIsland)'],
  element: 'bdi',
  direction: 'One isolate, so the sign and the percent mark keep their side in every sentence: LTR, or RTL for Arabic-Indic digits in an Arabic interface, as AmountText does.',
  limitations: ['No compact form (12K) and no units', 'Which side the minus and the percent take with Arabic-Indic digits is this library’s choice and needs a specialist’s review'],
  tests: ['TX-22', 'TX-23', 'TX-30', 'TX-40', 'TX-42', 'TX-43'],
})

export const AMOUNT_TEXT_CONTRACT: AtomContract = value({
  id: 'atomic.amount-text',
  purpose: 'Money, from integer minor units, with its currency on the right side.',
  nonGoals: ['Entering money (CurrencyField)', 'Amounts in words (amountInWords)', 'Conversion'],
  element: 'bdi',
  direction: 'RTL in Arabic, LTR in English; a Latin code is isolated inside it.',
  limitations: ['A negative amount carries one invisible mark that anchors its sign, and it is copied with it', 'Extended Arabic-Indic digits are not a display system of the money module: such a scope shows Latin digits'],
  tests: ['TX-24', 'TX-25', 'TX-30', 'TX-40', 'TX-42', 'TX-43'],
})

export const DATE_TEXT_CONTRACT: AtomContract = value({
  id: 'atomic.date-text',
  purpose: 'A calendar day in the scope’s calendar, names and numerals.',
  nonGoals: ['Times and time zones', 'Relative dates («منذ يومين»)'],
  element: 'time[datetime]',
  direction: 'RTL in Arabic, LTR in English, isolated.',
  limitations: ['Only `YYYY-MM-DD`: which day a timestamp falls on depends on a time zone, and the caller decides that', 'Hijri is Umm al-Qura, 1300–1600 AH; outside it the Gregorian day is shown with its era'],
  tests: ['TX-26', 'TX-27', 'TX-30', 'TX-40', 'TX-42', 'TX-43'],
})

export const COUNTED_CONTRACT: AtomContract = value({
  id: 'atomic.counted',
  purpose: 'A count with its noun in the form Arabic asks for after that number.',
  nonGoals: ['Deriving plurals', 'Agreement of verbs and adjectives'],
  element: 'bdi',
  direction: 'The direction of the noun’s language.',
  limitations: ['The case of the dual («طلبان» or «طلبين») depends on the sentence: the caller writes the form it needs', 'With Arabic forms only, an English interface shows the Arabic phrase'],
  tests: ['TX-28', 'TX-29', 'TX-30', 'TX-40', 'TX-42', 'TX-43', 'TX-39'],
})
