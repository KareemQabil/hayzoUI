// CSS / SCSS / Less / CSS-in-template-literal analyser. Works on the declarations found by the tolerant tokenizer.
import type { FileContext, RawFinding } from '../context.ts'
import { reportClassString } from '../tailwind.ts'
import type { Confidence, Severity } from '../types.ts'
import { allBlocks, parseCss, splitTopLevel, type CssBlock, type CssDecl } from './tokenizer.ts'

export interface CssAnalyzeOptions {
  /** Offset of `source` inside the file (for embedded CSS). */
  baseOffset?: number
  lineComments?: boolean
  /** Fix edits are produced only for standalone style sheets. */
  allowFix?: boolean
}

/** Physical longhand → logical longhand. These renames are exact equivalents in a left-to-right, horizontal context. */
export const PHYSICAL_PROPS: Readonly<Record<string, { to: string; rule: string }>> = {
  'margin-left': { to: 'margin-inline-start', rule: 'HZ-CSS-001' },
  'margin-right': { to: 'margin-inline-end', rule: 'HZ-CSS-001' },
  'scroll-margin-left': { to: 'scroll-margin-inline-start', rule: 'HZ-CSS-001' },
  'scroll-margin-right': { to: 'scroll-margin-inline-end', rule: 'HZ-CSS-001' },
  'padding-left': { to: 'padding-inline-start', rule: 'HZ-CSS-002' },
  'padding-right': { to: 'padding-inline-end', rule: 'HZ-CSS-002' },
  'scroll-padding-left': { to: 'scroll-padding-inline-start', rule: 'HZ-CSS-002' },
  'scroll-padding-right': { to: 'scroll-padding-inline-end', rule: 'HZ-CSS-002' },
  'border-left': { to: 'border-inline-start', rule: 'HZ-CSS-004' },
  'border-right': { to: 'border-inline-end', rule: 'HZ-CSS-004' },
  'border-left-width': { to: 'border-inline-start-width', rule: 'HZ-CSS-004' },
  'border-right-width': { to: 'border-inline-end-width', rule: 'HZ-CSS-004' },
  'border-left-style': { to: 'border-inline-start-style', rule: 'HZ-CSS-004' },
  'border-right-style': { to: 'border-inline-end-style', rule: 'HZ-CSS-004' },
  'border-left-color': { to: 'border-inline-start-color', rule: 'HZ-CSS-004' },
  'border-right-color': { to: 'border-inline-end-color', rule: 'HZ-CSS-004' },
  'border-top-left-radius': { to: 'border-start-start-radius', rule: 'HZ-CSS-007' },
  'border-top-right-radius': { to: 'border-start-end-radius', rule: 'HZ-CSS-007' },
  'border-bottom-left-radius': { to: 'border-end-start-radius', rule: 'HZ-CSS-007' },
  'border-bottom-right-radius': { to: 'border-end-end-radius', rule: 'HZ-CSS-007' },
}

const BOX_SHORTHANDS = new Set(['margin', 'padding', 'inset', 'scroll-margin', 'scroll-padding', 'border-width', 'border-style', 'border-color'])
const POSITION_PROPS = new Set(['background-position', 'background-position-x', 'mask-position', '-webkit-mask-position', 'object-position', 'perspective-origin'])
const CSS_WIDE = new Set(['inherit', 'initial', 'unset', 'revert', 'revert-layer'])
const TEXT_EVIDENCE = new Set(['line-height', 'font-size', 'font', 'text-overflow', 'white-space', '-webkit-line-clamp', 'line-clamp'])

const GENERIC_FAMILIES = new Set([
  'serif', 'sans-serif', 'monospace', 'cursive', 'fantasy', 'system-ui', 'ui-serif', 'ui-sans-serif', 'ui-monospace',
  'ui-rounded', 'math', 'emoji', 'fangsong', 'inherit', 'initial', 'unset', 'revert', '-apple-system', 'blinkmacsystemfont',
])

/**
 * Family names known to cover Arabic. Hand-written from public font documentation; not machine-verified.
 * Any family whose name contains "arab", "naskh", "kufi", "nastaliq" or Arabic letters is accepted as well.
 */
