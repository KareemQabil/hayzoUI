import { useMemo, useReducer, type DependencyList, type KeyboardEvent } from 'react'
import type { KeyInput } from '@hayzo/headless/keyboard'

/** Holds one engine controller and re-renders after it has been told something. */
export function useEngine<E>(make: () => E, deps: DependencyList = []): [E, () => void] {
  const [, refresh] = useReducer((n: number) => n + 1, 0)
  // eslint-disable-next-line react-hooks/exhaustive-deps
  return [useMemo(make, deps), refresh]
}

export const keyOf = (e: KeyboardEvent): KeyInput => ({ key: e.key, shift: e.shiftKey, ctrl: e.ctrlKey, meta: e.metaKey, alt: e.altKey })
export const clock = () => performance.now()
export const CITIES = ['القاهرة', 'الإسكندرية', 'أسوان', 'الأقصر', 'الرياض', 'جدة', 'الدمّام', 'مكة المكرمة']
