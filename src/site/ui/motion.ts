/** The few pieces of motion that need script. Everything else is in ../motion.css and off when `data-motion` is reduced. */
import { useEffect, useLayoutEffect, useRef, useState } from 'react'

/** True once at least `part` of the element has been on screen. */
export function useSeen<E extends HTMLElement>(part = 0.6) {
  const ref = useRef<E>(null)
  const [seen, setSeen] = useState(false)
  useEffect(() => {
    const el = ref.current
    if (seen || !el || typeof IntersectionObserver === 'undefined') return
    const observer = new IntersectionObserver((entries) => entries.some((e) => e.isIntersecting) && setSeen(true), { threshold: part })
    observer.observe(el)
    return () => observer.disconnect()
  }, [seen, part])
  return [ref, seen] as const
}

const STEP = { duration: 1050, easing: 'cubic-bezier(0.65, 0, 0.25, 1)' } as const

/**
 * Children marked `data-move="<key>"` travel from where they were to where the new `order` puts them. The one going left
 * rises and passes over the others, the one going right steps down a little: two directions, one row. The layout itself
 * is final from the first frame.
 */
export function useTrading<E extends HTMLElement>(order: string, animate: boolean) {
  const ref = useRef<E>(null)
  const before = useRef<{ order: string; at: Map<string, number> } | null>(null)
  useLayoutEffect(() => {
    const items = [...(ref.current?.querySelectorAll<HTMLElement>('[data-move]') ?? [])]
    const at = new Map(items.map((el) => [el.dataset.move!, el.offsetLeft]))
    const old = before.current
    before.current = { order, at }
    if (!old || old.order === order || !animate) return
    const running = items.flatMap((el) => {
      const dx = (old.at.get(el.dataset.move!) ?? el.offsetLeft) - el.offsetLeft
      if (!dx || typeof el.animate !== 'function') return []
      const lane = Math.abs(dx) < el.offsetWidth ? '0%' : dx > 0 ? '-13%' : '10%'
      const zIndex = lane === '0%' ? 0 : dx > 0 ? 2 : 1
      return [el.animate([{ transform: `translate(${dx}px, 0)`, zIndex }, { transform: `translate(${dx}px, ${lane})`, offset: 0.24, zIndex }, { transform: `translate(0, ${lane})`, offset: 0.76, zIndex }, { transform: 'none', zIndex }], STEP)]
    })
    return () => running.forEach((a) => a.cancel())
  }, [order, animate])
  return ref
}