export const ARABIC_CAPABLE_FONTS: ReadonlySet<string> = new Set([
  // system fonts (Windows, macOS)
  'segoe ui', 'tahoma', 'arial', 'times new roman', 'courier new', 'microsoft sans serif', 'sakkal majalla',
  'geeza pro', 'al nile', 'al bayan', 'baghdad', 'damascus', 'nadeem',
  // open web fonts
  'cairo', 'tajawal', 'almarai', 'amiri', 'changa', 'el messiri', 'lateef', 'scheherazade', 'scheherazade new',
  'harmattan', 'readex pro', 'vazirmatn', 'vazir', 'markazi text', 'mada', 'lalezar', 'rubik', 'kufam', 'alexandria',
  'lemonada', 'baloo bhaijaan 2', 'aref ruqaa', 'katibeh', 'mirza', 'rakkas', 'jomhuria', 'qahiri', 'blaka', 'alkalami',
  'gulzar', 'marhey', 'zain', 'beiruti', 'handjet', 'ruwudu', 'fustat',
  // commercial families often used in the region
  'dubai', 'janna lt', 'ge ss', 'ge dinar one', '29lt bukra',
])

const MONO_HINT = /mono|courier|consolas|menlo|code|fira|jetbrains|sfmono|sf mono|hack\b/
const ICON_HINT = /icon|awesome|symbols|glyph|emoji|material/
const ARABIC_NAME_HINT = /arab|naskh|kufi|nastaliq|[\u0600-\u06FF]/

