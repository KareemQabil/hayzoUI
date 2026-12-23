/**
 * atomic.core.typeahead — Arabic-tolerant type-to-select (WAI-ARIA APG "type a character" behaviour).
 *
 * Headless and pure: no DOM, no React, no timers. The clock is injected (`now`), so the timeout is a
 * comparison made on the next keystroke, never a scheduled callback.
 *
 * Reconstruction from the 2026-11-07 headless engine contract. Evidence level: unit-verified only.
 */
import { normalizeForSearch, type SearchOptions } from '../../../arabic/search'

/** Milliseconds of silence after which the next keystroke starts a new buffer. */
export const DEFAULT_TYPEAHEAD_TIMEOUT_MS = 500

/**
 * The `src/arabic` tolerance profile used for both labels and typed characters:
 * hamza/alef forms (أ إ آ ٱ → ا, ؤ → و, ئ → ي, ء dropped), ى → ي, ة → ه. Spaces are kept (collapsed),
 * because a multi-word prefix such as «عبد ا» must be typeable. Diacritics, tatweel, digit systems and
 * Latin case are always folded by `normalizeForSearch`, whatever the options.
 */
export const TYPEAHEAD_SEARCH: Readonly<SearchOptions> = Object.freeze({
  hamza: true,
  alefMaqsura: true,
  taaMarbuta: true,
  ignoreSpaces: false,
})

/** Normalise a string exactly as typeahead compares it. Whitespace is collapsed, not trimmed. */
export function normalizeTypeaheadText(text: string): string {
  return normalizeForSearch(text, TYPEAHEAD_SEARCH).text
}

export interface TypeaheadOptions {
  /** Default {@link DEFAULT_TYPEAHEAD_TIMEOUT_MS}. NaN falls back to the default; negatives clamp to 0. */
  timeoutMs?: number
  /** Monotonic-ish clock in milliseconds. Called exactly once per `search`. */
  now: () => number
}

export interface Typeahead {
  /**
   * Feed one committed character (or one IME-committed string) and get the key to move to.
   *
   * @param char   what the user typed. Multi-character strings are appended as a whole.
   * @param keys   candidate keys in document order. Normalised labels are cached by this array's identity.
   * @param textOf label for a key. Called once per key per `keys` identity.
   * @param from   the currently focused key, or null. An unknown key behaves like null.
   * @returns the matching key, or null when nothing matches (the buffer is kept).
   */
  search(char: string, keys: readonly string[], textOf: (key: string) => string, from: string | null): string | null
  /** Drop the buffer and the label cache. */
  reset(): void
}

interface LabelCache {
  readonly keys: readonly string[]
  readonly labels: readonly string[]
}

function stripLeadingSpaces(text: string): string {
  let i = 0
  while (i < text.length && text.charCodeAt(i) === 0x20) i++
  return i === 0 ? text : text.slice(i)
}

function buildCache(keys: readonly string[], textOf: (key: string) => string): LabelCache {
  const labels: string[] = new Array<string>(keys.length)
  for (let i = 0; i < keys.length; i++) {
    const key = keys[i]
    const raw: unknown = key === undefined ? '' : textOf(key)
    labels[i] = typeof raw === 'string' ? stripLeadingSpaces(normalizeTypeaheadText(raw)) : ''
  }
  return { keys, labels }
}

/**
 * When the buffer is one code point, or the same code point repeated («ااا»), return that code point:
 * the search then cycles through items starting with it. Otherwise null (prefix mode).
 */
function cycleChar(buffer: string): string | null {
  const code = buffer.codePointAt(0)
  if (code === undefined) return null
  const first = String.fromCodePoint(code)
  for (let i = first.length; i < buffer.length; i += first.length) {
    if (!buffer.startsWith(first, i)) return null
  }
  return first
}

function findMatch(
  cache: LabelCache,
  needle: string,
  from: string | null,
  currentFirst: boolean,
): string | null {
  const { keys, labels } = cache
  const count = keys.length
  if (count === 0) return null
  const hit = (i: number): boolean => {
    const label = labels[i]
    return label !== undefined && label.startsWith(needle)
  }
  const at = from === null ? -1 : keys.indexOf(from)
  if (at < 0) {
    for (let i = 0; i < count; i++) if (hit(i)) return keys[i] ?? null
    return null
  }
  if (currentFirst && hit(at)) return keys[at] ?? null
  for (let i = at + 1; i < count; i++) if (hit(i)) return keys[i] ?? null
  for (let i = 0; i < at; i++) if (hit(i)) return keys[i] ?? null
  // Wrapped around the whole list: the current item is the last candidate.
  if (!currentFirst && hit(at)) return keys[at] ?? null
  return null
}

export function createTypeahead(o: { timeoutMs?: number; now: () => number }): Typeahead {
  const now = o.now
  const requested = o.timeoutMs
  const timeoutMs =
    typeof requested !== 'number' || Number.isNaN(requested) ? DEFAULT_TYPEAHEAD_TIMEOUT_MS : Math.max(0, requested)

  let buffer = ''
  let lastAt = 0
  let cache: LabelCache | null = null

  function labelsFor(keys: readonly string[], textOf: (key: string) => string): LabelCache {
    if (cache === null || cache.keys !== keys || cache.labels.length !== keys.length) {
      cache = buildCache(keys, textOf)
    }
    return cache
  }

  return {
    search(char, keys, textOf, from) {
      const at = now()
      if (buffer !== '' && at - lastAt > timeoutMs) buffer = ''

      let typed = typeof char === 'string' ? normalizeTypeaheadText(char) : ''
      // A buffer never starts with whitespace, and never holds two spaces in a row (labels do not either).
      if (buffer === '') typed = stripLeadingSpaces(typed)
      else if (buffer.endsWith(' ') && typed.startsWith(' ')) typed = typed.slice(1)

      const ignored = typed === ''
      if (!ignored) {
        buffer += typed
        lastAt = at
      }
      if (buffer === '') return null

      const repeated = cycleChar(buffer)
      const needle = repeated ?? buffer
      // One distinct character advances past the current item (cycling). A longer prefix, or a keystroke
      // that added nothing (bare diacritic, tatweel), may stay on the current item.
      const currentFirst = repeated === null || ignored
      return findMatch(labelsFor(keys, textOf), needle, from, currentFirst)
    },
    reset() {
      buffer = ''
      lastAt = 0
      cache = null
    },
  }
}
