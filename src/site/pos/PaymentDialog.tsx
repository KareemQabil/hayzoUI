/** Taking the money: in cash, by card, or part of each. */
import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Alert, AmountText, Button, CurrencyField, Dialog, NumericKeypad, SegmentedControl, Spinner } from '@hayzo/react'
import { compare, isZero, money, subtract, type Money } from '@hayzo/arabic/money'
import type { Bi } from '../prefs'
import { CURRENCY } from './data'
import { paidOf, remainingOf, totalsOf, type Tender } from './till'
import { PRODUCT_MAP, type TillHook } from './use-till'

type Say = (text: Bi) => string

/** The exact amount, then the nearest round amounts a customer hands over. */
export function quickAmounts(rest: Money): Money<number>[] {
  const minor = Number(rest.minor)
  const round = [1000, 5000, 10000, 20000].map((note) => Math.ceil(minor / note) * note)
  return [...new Set([minor, ...round])].slice(0, 4).map((m) => money(m, CURRENCY))
}

export function PaymentDialog({ open, onClose, hook, say }: { open: boolean; onClose: () => void; hook: TillHook; say: Say }) {
  const { order } = hook.till
  const running = order.attempt?.state === 'waiting'
  return (
    <Dialog open={open} onOpenChange={onClose} dismissible={!running} title={say({ ar: 'الدفع', en: 'Payment' })} className="hzs-pos-dialog">
      {/* A new order starts with an empty form. */}
      <Payment key={order.id} hook={hook} say={say} />
    </Dialog>
  )
}

function Payment({ hook, say }: { hook: TillHook; say: Say }) {
  const { till, online } = hook
  const { order } = till
  const [method, setMethod] = useState<'cash' | 'card'>(order.attempt ? 'card' : 'cash')
  const total = totalsOf(order, PRODUCT_MAP).gross
  const rest = remainingOf(order, PRODUCT_MAP)
  const running = order.attempt !== null && order.attempt.state !== 'declined'
  // The pressed button leaves with its step. Whoever works by keyboard goes on in the next step, not from the page.
  const steps = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const active = document.activeElement
    const place = steps.current
    if (place && (active === null || active === document.body)) place.querySelector<HTMLElement>('button[data-autofocus], [data-autofocus] input')?.focus()
  }, [order.attempt?.state, order.tenders.length])

  return (
    <div className="hzs-pos-pay" ref={steps}>
      <dl className="hzs-pos-due">
        <div data-strong=""><dt>{say({ ar: 'المطلوب الآن', en: 'Due now' })}</dt><dd><AmountText value={rest} /></dd></div>
        {order.tenders.length > 0 ? <div><dt>{say({ ar: 'الإجمالي', en: 'Total' })}</dt><dd><AmountText value={total} /></dd></div> : null}
      </dl>
      {order.tenders.length > 0 ? <Tenders hook={hook} say={say} /> : null}
      {isZero(rest) ? (
        <Button size="lg" data-autofocus="" onPress={() => hook.dispatch({ type: 'finish-free', at: new Date().toISOString() })}>{say({ ar: 'إنهاء البيع بلا دفع', en: 'Finish without payment' })}</Button>
      ) : (
        <>
          <SegmentedControl
            label={say({ ar: 'وسيلة الدفع', en: 'Payment method' })}
            hideLabel
            fullWidth
            size="lg"
            value={method}
            onValueChange={(next) => next && setMethod(next)}
            options={[{ value: 'cash', label: say({ ar: 'نقدًا', en: 'Cash' }), disabled: running }, { value: 'card', label: say({ ar: 'بطاقة', en: 'Card' }) }]}
          />
          {method === 'cash' ? <Cash key={order.tenders.length} rest={rest} hook={hook} say={say} /> : <Card rest={rest} online={online} hook={hook} say={say} />}
        </>
      )}
    </div>
  )
}

function Tenders({ hook, say }: { hook: TillHook; say: Say }) {
  const { order } = hook.till
  const [failed, setFailed] = useState(false)
  const remove = async (tender: Tender, index: number) => {
    if (tender.kind === 'cash') hook.dispatch({ type: 'remove-cash', index })
    else setFailed(!(await hook.reverse(tender.key)))
  }
  return (
    <>
      <ul className="hzs-pos-rows" aria-label={say({ ar: 'ما دُفع', en: 'Already paid' })}>
        {order.tenders.map((tender, index) => (
          <li key={tender.kind === 'card' ? tender.key : index}>
            <span>{tender.kind === 'cash' ? say({ ar: 'نقدًا', en: 'Cash' }) : say({ ar: 'بطاقة', en: 'Card' })}</span>
            <AmountText value={tender.amount} />
            <Button size="sm" variant="ghost" tone="danger" loading={tender.kind === 'card' && hook.asking} disabled={tender.kind === 'card' && !hook.online} onPress={() => void remove(tender, index)}>
              {tender.kind === 'cash' ? say({ ar: 'إزالة النقدية', en: 'Remove the cash' }) : say({ ar: 'رد المبلغ إلى البطاقة', en: 'Refund the card' })}
            </Button>
          </li>
        ))}
      </ul>
      {failed ? <Alert tone="danger" title={say({ ar: 'لم يصل رد من البنك', en: 'The bank did not answer' })} description={say({ ar: 'لم يتأكد رد المبلغ. أعد المحاولة: لن يُرد مرتين.', en: 'The refund is not confirmed. Try again: it is not refunded twice.' })} /> : null}
    </>
  )
}

