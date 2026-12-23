# Typeahead

Arabic-tolerant type-to-select for listbox, menu, select, tree and grid adapters: the user types characters and
focus moves to the item whose label starts with them (WAI-ARIA APG "type a character" behaviour).

Pure TypeScript. No React, no DOM, no `window`/`document`, no timers. Runs in plain Node.

> **Provenance.** This module is a **reconstruction from the 2026-11-07 headless engine contract**, not a byte
> recovery of the lost original. **Evidence level: unit-verified only.** Nothing here has been verified in a
> browser, with a screen reader, with a real IME, or on a device.

## Public API

```ts
export function createTypeahead(o: { timeoutMs?: number; now: () => number }): {
  search(char: string, keys: readonly string[], textOf: (key: string) => string, from: string | null): string | null
  reset(): void
}
```

- `now` — injected clock in milliseconds; read exactly once per `search`, never otherwise.
- `timeoutMs` — default `500`. `NaN` falls back to the default, a negative value clamps to `0`, `Infinity` never expires.
- `search(char, keys, textOf, from)` — feed one committed character (or one IME-committed string). Returns the key
  to move focus to, or `null` when nothing matches. `keys` is the candidate list in document order (pass only the
  keys that may receive focus, e.g. without disabled items); `from` is the currently focused key or `null`.
- `reset()` — drops the buffer and the label cache.

Additive exports: `DEFAULT_TYPEAHEAD_TIMEOUT_MS`, `TYPEAHEAD_SEARCH` (the `@hayzo/arabic` tolerance profile used),
`normalizeTypeaheadText(text)` (the exact normalisation applied to labels and typed text), and the
`Typeahead` / `TypeaheadOptions` types.

## Matching rules

1. **Timeout.** A keystroke arriving *more than* `timeoutMs` after the previous accepted keystroke starts a new
   buffer. Exactly `timeoutMs` later still continues the buffer.
2. **Buffer.** Each input is normalised and appended. A match is *normalised label starts with normalised buffer*.
3. **Where the search starts.**
   - `from` is `null` or not in `keys`: scan from the top, nothing excluded.
   - buffer is one distinct character: start **after** `from`, wrap over the whole list; `from` itself is the last
     candidate, so if it is the only match the result is `from`.
   - buffer is longer: `from` is checked first (typing «مح» while on «محمد» stays there), then the items after it,
     wrapping.
4. **Cycling.** A buffer made of one character repeated («أأأ») is treated as that single character, so repeating a
   key steps through the items that start with it and wraps. A different character turns the buffer back into a
   prefix («aab» matches labels starting with `aab`).
5. **No match** returns `null` and **keeps** the buffer, so further typing cannot fall back to a shorter prefix.
   It clears on timeout or `reset()`.
6. **Ignored input.** Input that normalises to nothing (a bare diacritic, tatweel, a lone ء, the empty string,
   whitespace on an empty buffer, a second consecutive space) changes no state and does not refresh the timeout. It
   returns the current match for the existing buffer without advancing (`from` if it still matches), or `null` if
   the buffer is empty or already expired.
7. **Whitespace** is a real buffer character only when the buffer is non-empty; runs of whitespace collapse to one
   space in labels and across keystrokes. Leading whitespace in a label is skipped.
8. **Multi-character input** (an IME commit) is appended as a whole.

### Normalisation

All normalisation is `searchKeys` (the keys of `normalizeForSearch`) from `packages/arabic/src/search` with the profile
`{ hamza: true, alefMaqsura: true, taaMarbuta: true, ignoreSpaces: false }` plus `ignoreBidiControls` and
`ignoreZeroWidth`; nothing is reimplemented here.

| Tolerance | Effect |
| --- | --- |
| Hamza / alef forms | أ إ آ ٱ → ا · ؤ → و · ئ → ي · bare ء dropped · «ئو» matches «ؤو» too («مسئول», «مسؤول») |
| Bidi controls, zero-width characters | ignored, in labels and in what is typed |
| Taa marbuta | ة → ه |
| Alef maqsura | ى → ي |
| Diacritics, superscript alef, tatweel | removed |
| Digits | Arabic-Indic ٠–٩ and Extended Arabic-Indic ۰–۹ → 0–9 |
| Latin | lower-cased (case-insensitive) |

Mixed Arabic/Latin labels need no special handling: both sides go through the same function.

## Invariants

- Deterministic: equal call sequences with equal clock readings give equal results. Instances share nothing.
- Inputs are never mutated; `keys` may be frozen.
- A non-null result is always an element of the `keys` passed to that call.
- Order is **document order** — the order of `keys`. There is no direction parameter and RTL changes nothing:
  "next" always means the next key in the array.
- `textOf` is called once per key per `keys` array identity, never per keystroke.
- No timers: the timeout is evaluated lazily on the next `search`.

## Complexity

- First `search` for a given `keys` identity: O(n · L) to normalise n labels of length L. O(n) memory.
- Every later keystroke: O(n) string-prefix checks plus one O(n) `indexOf(from)`; no normalisation of labels.
- Budget asserted in tests (Node, generous CI margin): index + first query over 100,000 labels < 5000 ms.

## Known limits

- **Cache identity.** Normalised labels are cached by `keys` array identity (plus a length guard for arrays grown
  or shrunk in place). If labels change while the same array is reused, call `reset()`. A new array with equal
  contents re-indexes — keep the array stable (memoise it) or pay O(n · L) per keystroke.
- **Cycling vs. doubled letters.** Because a repeated character cycles, a label that genuinely starts with a
  doubled character («11 أكتوبر», "llama") cannot be reached by typing that character twice; type the third
  character or use arrow keys. This is inherent to the APG behaviour.
- **Caller filters keys.** Disabled or hidden items are excluded by not passing their keys. Duplicate keys are not
  supported (`from` resolves to the first occurrence).
- **IME.** Pass committed text only; composition (pre-edit) strings must not be fed in.
- **Normalisation gaps inherited from `@hayzo/arabic`.** Persian/Urdu ک and ی are not folded to Arabic
  ك and ي. A bare ء is dropped, so it cannot be typed as a distinguishing character.
- **Clock.** A clock that jumps backwards is treated as "no time passed" (the buffer continues).
- **Typecheck.** This folder is clean under `--strict --noUncheckedIndexedAccess`; compiling it standalone still
  reports pre-existing errors in the imported, read-only `packages/arabic/src/search.ts` (lines 78–80).

## Tests

`pnpm exec vitest run packages/headless/src/typeahead` — 48 tests, IDs `TA-01` … `TA-48`, including a fixed-seed
property test (650 random sessions, inline mulberry32) against a naive model and the 100,000-label budget.
