// The first screen a newcomer writes. Its lines are counted by scripts/release/consumer.mjs.
import { useState } from 'react'
import { parseMoney, formatMoney } from '@hayzo/arabic/money'
import { Button, ExperienceScope, TextField } from '@hayzo/react'

export function App() {
  const [text, setText] = useState<string | null>(null)
  const amount = parseMoney(text ?? '', 'EGP')
  return (
    <ExperienceScope>
      <main>
        <h1>فاتورة جديدة</h1>
        <TextField label="المبلغ" inputMode="decimal" value={text} onValueChange={setText} />
        <Button disabled={!amount.money}>حفظ</Button>
        <output>{amount.money ? formatMoney(amount.money) : 'اكتب مبلغًا'}</output>
      </main>
    </ExperienceScope>
  )
}