function Cash({ rest, hook, say }: { rest: Money; hook: TillHook; say: Say }) {
  const [amount, setAmount] = useState<Money<number> | null>(null)
  const field = useRef<HTMLInputElement>(null)
  const order = amount === null ? -1 : compare(amount, rest)
  const take = (event: FormEvent) => {
    event.preventDefault()
    if (amount !== null && amount.minor > 0) hook.dispatch({ type: 'cash', amount, at: new Date().toISOString() })
  }
  return (
    <form className="hzs-pos-cash" onSubmit={take}>
      <CurrencyField ref={field} data-autofocus="" size="lg" clearable label={say({ ar: 'المبلغ المستلم من العميل', en: 'Amount received from the customer' })} currency={CURRENCY} value={amount} onValueChange={(next) => setAmount(next as Money<number> | null)} />
      <NumericKeypad label={say({ ar: 'لوحة المبلغ', en: 'Amount keypad' })} target={field} currency={CURRENCY} quickAmounts={quickAmounts(rest)} />
      <p className="hzs-pos-change" role="status">
        {amount === null || amount.minor === 0 ? say({ ar: 'اكتب المبلغ أو الصقه أو اختره.', en: 'Type, paste or pick the amount.' }) : order >= 0 ? <>{say({ ar: 'الباقي للعميل', en: 'Change' })} <strong><AmountText value={subtract(amount, rest)} /></strong></> : <>{say({ ar: 'يبقى على العميل', en: 'Still due' })} <strong><AmountText value={subtract(rest, amount)} /></strong></>}
      </p>
      <Button type="submit" size="lg" disabled={amount === null || amount.minor <= 0}>{amount === null || order >= 0 ? say({ ar: 'إتمام البيع', en: 'Complete the sale' }) : say({ ar: 'تسجيل هذا الجزء', en: 'Take this part' })}</Button>
    </form>
  )
}

function Card({ rest, online, hook, say }: { rest: Money; online: boolean; hook: TillHook; say: Say }) {
  const { order } = hook.till
  const [silent, setSilent] = useState(false)
  const state = order.attempt?.state
  const partial = paidOf(order).minor > 0
  const ask = async () => setSilent(!(await hook.askBank()))

  if (state === 'waiting')
    return (
      <div className="hzs-pos-wait" role="status">
        <Spinner label={say({ ar: 'بانتظار رد البنك', en: 'Waiting for the bank' })} />
        <p>{say({ ar: 'بانتظار رد البنك… لا تُعد تمرير البطاقة.', en: 'Waiting for the bank… Do not present the card again.' })}</p>
      </div>
    )
  if (state === 'unknown')
    return (
      <Alert
        tone="warning"
        live="assertive"
        title={say({ ar: 'لم يصل رد البنك، وقد يكون المبلغ خُصم', en: 'No answer from the bank; the money may have been taken' })}
        description={
          !online ? say({ ar: 'يعود السؤال متاحًا حين يعود الاتصال. يمكنك تعليق الطلب وخدمة العميل التالي.', en: 'You can ask once the connection is back. You can hold the order and serve the next customer.' })
          : silent ? say({ ar: 'لم يصل رد هذه المرة أيضًا. السؤال لا يخصم شيئًا، فأعده.', en: 'No answer this time either. Asking takes no money, so ask again.' })
          : say({ ar: 'اسأل البنك عن هذه العملية قبل أي محاولة أخرى. السؤال لا يخصم شيئًا.', en: 'Ask the bank about this payment before any other attempt. Asking takes no money.' })
        }
        actions={<Button data-autofocus="" loading={hook.asking} disabled={!online} onPress={() => void ask()}>{say({ ar: 'سؤال البنك عن النتيجة', en: 'Ask the bank for the result' })}</Button>}
      />
    )
  return (
    <div className="hzs-pos-card">
      {state === 'declined' ? <Alert tone="danger" title={say({ ar: 'رفض البنك العملية', en: 'The bank declined the payment' })} description={say({ ar: 'لم يُخصم شيء. جرّب بطاقة أخرى أو استلم المبلغ نقدًا.', en: 'Nothing was taken. Try another card or take cash.' })} /> : null}
      {!online ? <Alert tone="warning" title={say({ ar: 'البطاقة تحتاج إلى اتصال', en: 'Cards need a connection' })} description={say({ ar: 'البيع النقدي مستمر، ويُرسل وحده حين يعود الاتصال.', en: 'Cash sales go on, and are sent by themselves when the connection is back.' })} /> : null}
      <p>{partial ? say({ ar: 'يُخصم الجزء المتبقي وحده.', en: 'Only the part still due is charged.' }) : say({ ar: 'مرّر البطاقة على الجهاز بعد الضغط.', en: 'Present the card to the terminal after pressing.' })}</p>
      <Button size="lg" data-autofocus="" disabled={!online} onPress={() => void hook.chargeRest()}>
        {state === 'declined' ? say({ ar: 'محاولة ببطاقة أخرى', en: 'Try another card' }) : say({ ar: 'خصم المبلغ من البطاقة', en: 'Charge the card' })} <AmountText value={rest} />
      </Button>
    </div>
  )
}
