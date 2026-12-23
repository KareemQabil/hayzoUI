/**
 * One report of misuse per message, for the whole package: what is wrong and how to fix it, in one string that starts
 * with the name of what was misused. It never throws, so a wrong prop does not take the page down.
 */
const said = new Set<string>()

/** `key`: what counts as the same report, when the text itself may differ. `level`: `error` when part of what was passed is dropped. */
export function warnOnce(message: string, { key = message, level = 'warn' }: { key?: string; level?: 'warn' | 'error' } = {}): void {
  if (said.has(key)) return
  said.add(key)
  console[level](message)
}
