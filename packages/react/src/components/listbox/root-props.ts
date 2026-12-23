/**
 * Splits what a component did not declare between its root and its control. Styling and identity (`className`, `style`,
 * `data-*`…) belong to the root; what describes or drives the control (`aria-*`, `autoFocus`, key and focus handlers)
 * would do nothing useful there and goes to the control.
 */
const CONTROL = /^(aria-.+|autoFocus|tabIndex|accessKey|on(Focus|Blur|KeyDown|KeyUp)(Capture)?)$/

export function splitRootProps(rest: Record<string, unknown>): { root: Record<string, unknown>; control: Record<string, unknown> } {
  const root: Record<string, unknown> = {}
  const control: Record<string, unknown> = {}
  for (const [key, value] of Object.entries(rest)) (CONTROL.test(key) ? control : root)[key] = value
  return { root, control }
}

/** The caller's ids after the component's own: an extra description never replaces the error. */
export function joinIds(...ids: unknown[]): string | undefined {
  return ids.filter((id) => typeof id === 'string' && id !== '').join(' ') || undefined
}
