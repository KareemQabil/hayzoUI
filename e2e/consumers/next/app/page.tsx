// A server component. The pure functions run on the server only: none of their code reaches the browser from here.
import { formatDate } from '@hayzo/arabic/date'
import { formatMoney, parseMoney } from '@hayzo/arabic/money'
import { formatNumber } from '@hayzo/arabic/number'
import { counted } from '@hayzo/arabic/plural'
import { Button, BUTTON_CONTRACT, ExperienceScope } from '@hayzo/react'

const INVOICE = { one: 'فاتورة', two: 'فاتورتان', few: 'فواتير', many: 'فاتورة', other: 'فاتورة' }

export default function Page() {
  const total = parseMoney('١٬٢٥٠٫٥٠', 'EGP')
  return (
    <main>
      <h1>ملخص اليوم</h1>
      <p data-testid="money">{total.money ? formatMoney(total.money) : 'غير صالح'}</p>
      <p data-testid="number">{formatNumber('1250.5', { numerals: 'arab' })}</p>
      <p data-testid="date">{formatDate('2026-12-23')}</p>
      <p data-testid="count">{counted(3, INVOICE)}</p>
      {/* Plain data read through the same import as the components. */}
      <p data-testid="contract">{BUTTON_CONTRACT.id}</p>
      {/* Client components rendered by a server page, with no 'use client' file of our own. */}
      <ExperienceScope>
        <Button type="submit">حفظ</Button>
      </ExperienceScope>
      <nav><p><a href="/form">نموذج الفاتورة</a></p></nav>
    </main>
  )
}
