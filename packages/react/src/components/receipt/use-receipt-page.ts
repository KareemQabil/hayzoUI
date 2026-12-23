/**
 * The length of a thermal receipt. CSS has no "as long as the content" for `@page { size }` (`58mm auto` is not valid),
 * so the recipe states a fixed page and this hook replaces it, for the time of one print, with a page exactly as long
 * as the receipt. The receipt has its paper width on screen too, so what is measured is what is printed.
 *
 * Without it (scripts off, or a policy that forbids inline styles) the recipe's 297 mm page is used.
 */
import { useEffect, useId, type RefObject } from 'react'

export type ReceiptPaper = '58mm' | '80mm' | 'a4'

const MM_PER_PX = 25.4 / 96

/** The rules of one print. Exported for the test. */
export function receiptPageCss(name: string, paper: '58mm' | '80mm', heightPx: number): string {
  // One spare millimetre: a height rounded down would push the last line to a second page.
  const height = Math.max(20, Math.ceil(heightPx * MM_PER_PX) + 1)
  return `@page ${name} { size: ${paper} ${height}mm; margin: 0 }\n@media print { [data-hz-page='${name}'] { page: ${name} } }`
}

export function useReceiptPage(ref: RefObject<HTMLElement | null>, paper: ReceiptPaper): void {
  const name = `hz-receipt-${useId().replace(/\W/g, '')}`
  useEffect(() => {
    const view = ref.current?.ownerDocument.defaultView
    if (!view || paper === 'a4') return
    let style: HTMLStyleElement | null = null
    const after = () => {
      style?.remove()
      style = null
      ref.current?.removeAttribute('data-hz-page')
    }
    const before = () => {
      after()
      const root = ref.current
      if (!root) return
      style = root.ownerDocument.createElement('style')
      style.textContent = receiptPageCss(name, paper, root.getBoundingClientRect().height)
      root.setAttribute('data-hz-page', name)
      root.ownerDocument.head.append(style)
    }
    view.addEventListener('beforeprint', before)
    view.addEventListener('afterprint', after)
    return () => {
      view.removeEventListener('beforeprint', before)
      view.removeEventListener('afterprint', after)
      after()
    }
  }, [ref, paper, name])
}