const RTL_SCOPE = /\[\s*(?:data-)?dir(?:ection)?\s*[~|^$*]?=\s*["']?rtl|:dir\(\s*rtl|(?:^|[\s.,>+~(])\.rtl\b|:lang\(\s*["']?(?:ar|fa|he|ur|ps)\b|\[\s*lang\s*[|^~$*]?=\s*["']?(?:ar|fa|he|ur|ps)\b/i
const LTR_SCOPE = /\[\s*(?:data-)?dir(?:ection)?\s*[~|^$*]?=\s*["']?ltr|:dir\(\s*ltr|(?:^|[\s.,>+~(])\.ltr\b|:lang\(\s*["']?(?:en|fr|de|es|it)\b|\[\s*lang\s*[|^~$*]?=\s*["']?(?:en|fr|de|es|it)\b/i
const CODE_SCOPE = /(?:^|[\s,>+~(])(?:pre|code|kbd|samp|tt)\b(?![-\w])|\.(?:code|mono|hljs|prism)\b/i

interface Scope {
  selector: string
  rtl: boolean
  ltr: boolean
  code: boolean
  fontFace: boolean
  keyframes: boolean
  /** Inside `@page` (and its margin boxes): the sides are the sides of the paper. */
  page: boolean
}

function scopeOf(block: CssBlock): Scope {
  const parts: string[] = []
  let fontFace = false
  let keyframes = false
  let page = false
  for (let b: CssBlock | null = block; b; b = b.parent) {
    if (b.prelude === '') continue
    if (b.prelude.startsWith('@')) {
      if (/^@font-face\b/i.test(b.prelude)) fontFace = true
      if (/^@page\b/i.test(b.prelude)) page = true
      if (/^@(?:-\w+-)?keyframes\b/i.test(b.prelude)) keyframes = true
      continue
    }
    parts.unshift(b.prelude)
  }
  const selector = parts.join(' ')
  return {
    selector,
    rtl: RTL_SCOPE.test(selector),
    ltr: LTR_SCOPE.test(selector),
    code: CODE_SCOPE.test(selector),
    fontFace,
    keyframes,
    page,
  }
}

/** `.text-right { text-align: right }` and `[data-align='left'] { … }`: the selector itself names the side. */
function selectorNamesSide(selector: string, side: string): boolean {
  return new RegExp(`(?:^|[^a-z])${side}(?:$|[^a-z])`, 'i').test(selector)
}

function sideOf(text: string): 'left' | 'right' | null {
  const m = /left|right/i.exec(text)
  return m ? (m[0].toLowerCase() as 'left' | 'right') : null
}

function numeric(value: string): { n: number; unit: string } | null {
  const m = /^(-?\d*\.?\d+)([a-z%]*)$/i.exec(value.trim())
  if (!m) return null
  return { n: Number(m[1]), unit: (m[2] ?? '').toLowerCase() }
}

function familyNames(value: string): string[] {
  return splitTopLevel(value, 'comma').map((f) => f.replace(/^["']|["']$/g, '').trim().toLowerCase())
}

function hasWord(value: string, word: 'left' | 'right'): boolean {
  return new RegExp(`(?:^|[\\s,])${word}(?:$|[\\s,])`, 'i').test(value)
}

/** First argument of each `name(` call in a value. */
function callArgs(value: string, name: string): string[] {
  const out: string[] = []
  const re = new RegExp(`\\b${name}\\(`, 'gi')
  let m: RegExpExecArray | null
  while ((m = re.exec(value))) {
    let depth = 1
    let j = m.index + m[0].length
    const start = j
    while (j < value.length && depth > 0) {
      const ch = value[j]
      if (ch === '(') depth++
      else if (ch === ')') depth--
      j++
    }
    out.push(value.slice(start, j - 1))
  }
  return out
}

function directionalShift(arg: string): boolean {
  const x = (splitTopLevel(arg, 'comma')[0] ?? '').trim()
  if (x === '') return false
  if (/var\(\s*--[\w-]*(?:dir|rtl|sign|tw-)/i.test(x)) return false
  if (/^var\(/.test(x) || /^[#$]\{/.test(x)) return false
  const num = /-?\d*\.?\d+/.exec(x)
  if (!num) return false
  if (Number(num[0]) === 0) return false
  if (/^-?50%$/.test(x)) return false
  return true
}

export function analyzeCss(ctx: FileContext, source: string, options: CssAnalyzeOptions = {}): void {
  const base = options.baseOffset ?? 0
  const root = parseCss(source, { lineComments: options.lineComments })
  const blocks = allBlocks(root)
  const scopes = new Map<CssBlock, Scope>()
  let fileHasDirScope = false
  // `direction: rtl` in the sheet means part of it already renders right to left, with physical sides chosen for
  // that. A physical → logical rename there mirrors what is on screen today, so nothing in the sheet is rewritten.
  let sheetSetsRtl = false
  for (const b of blocks) {
    const s = scopeOf(b)
    scopes.set(b, s)
    if (s.rtl || s.ltr) fileHasDirScope = true
    for (const d of b.decls) if (d.prop === 'direction' && d.value.trim().toLowerCase() === 'rtl') sheetSetsRtl = true
  }
  const canFix = options.allowFix === true && !fileHasDirScope && !sheetSetsRtl
  // Properties that the sheet already overrides for RTL. Positions and transforms have no logical form, so a
  // [dir="rtl"] override is the fix; when it exists the base rule is not reported.
  const rtlOverridden = new Set<string>()
  for (const b of blocks) {
    if (scopes.get(b)?.rtl) for (const d of b.decls) rtlOverridden.add(d.prop)
  }

  const report = (
    d: CssDecl,
    ruleId: string,
    where: 'prop' | 'value' | 'decl',
    extra: Partial<RawFinding> & { confidence?: Confidence; severity?: Severity } = {},
  ): void => {
    if (!ctx.enabled(ruleId)) return
    const start = where === 'value' ? d.valueStart : d.propStart
    const end = where === 'prop' ? d.propEnd : d.valueEnd
    ctx.report({ ruleId, start: base + start, end: base + end, match: source.slice(start, end), ...extra })
  }

  for (const block of blocks) {
    if (block.decls.length === 0) continue
    const scope = scopes.get(block) as Scope
    // @page margins are the paper's, and logical properties are not valid there in every browser.
    if (scope.page) continue
    // Sass nested properties (`margin: { left: 4px }`): the keys inside are not property names.
    if (/^-?[a-z][\w-]*:(?:\s|$)/i.test(block.prelude)) continue
    const props = new Map<string, CssDecl>()
    for (const d of block.decls) props.set(d.prop, d)
    const dirScoped = scope.rtl || scope.ltr

    for (const d of block.decls) {
      const prop = d.prop
      const value = d.value
      const lower = value.toLowerCase().trim()

      if (prop === '@apply') {
        reportClassString(ctx, value, base + d.valueStart)
        continue
      }

      // ── font stacks (plain property and custom properties that hold a stack) ──
      if (!scope.fontFace) {
        let stack: string | null = null
        if (prop === 'font-family') stack = value
        else if (prop === 'font') {
          // font: [style weight …] <size>[/<line-height>] <families>
          const m = /(?:^|\s)(?:\d*\.?\d+(?:px|rem|em|pt|%|vw|vh|ch)|(?:xx?-)?(?:small|large)|medium|smaller|larger)(?:\s*\/\s*[\w.%]+)?\s+(.+)$/.exec(value)
          if (m) stack = m[1] as string
        } else if (
          prop.startsWith('--') &&
          /font/i.test(prop) &&
          !/size|weight|style|variant|feature|smooth|height|stretch|leading|tracking|spacing|scale/i.test(prop) &&
          /[a-z]/i.test(value) &&
          !/^\s*[\d.]/.test(value)
        ) {
          stack = value
        }
        if (stack !== null && ctx.enabled('HZ-CSS-016') && !scope.ltr && !scope.code) {
          if (!/var\(|env\(|[#$]\{|\btheme\(|^@|^\$/.test(stack)) {
            const families = familyNames(stack)
            const named = families.filter((f) => f !== '' && !GENERIC_FAMILIES.has(f))
            const mono = families.some((f) => f === 'monospace' || f === 'ui-monospace') || named.some((f) => MONO_HINT.test(f))
            const icon = named.some((f) => ICON_HINT.test(f))
            const arabic = named.some((f) => ARABIC_NAME_HINT.test(f) || ARABIC_CAPABLE_FONTS.has(f) || ctx.arabicFonts.has(f))
            if (named.length > 0 && !mono && !icon && !arabic) {
              report(d, 'HZ-CSS-016', 'value', { match: stack.trim() })
            }
          }
        }
      }
      if (prop.startsWith('--')) continue

      // ── physical longhands with an exact logical twin ──
      const phys = Object.hasOwn(PHYSICAL_PROPS, prop) ? PHYSICAL_PROPS[prop] : undefined
      if (phys) {
        if (!dirScoped && !selectorNamesSide(scope.selector, sideOf(prop) as string)) {
          const fix = canFix && !props.has(phys.to) ? { start: base + d.propStart, end: base + d.propEnd, text: phys.to } : undefined
          report(d, phys.rule, 'prop', { suggestion: phys.to, fix })
        }
        continue
      }

      switch (prop) {
        case 'left':
        case 'right': {
          if (dirScoped || CSS_WIDE.has(lower) || lower === 'auto' || selectorNamesSide(scope.selector, prop)) break
          const other = props.get(prop === 'left' ? 'right' : 'left')
          if (other && other.value.trim() === value.trim()) break // symmetric stretch
          const transform = (props.get('transform')?.value ?? '') + ' ' + (props.get('translate')?.value ?? '')
          if (lower === '50%' && /-50%/.test(transform)) break // centring
          report(d, 'HZ-CSS-003', 'prop', { suggestion: prop === 'left' ? 'inset-inline-start' : 'inset-inline-end' })
          break
        }
        case 'text-align': {
          if (dirScoped || scope.code) break
          if ((lower === 'left' || lower === 'right') && !selectorNamesSide(scope.selector, lower)) {
            const to = lower === 'left' ? 'start' : 'end'
            report(d, 'HZ-CSS-005', 'decl', {
              suggestion: `text-align: ${to}`,
              fix: canFix ? { start: base + d.valueStart, end: base + d.valueStart + value.length, text: to } : undefined,
            })
          }
          break
        }
        case 'float':
        case 'clear': {
          if (dirScoped) break
          if ((lower === 'left' || lower === 'right') && !selectorNamesSide(scope.selector, lower)) {
            const to = lower === 'left' ? 'inline-start' : 'inline-end'
            report(d, 'HZ-CSS-006', 'decl', {
              suggestion: `${prop}: ${to}`,
              fix: canFix ? { start: base + d.valueStart, end: base + d.valueStart + value.length, text: to } : undefined,
            })
          }
          break
        }
        case 'border-radius': {
          if (dirScoped) break
          const horizontal = splitTopLevel(value, 'slash')[0] ?? value
          const p = splitTopLevel(horizontal, 'space')
          const [a, b, c, e] = p
          let asymmetric = false
          if (p.length === 2) asymmetric = a !== b
          else if (p.length === 3) asymmetric = a !== b || b !== c
          else if (p.length === 4) asymmetric = a !== b || c !== e
          if (asymmetric) report(d, 'HZ-CSS-008', 'decl')
          break
        }
        case 'letter-spacing': {
          if (scope.ltr || scope.code) break
          if (CSS_WIDE.has(lower) || lower === 'normal') break
          const num = numeric(lower)
          if (!num || num.n === 0) break // zero, or a variable / calc() the tool cannot evaluate
          report(d, 'HZ-CSS-011', 'decl', scope.rtl ? { confidence: 'certain' } : {})
          break
        }
        case 'line-height': {
          if (scope.ltr || scope.code) break
          const num = numeric(lower)
          if (!num) break
          let ratio: number | null = null
          if (num.unit === '' || num.unit === 'em') ratio = num.n
          else if (num.unit === '%') ratio = num.n / 100
          else {
            const fs = numeric((props.get('font-size')?.value ?? '').toLowerCase())
            if (fs && fs.unit === num.unit && fs.n > 0) ratio = num.n / fs.n
          }
          if (ratio === null || ratio <= 0 || ratio >= ctx.thresholds.minLineHeight) break
          report(d, 'HZ-CSS-012', 'decl', {
            severity: ratio <= 1.1 ? 'warning' : 'info',
            note: {
              ar: `النسبة ${round2(ratio)} أقل من الحد ${ctx.thresholds.minLineHeight}.`,
              en: `Ratio ${round2(ratio)} is below the threshold ${ctx.thresholds.minLineHeight}.`,
            },
          })
          break
        }
        case 'height':
        case 'max-height':
        case 'block-size':
        case 'max-block-size': {
          if (scope.ltr) break
          const num = numeric(lower)
          if (!num || num.n <= 0 || !['px', 'rem', 'em', 'pt', ''].includes(num.unit)) break
          if ((num.unit === 'px' && num.n <= 2) || props.has('clip') || props.has('clip-path')) break // visually-hidden helpers
          const overflow = (props.get('overflow')?.value ?? '') + ' ' + (props.get('overflow-y')?.value ?? '') + ' ' + (props.get('overflow-block')?.value ?? '')
          const clips = /\b(?:hidden|clip)\b/.test(overflow) || /ellipsis/.test(props.get('text-overflow')?.value ?? '') || props.has('-webkit-line-clamp') || props.has('line-clamp')
          if (!clips) break
          let textual = false
          for (const key of TEXT_EVIDENCE) if (props.has(key)) textual = true
          if (!textual) break
          report(d, 'HZ-CSS-013', 'decl')
          break
        }
        case 'text-transform': {
          if (scope.ltr || scope.code) break
          if (lower === 'uppercase' || lower === 'lowercase' || lower === 'capitalize') report(d, 'HZ-CSS-014', 'decl')
          break
        }
        case 'unicode-bidi': {
          if (lower === 'bidi-override' || lower === 'isolate-override') report(d, 'HZ-CSS-015', 'decl')
          break
        }
        case 'direction': {
          if (lower === 'rtl' || lower === 'ltr') report(d, 'HZ-CSS-017', 'decl')
          break
        }
        case 'transform': {
          if (dirScoped) break
          const args = [...callArgs(value, 'translateX'), ...callArgs(value, 'translate'), ...callArgs(value, 'translate3d')]
          if (!rtlOverridden.has('transform') && args.some(directionalShift)) report(d, 'HZ-CSS-010', 'decl')
          break
        }
        case 'translate': {
          if (dirScoped) break
          if (!rtlOverridden.has('translate') && directionalShift((splitTopLevel(value, 'space')[0] ?? '').trim())) report(d, 'HZ-CSS-010', 'decl')
          break
        }
        case 'transform-origin': {
          if (dirScoped) break
          if (!rtlOverridden.has('transform-origin') && (hasWord(lower, 'left') || hasWord(lower, 'right'))) report(d, 'HZ-CSS-010', 'decl')
          break
        }
        default: {
          if (dirScoped) break
          if (BOX_SHORTHANDS.has(prop)) {
            const p = splitTopLevel(value, 'space')
            if (p.length === 4 && p[1] !== p[3]) {
              const stem = prop === 'inset' ? 'inset' : prop
              report(d, 'HZ-CSS-008', 'decl', {
                suggestion:
                  prop.startsWith('border-')
                    ? undefined
                    : `${stem}-block: ${p[0] === p[2] ? p[0] : `${p[0]} ${p[2]}`}; ${stem}-inline: ${p[3]} ${p[1]}`,
              })
            }
          } else if (POSITION_PROPS.has(prop)) {
            if (!rtlOverridden.has(prop) && (hasWord(lower, 'left') || hasWord(lower, 'right'))) report(d, 'HZ-CSS-009', 'decl')
          }
        }
      }
    }
  }
}

function round2(n: number): string {
  return String(Math.round(n * 100) / 100)
}

/** True when a style sheet already carries hand-written direction overrides (`[dir=…]`, `:dir()`, `.rtl`). */
export function hasDirectionScopes(source: string, lineComments: boolean): boolean {
  for (const b of allBlocks(parseCss(source, { lineComments }))) {
    const s = scopeOf(b)
    if (s.rtl || s.ltr) return true
  }
  return false
}
