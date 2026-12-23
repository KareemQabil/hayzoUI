# behavior/overlay

Behaviour primitives for anything that floats: placement, focus scope, and the layer stack.

```tsx
const { style } = useAnchoredPosition(triggerRef, listRef, { placement: 'block-end-start', dir: direction, matchAnchorWidth: true, maxHeight: 320 })

<ul ref={listRef} style={style} />
```

The list opens under the trigger at the trigger's width, flips above when there is more room there, and never grows past the room it has. The underlying math is exercised by APOS-04 and APOS-05.

Evidence level: **unit-verified only**. The placement math is tested as a pure function under node (`overlay.test.ts` OV-01…06, `position.test.ts` APOS-01…09). The hook's measuring loop is exercised in jsdom through Popover and Tooltip only; jsdom has no layout.

## Public API (`position.ts`)

| Export | What it does |
|---|---|
| `computePosition(input)` | Pure. Returns `x`, `y`, the final `placement`, `arrow`, `availableHeight`, `availableWidth`, and `maxHeight` / `width` / `minWidth` when asked for. |
| `positionStyle(result)` | `{ left, top }` plus `width`, `minWidth`, `maxHeight` when the result carries them. |
| `useAnchoredPosition(anchorRef, floatingRef, options)` | Measures and re-runs on scroll, resize and size changes. Returns `{ position, style, update }`. |
| `fitsOnSide`, `parsePlacement`, `physicalSide`, `measureViewport` | The parts. |

Options added for listboxes and menus:

| Option | Effect |
|---|---|
| `matchAnchorWidth: true` | The floating element takes the anchor's width. Result `width`. |
| `matchAnchorWidth: 'min'` | At least the anchor's width. Result `minWidth`. |
| `maxHeight: number` | Cap for the height. The flip decision uses `min(height, cap)`. Result `maxHeight = min(cap, availableHeight)`. `Infinity` means "as tall as the room allows". |

`availableHeight` and `availableWidth` are the room on the final side: on the main axis from the anchor edge, after the offset, to the viewport edge minus the padding; on the cross axis the viewport minus both paddings. Never negative.

`focus-scope.ts` is unchanged; its contract, like that of `layers.ts`, is in its header comment. `layerCount()` counts every open layer; `blockingLayerCount()` leaves out transient ones (a tooltip), and is what a page-wide shortcut asks before it runs (WF-14).

## Invariants

- Without the new options, `x`, `y`, `placement` and `arrow` are exactly what they were (APOS-01, 4000 seeded cases against a copy of the previous algorithm).
- Placements are logical. RTL results are the mirror image of LTR ones, including the new outputs (APOS-07).
- With `maxHeight`, a list on a block side stays inside the padded viewport on its main axis (APOS-06).
- A flip happens only when the preferred side does not fit and the opposite side fits or has more room.

## Known limits

- With `maxHeight` the hook measures the element at its capped height. When more room appears the cap grows first and the element follows on the next measurement.
- No collision handling on the cross axis beyond the existing shift. No size-to-content on inline sides.
- One viewport: the layout viewport. Scroll containers that clip are not detected.
- Nothing in the existing components uses the new options yet.
