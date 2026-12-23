/**
 * Which rows and columns are in the DOM. Windowing comes from @hayzo/headless/virtual; this adds one thing: the
 * item that holds keyboard focus is always rendered, in its true place, however far the view has scrolled. So focus
 * is never dropped by scrolling, and Tab always finds the way back.
 */
import { computeWindow, createSizeCache } from '@hayzo/headless/virtual'

type SizeCache = ReturnType<typeof createSizeCache>

export type DataGridSlot = { kind: 'item'; index: number } | { kind: 'gap'; key: 'before' | 'between' | 'after'; size: number }

export interface DataGridWindow {
  start: number
  end: number
}

export function visibleWindow(sizes: SizeCache, count: number, viewport: number, scroll: number, overscan: number): DataGridWindow {
  const { start, end } = computeWindow({ count, viewport, scroll, overscan, sizes })
  return { start, end }
}

/** The window plus `keep` (an index outside it, or -1), with gaps that hold the space of what is not rendered. */
export function slotsOf(sizes: SizeCache, count: number, { start, end }: DataGridWindow, keep: number, trailing = 0): DataGridSlot[] {
  const slots: DataGridSlot[] = []
  const gap = (key: 'before' | 'between' | 'after', from: number, to: number, extra = 0) => {
    const size = sizes.offsetOf(to) - sizes.offsetOf(from) + extra
    if (size > 0) slots.push({ kind: 'gap', key, size })
  }
  const items = (from: number, to: number) => {
    for (let index = from; index < to; index++) slots.push({ kind: 'item', index })
  }
  const above = keep >= 0 && keep < start
  const below = keep >= end && keep < count
  gap('before', 0, above ? keep : start)
  if (above) {
    items(keep, keep + 1)
    gap('between', keep + 1, start)
  }
  items(start, end)
  if (below) {
    gap('between', end, keep)
    items(keep, keep + 1)
  }
  gap('after', below ? keep + 1 : end, count, trailing)
  return slots
}

export function sizeCache(sizes: readonly number[]): SizeCache {
  const cache = createSizeCache(sizes.length, 0)
  sizes.forEach((size, index) => cache.set(index, size))
  return cache
}
