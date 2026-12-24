/** One sale as a receipt: on screen, and alone on a page of its own for the printer. */
import { useEffect, useState } from 'react'
import { ExperienceScope, Receipt } from '@hayzo/react'
import type { ReceiptDocument } from '@hayzo/arabic/escpos'
import { useSite, type Bi } from '../prefs'
import { SAMPLE_TAX_RATE } from './data'
import { reviveTill, type Sale } from './till'
import { TILL_KEY } from './use-till'

/** 2026-12-24 14:05 in the time of this device. */
export function stamp(iso: string): string {
  const d = new Date(iso)
  const two = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())} ${two(d.getHours())}:${two(d.getMinutes())}`
}

export function receiptOf(sale: Sale, say: (text: Bi) => string): ReceiptDocument {
  return {
    store: { name: say({ ar: 'بقالة الركن', en: 'Corner Grocery' }), lines: [say({ ar: 'إيصال تجريبي، ليس فاتورة ضريبية', en: 'Sample receipt, not a tax invoice' })] },
    number: sale.number,
    meta: [
      { label: say({ ar: 'الوقت', en: 'Time' }), value: stamp(sale.at), code: true },
      ...(sale.customer ? [{ label: say({ ar: 'العميل', en: 'Customer' }), value: sale.customer.name }] : []),
    ],
    lines: sale.lines,
    discount: sale.discount ?? undefined,
    tax: { rate: SAMPLE_TAX_RATE, amountIs: 'gross', label: say({ ar: 'ضريبة (نسبة تجريبية)', en: 'Tax (example rate)' }) },
    payments: sale.tenders.map((t) => ({ label: t.kind === 'cash' ? say({ ar: 'نقدًا', en: 'Cash' }) : say({ ar: 'بطاقة', en: 'Card' }), amount: t.amount })),
    footer: [say({ ar: 'شكرًا لزيارتكم', en: 'Thank you' })],
  }
}

/** `#/site/pos/receipt/T1-000001`: what the hidden frame of `printSale` loads. */
export function ReceiptPage({ number }: { number: string }) {
  const { t, prefs } = useSite()
  const [sale] = useState(() => {
    try {
      return reviveTill(localStorage.getItem(TILL_KEY))?.sales.find((s) => s.number === number) ?? null
    } catch {
      return null
    }
  })
  useEffect(() => {
    // Told to the page that asked for it, after the fonts are in: a receipt measured before them is cut short.
    if (window.parent !== window && sale) void document.fonts.ready.then(() => window.parent.postMessage({ type: 'hz-receipt-ready', number }, window.location.origin))
  }, [sale, number])
  if (!sale) return <p className="hzs-pos-missing">{t({ ar: 'لا إيصال بهذا الرقم على هذا الجهاز.', en: 'No receipt with this number on this device.' })}</p>
  return (
    <ExperienceScope selection={{ visual: 'quiet', context: 'pos', locale: prefs.language === 'ar' ? 'ar-EG' : 'en-US', region: 'EG', numerals: prefs.numerals }}>
      <Receipt receipt={receiptOf(sale, t)} headingLevel={1} />
    </ExperienceScope>
  )
}

/** Prints one receipt from a hidden frame, so the page around it is not printed. Resolves to false when it never got ready. */
export function printSale(number: string): Promise<boolean> {
  return new Promise((resolve) => {
    const frame = document.createElement('iframe')
    frame.title = number
    frame.setAttribute('aria-hidden', 'true')
    frame.tabIndex = -1
    frame.style.cssText = 'position:fixed;inset-inline-start:-9999px;inline-size:80mm;block-size:200mm;border:0'
    const done = (ok: boolean) => {
      window.removeEventListener('message', on)
      clearTimeout(timer)
      if (!ok) frame.remove()
      resolve(ok)
    }
    const on = (event: MessageEvent) => {
      if (event.source !== frame.contentWindow || (event.data as { type?: string } | null)?.type !== 'hz-receipt-ready') return
      const page = frame.contentWindow!
      // Some browsers return from print() before the dialog closes: the frame stays until it says it is done.
      page.addEventListener('afterprint', () => setTimeout(() => frame.remove(), 0), { once: true })
      page.focus()
      page.print()
      done(true)
    }
    const timer = setTimeout(() => done(false), 8000)
    window.addEventListener('message', on)
    frame.src = `${window.location.pathname}#/site/pos/receipt/${number}`
    document.body.append(frame)
  })
}
