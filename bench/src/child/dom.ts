/** Puts a jsdom window on the global object, before React is loaded. */
export function installDom(window: Record<string, unknown>): void {
  const names = Object.getOwnPropertyNames(window).filter((name) => !(name in globalThis) && !/^\d+$/.test(name))
  for (const name of [...names, 'navigator', 'Event', 'EventTarget', 'CustomEvent']) {
    Object.defineProperty(globalThis, name, { value: window[name], configurable: true, writable: true })
  }
  Object.assign(globalThis, { window: globalThis, self: globalThis, document: window['document'], IS_REACT_ACT_ENVIRONMENT: true })
  const target = globalThis as Record<string, unknown>
  for (const name of ['addEventListener', 'removeEventListener', 'dispatchEvent', 'getComputedStyle', 'requestAnimationFrame', 'cancelAnimationFrame', 'getSelection']) {
    const fn = window[name]
    if (typeof fn === 'function') target[name] = (fn as (...args: unknown[]) => unknown).bind(window)
  }
  target['matchMedia'] ??= (query: string) => ({ matches: false, media: query, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {} })
}
