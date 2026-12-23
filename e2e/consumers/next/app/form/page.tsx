'use client'
import { useState } from 'react'
import { formatMoney, parseMoney } from '@hayzo/arabic/money'
import { Button, Dialog, ExperienceScope, TextField } from '@hayzo/react'

export default function FormPage() {
  const [text, setText] = useState<string | null>(null)
  const [open, setOpen] = useState(false)
  const amount = parseMoney(text ?? '', 'EGP')
  return (
    <ExperienceScope>
      <main>
        <h1>فاتورة جديدة</h1>
        <TextField label="المبلغ" inputMode="decimal" value={text} onValueChange={setText} />
        <output data-testid="total">{amount.money ? formatMoney(amount.money) : 'اكتب مبلغًا'}</output>
        <Button disabled={!amount.money} onPress={() => setOpen(true)}>حفظ</Button>
        <Dialog open={open} onOpenChange={setOpen} title="تم الحفظ">
          <p>حُفظت الفاتورة.</p>
        </Dialog>
      </main>
    </ExperienceScope>
  )
}
