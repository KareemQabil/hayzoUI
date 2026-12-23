/**
 * The hover safe area: while a submenu is open and the pointer crosses sibling items on its way to it, the siblings
 * must not take over. Pure geometry in physical pixels; the side comes from the rectangles themselves, so RTL, LTR
 * and a flipped submenu are the same case.
 */
export interface SafeAreaPoint {
  readonly x: number
  readonly y: number
}
export interface SafeAreaRect {
  readonly left: number
  readonly right: number
  readonly top: number
  readonly bottom: number
}

/**
 * True when `point` is inside the triangle from `apex` (where the pointer left the submenu's item) to the near edge
 * of `submenu`, and the last step (`previous` → `point`) did not move away from the submenu.
 * `tolerance` widens the triangle at both ends, for a hand that is not steady.
 */
export function isTravellingTo(submenu: SafeAreaRect, apex: SafeAreaPoint, previous: SafeAreaPoint, point: SafeAreaPoint, tolerance = 8): boolean {
  const side = submenu.left >= apex.x - tolerance ? 1 : submenu.right <= apex.x + tolerance ? -1 : 0
  if (side === 0) return false // stacked over or under the item: there is nothing to cross
  if ((point.x - previous.x) * side < 0) return false
  const near = side === 1 ? submenu.left : submenu.right
  const start = apex.x - side * tolerance
  const span = (near - start) * side
  const t = span <= 0 ? 1 : ((point.x - start) * side) / span
  if (t < 0 || t > 1) return false
  const top = apex.y - tolerance + t * (Math.min(submenu.top, apex.y) - apex.y)
  const bottom = apex.y + tolerance + t * (Math.max(submenu.bottom, apex.y) - apex.y)
  return point.y >= top && point.y <= bottom
}
