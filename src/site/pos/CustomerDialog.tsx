/** Choosing the customer, or adding one after a look at who is already there. */
import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Alert, AutoText, Button, Dialog, LtrIsland, PhoneField, SearchField, TextField } from '@hayzo/react'
import type { Bi } from '../prefs'
import { alreadyThere, readQuery, searchCustomers, type Likely } from './customers'
import type { Customer } from './data'
import type { TillHook } from './use-till'

type Say = (text: Bi) => string

export function CustomerDialog({ open, onClose, hook, say }: { open: boolean; onClose: () => void; hook: TillHook; say: Say }) {
  return (
    <Dialog open={open} onOpenChange={onClose} title={say({ ar: 'العميل', en: 'Customer' })} className="hzs-pos-dialog">
      <Picker onClose={onClose} hook={hook} say={say} />
    </Dialog>
  )
}

function Picker({ onClose, hook, say }: { onClose: () => void; hook: TillHook; say: Say }) {
  const { till, dispatch } = hook
  const [query, setQuery] = useState<string | null>(null)
  const [adding, setAdding] = useState(false)
  const found = searchCustomers(query ?? '', till.customers)
  const pick = (id: string | null) => {
    dispatch({ type: 'customer', id })
    onClose()
  }
  if (adding) return <NewCustomer from={query ?? ''} customers={till.customers} say={say} onBack={() => setAdding(false)} onPick={pick} onSave={(customer) => { dispatch({ type: 'new-customer', customer }); onClose() }} />
  return (
    <div className="hzs-pos-pay">
      <SearchField data-autofocus="" label={say({ ar: 'الاسم أو رقم الهاتف', en: 'Name or phone number' })} value={query} onValueChange={setQuery} resultCount={query === null ? null : found.length} onSearch={(_, { reason }) => { if (reason === 'submit' && query !== null && found.length === 1) pick(found[0]!.id) }} />
      <ul className="hzs-pos-rows" aria-label={say({ ar: 'العملاء', en: 'Customers' })}>
        {found.map((c) => (
          <li key={c.id}>
            <button type="button" className="hzs-pos-pick" aria-pressed={c.id === till.order.customer} onClick={() => pick(c.id)}>
              <AutoText>{c.name}</AutoText>
              {c.phone ? <LtrIsland>{c.phone}</LtrIsland> : null}
            </button>
          </li>
        ))}
      </ul>
      {found.length === 0 ? <p>{say({ ar: 'لا عميل بهذا الاسم أو الرقم.', en: 'No customer with this name or number.' })}</p> : null}
      <div className="hzs-pos-actions">
        <Button variant="outline" onPress={() => setAdding(true)}>{say({ ar: 'إضافة عميل جديد', en: 'Add a new customer' })}</Button>
        {till.order.customer !== null ? <Button variant="ghost" tone="neutral" onPress={() => pick(null)}>{say({ ar: 'بيع بلا عميل', en: 'Sell without a customer' })}</Button> : null}
      </div>
    </div>
  )
}

function NewCustomer({ from, customers, say, onBack, onPick, onSave }: { from: string; customers: readonly Customer[]; say: Say; onBack: () => void; onPick: (id: string) => void; onSave: (customer: Customer) => void }) {
  const start = readQuery(from)
  const [name, setName] = useState<string | null>(start.name || null)
  const [phone, setPhone] = useState<string | null>(null)
  const [phoneBad, setPhoneBad] = useState(false)
  const [tried, setTried] = useState(false)
  const [likely, setLikely] = useState<Likely[] | null>(null)
  const named = (name ?? '').trim()
  const first = useRef<HTMLInputElement>(null)
  useEffect(() => first.current?.focus(), [])

  const save = (sure: boolean) => {
    setTried(true)
    if (named === '' || phoneBad) return
    const same = sure ? [] : alreadyThere({ name: named, phone }, customers)
    if (same.length > 0) setLikely(same)
    else onSave({ id: `n${customers.length + 1}`, name: named, phone })
  }
  const edited = () => setLikely(null)
  return (
    <form className="hzs-pos-pay" noValidate onSubmit={(event: FormEvent) => { event.preventDefault(); save(false) }}>
      <TextField ref={first} label={say({ ar: 'الاسم', en: 'Name' })} required value={name} onValueChange={(next) => { setName(next); edited() }} error={tried && named === '' ? say({ ar: 'اكتب اسم العميل.', en: 'Enter the customer’s name.' }) : undefined} />
      <PhoneField label={say({ ar: 'الهاتف (اختياري)', en: 'Phone (optional)' })} defaultValue={null} onValueChange={(next) => { setPhone(next); edited() }} onStatusChange={(status) => setPhoneBad(status === 'invalid' || status === 'unsupported')} />
      {likely ? (
        <Alert tone="warning" live="assertive" title={say({ ar: 'قد يكون هذا العميل مسجّلًا', en: 'This customer may already be stored' })}>
          <ul className="hzs-pos-rows">
            {likely.map(({ customer, why }) => (
              <li key={customer.id}>
                <span><AutoText>{customer.name}</AutoText> — <AutoText>{say(why)}</AutoText></span>
                <Button size="sm" onPress={() => onPick(customer.id)}>{say({ ar: 'استخدامه', en: 'Use it' })}</Button>
              </li>
            ))}
          </ul>
        </Alert>
      ) : null}
      <div className="hzs-pos-actions">
        {likely ? <Button variant="outline" onPress={() => save(true)}>{say({ ar: 'شخص آخر، احفظه', en: 'Someone else, save' })}</Button> : <Button type="submit">{say({ ar: 'حفظ العميل', en: 'Save the customer' })}</Button>}
        <Button variant="ghost" tone="neutral" onPress={onBack}>{say({ ar: 'رجوع إلى البحث', en: 'Back to search' })}</Button>
      </div>
    </form>
  )
}
