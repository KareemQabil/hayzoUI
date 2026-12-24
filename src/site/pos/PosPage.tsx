/** `#/site/pos`: one sale from the search to the receipt, composed from `posCheckout` and drawn by `<Experience>`. */
import { useMemo, useState, type KeyboardEvent } from 'react'
import { Alert, AmountText, AutoText, Button, Dialog, ExperienceScope, IconButton, LtrIsland, NumberField, PercentField, QuantityField, Receipt, SegmentedControl, Switch, Table, ToastProvider, useToast } from '@hayzo/react'
import { Experience, type ExperienceEntry, type ExperienceSlotInfo } from '@hayzo/react/experience'
import { posCheckout, type GrammarId } from '@hayzo/experience'
import { LENIENT_SEARCH, matchTokens, normalizeDigits } from '@hayzo/arabic'
import { lineTotals } from '@hayzo/arabic/escpos'
import { formatMoney, isZero, type Money } from '@hayzo/arabic/money'
import { useSite, type Bi } from '../prefs'
import { T } from '../ui/text'
import { SITE_CATALOGUE } from '../brand'
import { CustomerDialog } from './CustomerDialog'
import { CURRENCY, PRODUCTS } from './data'
import { PaymentDialog } from './PaymentDialog'
import { printSale, receiptOf, stamp } from './SaleReceipt'
import { LOCKS, MESSAGES, OBSTACLES } from './texts'
import { changeOf, documentOf, lockOf, obstacleOf, remainingOf, totalsOf, type Sale } from './till'
import { PRODUCT_MAP, useTill, type TillHook } from './use-till'
import type { ServerOptions } from './server'
import './pos.css'

type Say = (text: Bi) => string
type Panel = 'pay' | 'customer' | 'discount' | 'held' | 'sales' | null

const WAYS: Record<'touch-guided' | 'operator-dense', { context: 'pos' | 'erp'; name: Bi }> = {
  'touch-guided': { context: 'pos', name: { ar: 'لمس', en: 'Touch' } },
  'operator-dense': { context: 'erp', name: { ar: 'لوحة مفاتيح وماسح', en: 'Keyboard and scanner' } },
}

export function PosPage({ delay }: { delay?: ServerOptions['delay'] }) {
  const { prefs, motion, t } = useSite()
  const hook = useTill({ delay })
  const [way, setWay] = useState<keyof typeof WAYS>('touch-guided')
  return (
    <div className="hzs-pos">
      <header className="hzs-pos-head">
        <h1><T text={{ ar: 'نقطة البيع', en: 'Point of sale' }} /></h1>
        <p><T text={{ ar: 'عملية بيع كاملة من البحث إلى الإيصال، مبنية بمكوّنات المكتبة وحدها. المتجر والأسعار والبنك والخادم كلها محاكاة داخل متصفحك، ونسبة الضريبة مثال.', en: 'A whole sale from search to receipt, built only with the library’s components. The shop, prices, bank and server are all simulated in your browser, and the tax rate is an example.' }} /></p>
      </header>
      <ExperienceScope
        catalogue={SITE_CATALOGUE}
        selection={{ visual: 'quiet', brand: 'site', context: WAYS[way].context, appearance: prefs.appearance, locale: prefs.language === 'ar' ? 'ar-EG' : 'en-US', region: 'EG', currency: CURRENCY, numerals: prefs.numerals, motion }}
        paint
        className="hzs-pos-scope"
      >
        <ToastProvider placement="block-start">
          <Till hook={hook} way={way} setWay={setWay} say={t} />
        </ToastProvider>
      </ExperienceScope>
    </div>
  )
}

function Till({ hook, way, setWay, say }: { hook: TillHook; way: keyof typeof WAYS; setWay: (way: keyof typeof WAYS) => void; say: Say }) {
  const { till, dispatch, online } = hook
  const { order } = till
  const { locale, prefs } = useSite()
  const toast = useToast()
  const [panel, setPanel] = useState<Panel>(null)
  const [query, setQuery] = useState<string | null>(null)
  const [said, setSaid] = useState('')
  const [shown, setShown] = useState<string | null>(null)
  const [seen, setSeen] = useState(till.sales.length)
  const close = () => setPanel(null)

  // A sale has just been recorded, by whichever way it was paid: its receipt takes the place of the payment.
  if (till.sales.length !== seen) {
    setSeen(till.sales.length)
    if (till.sales.length > seen) {
      setShown(till.sales[0]!.id)
      setPanel(null)
    }
  }

  const totals = totalsOf(order, PRODUCT_MAP)
  const lock = lockOf(order)
  const customer = till.customers.find((c) => c.id === order.customer)
  const waiting = till.sales.filter((s) => !s.sent).length
  const inWords = (value: Money) => formatMoney(value, { locale, numerals: prefs.numerals })

  const refuse = (why: Bi) => void toast.warning(say(why), { key: 'refused' })
  /** Runs a change to the order, or says why it cannot be changed. */
  const change = (action: Parameters<typeof dispatch>[0]) => (lock ? refuse(LOCKS[lock]) : dispatch(action))

  const add = (id: string) => {
    if (lock) return refuse(LOCKS[lock])
    const product = PRODUCT_MAP.get(id)!
    dispatch({ type: 'add', product: id })
    setSaid(product.weighed ? say({ ar: `أُضيف ${product.name}. اكتب الوزن.`, en: `${product.name} added. Enter the weight.` }) : say({ ar: `أُضيف ${product.name}.`, en: `${product.name} added.` }))
  }

  const catalogue = useMemo(() => {
    const text = (query ?? '').trim()
    const digits = normalizeDigits(text).text
    return PRODUCTS.filter((p) => text === '' || (/^\d+$/.test(digits) && p.barcode.includes(digits)) || matchTokens(text, p.name, LENIENT_SEARCH).match).map((p) => ({ id: p.id, name: p.name, price: p.price, stock: p.stock, sku: p.barcode }))
  }, [query])

  /** A scanner types the code and presses Enter, on an Arabic keyboard too. An exact code is an item, not a search. */
  const scan = (event: KeyboardEvent) => {
    if (event.key !== 'Enter' || !(event.target instanceof HTMLInputElement)) return
    const code = normalizeDigits(event.target.value.trim()).text
    const product = PRODUCTS.find((p) => p.barcode === code)
    if (!product) return
    event.preventDefault()
    event.stopPropagation()
    setQuery(null)
    add(product.id)
  }

  const lines = documentOf(order, PRODUCT_MAP).lines.map((line, i): ExperienceEntry => ({ id: order.lines[i]!.product, product: line.name, quantity: order.lines[i]!.quantity, 'unit-price': line.unitPrice, 'line-total': lineTotals(line).total }))

  const quantity = ({ entry, value }: ExperienceSlotInfo) => {
    const product = PRODUCT_MAP.get(String(entry!['id']))!
    const set = (next: string | null) => change({ type: 'quantity', product: product.id, quantity: next })
    return (
      <span className="hzs-pos-qty">
        <span data-cell="control">
          {product.weighed ? (
            <NumberField size="sm" label={say({ ar: `الوزن بالكيلوجرام: ${product.name}`, en: `Weight in kilograms: ${product.name}` })} placeholder={say({ ar: 'كجم', en: 'kg' })} readOnly={lock !== null} maxFractionDigits={3} min={0} value={value as string | null} onValueChange={(_, { canonical }) => set(canonical)} />
          ) : (
            <QuantityField size="sm" label={say({ ar: `الكمية: ${product.name}`, en: `Quantity: ${product.name}` })} readOnly={lock !== null} min={1} max={9999} value={value === null ? null : Number(value)} onValueChange={(next) => set(next === null ? null : String(next))} />
          )}
        </span>
        <IconButton size="sm" variant="ghost" tone="danger" label={say({ ar: `حذف ${product.name}`, en: `Remove ${product.name}` })} icon="trash" onPress={() => change({ type: 'remove', product: product.id })} />
      </span>
    )
  }

  const act = (action: string) => {
    if (action === 'pay') {
      const obstacle = obstacleOf(order)
      if (obstacle) refuse(OBSTACLES[obstacle])
      else setPanel('pay')
    } else if (action === 'set-customer') setPanel('customer')
    else if (action === 'apply-discount') lock ? refuse(LOCKS[lock]) : setPanel('discount')
    else if (action === 'void-order') change({ type: 'void' })
    else if (action === 'hold') order.attempt?.state === 'waiting' ? refuse(LOCKS['card-waiting']) : dispatch({ type: 'hold' })
    else if (action === 'reprint-receipt') till.sales[0] ? void print(till.sales[0]) : refuse({ ar: 'لا إيصال سابق على هذا الجهاز.', en: 'There is no earlier receipt on this device.' })
    else if (action === 'open-drawer') toast.info(say({ ar: 'لا درج نقدية متصل: هذه محاكاة.', en: 'No cash drawer is connected: this is a simulation.' }), { key: 'drawer' })
  }

  const print = async (sale: Sale) => {
    if (!(await printSale(sale.number))) toast.danger(say({ ar: 'تعذّر تجهيز الإيصال للطباعة. البيع مسجّل، ويمكن إعادة الطباعة.', en: 'The receipt could not be prepared for printing. The sale is recorded, and it can be printed again.' }), { key: 'print' })
  }

  const sale = till.sales.find((s) => s.id === shown)
  return (
    <div className="hzs-pos-till">
      <div className="hzs-pos-bar">
        <SegmentedControl label={say({ ar: 'طريقة العمل', en: 'Way of working' })} hideLabel size="sm" value={way} onValueChange={(next) => next && setWay(next)} options={(Object.keys(WAYS) as (keyof typeof WAYS)[]).map((value) => ({ value, label: say(WAYS[value].name) }))} />
        <span className="hzs-pos-actions">
          <Button size="sm" variant="outline" tone="neutral" disabled={till.held.length === 0} onPress={() => setPanel('held')}>{say({ ar: `المعلّقة: ${till.held.length}`, en: `On hold: ${till.held.length}` })}</Button>
          <Button size="sm" variant="outline" tone="neutral" disabled={till.sales.length === 0} onPress={() => setPanel('sales')}>{say({ ar: `المبيعات: ${till.sales.length}`, en: `Sales: ${till.sales.length}` })}</Button>
        </span>
      </div>

      {hook.stored ? null : <Alert tone="warning" title={say({ ar: 'هذا المتصفح لا يحفظ البيانات', en: 'This browser does not store data' })} description={say({ ar: 'البيع يعمل، لكن إعادة تحميل الصفحة تمحو الطلب والمبيعات غير المرسلة.', en: 'Selling works, but reloading the page loses the order and the sales not sent yet.' })} />}
      {lock === 'card-unknown' && panel !== 'pay' ? (
        <Alert tone="warning" title={say({ ar: 'عملية بطاقة بلا نتيجة معروفة', en: 'A card payment without a known result' })} description={say(LOCKS[lock])} actions={<Button size="sm" onPress={() => setPanel('pay')}>{say({ ar: 'متابعة الدفع', en: 'Back to the payment' })}</Button>} />
      ) : null}

      <Experience
        task={posCheckout}
        grammar={way satisfies GrammarId}
        situation={{ inputModality: way === 'touch-guided' ? 'touch' : 'keyboard' }}
        label={say({ ar: 'بيع', en: 'Sale' })}
        messages={MESSAGES}
        state={order.lines.length === 0 ? 'empty' : online ? 'building' : 'offline'}
        values={{
          'product-search': query,
          catalogue,
          'order-lines': lines,
          subtotal: totals.subtotal,
          discount: totals.discount ?? { minor: 0, currency: CURRENCY },
          tax: totals.tax,
          total: totals.gross,
          customer: customer?.name ?? say({ ar: 'بلا عميل', en: 'No customer' }),
          'customer-phone': customer?.phone ?? null,
          connection: online ? say({ ar: 'متصل', en: 'Online' }) : say({ ar: 'بلا اتصال', en: 'Offline' }),
          'pending-sync': waiting,
        }}
        slots={{ 'product-search': ({ fallback }) => <div onKeyDownCapture={scan}>{fallback}</div>, 'order-lines.quantity': quantity }}
        onItemValueChange={(item, value) => item === 'product-search' && setQuery(value as string | null)}
        onEntrySelect={(_, entry) => add(String(entry['id']))}
        onAction={act}
      />
      <p className="hzs-sr" role="status">{said}{said && order.lines.length > 0 ? ` ${say({ ar: 'الإجمالي', en: 'Total' })} ${inWords(totals.gross)}` : ''}</p>

      <Trouble hook={hook} say={say} />

      <PaymentDialog open={panel === 'pay'} onClose={close} hook={hook} say={say} />
      <CustomerDialog open={panel === 'customer'} onClose={close} hook={hook} say={say} />
      <DiscountDialog open={panel === 'discount'} onClose={close} hook={hook} say={say} />
      <Dialog open={panel === 'held'} onOpenChange={close} title={say({ ar: 'الطلبات المعلّقة', en: 'Orders on hold' })} className="hzs-pos-dialog">
        <ul className="hzs-pos-rows">
          {till.held.map((o) => (
            <li key={o.id}>
              <span><AutoText>{till.customers.find((c) => c.id === o.customer)?.name ?? PRODUCT_MAP.get(o.lines[0]!.product)!.name}</AutoText>{o.attempt?.state === 'unknown' ? <small> {say({ ar: 'نتيجة البطاقة غير معروفة', en: 'card result unknown' })}</small> : null}</span>
              <AmountText value={remainingOf(o, PRODUCT_MAP)} />
              <Button size="sm" onPress={() => { dispatch({ type: 'resume', id: o.id }); close() }}>{say({ ar: 'استئناف', en: 'Resume' })}</Button>
            </li>
          ))}
        </ul>
      </Dialog>
      <Dialog size="lg" open={panel === 'sales'} onOpenChange={close} title={say({ ar: 'مبيعات هذا الجهاز', en: 'Sales on this device' })}>
        <Table
          label={say({ ar: 'المبيعات', en: 'Sales' })}
          rows={till.sales}
          rowKey={(s) => s.id}
          columns={[
            { key: 'number', header: say({ ar: 'الإيصال', en: 'Receipt' }), accessor: (s) => s.number, minWidth: 150, cell: (s) => <Button variant="ghost" size="sm" onPress={() => { close(); setShown(s.id) }}><LtrIsland>{s.number}</LtrIsland></Button> },
            { key: 'total', header: say({ ar: 'الإجمالي', en: 'Total' }), type: 'money', accessor: (s) => Number(s.total.minor), minWidth: 130, cell: (s) => <AmountText value={s.total} /> },
            { key: 'sent', header: say({ ar: 'الإرسال', en: 'Sync' }), accessor: (s) => (s.sent ? 1 : 0), minWidth: 120, cell: (s) => (s.sent ? say({ ar: 'أُرسل', en: 'Sent' }) : say({ ar: 'ينتظر', en: 'Waiting' })) },
            { key: 'at', header: say({ ar: 'الوقت', en: 'Time' }), accessor: (s) => s.at, minWidth: 160, cell: (s) => <LtrIsland>{stamp(s.at)}</LtrIsland> },
          ]}
        />
      </Dialog>
      <Dialog
        open={sale !== undefined}
        onOpenChange={() => setShown(null)}
        title={say({ ar: 'تم البيع', en: 'Sale complete' })}
        description={sale && !sale.sent ? say(online ? { ar: 'مسجّل على هذا الجهاز، ويُرسل الآن.', en: 'Recorded on this device and being sent now.' } : { ar: 'مسجّل على هذا الجهاز، ويُرسل حين يعود الاتصال.', en: 'Recorded on this device; it is sent when the connection is back.' }) : undefined}
        className="hzs-pos-dialog"
        footer={sale ? <><Button data-autofocus="" onPress={() => setShown(null)}>{say({ ar: 'بيع جديد', en: 'New sale' })}</Button><Button variant="outline" onPress={() => print(sale)}>{say({ ar: 'طباعة الإيصال', en: 'Print the receipt' })}</Button></> : undefined}
      >
        {sale ? (
          <>
            {isZero(changeOf(sale)) ? null : <p className="hzs-pos-give">{say({ ar: 'أعطِ العميل', en: 'Give the customer' })} <strong><AmountText value={changeOf(sale)} /></strong></p>}
            <div className="hzs-pos-paper"><Receipt receipt={receiptOf(sale, say)} headingLevel={3} /></div>
          </>
        ) : null}
      </Dialog>
    </div>
  )
}

function DiscountDialog({ open, onClose, hook, say }: { open: boolean; onClose: () => void; hook: TillHook; say: Say }) {
  const { discount } = hook.till.order
  const [percent, setPercent] = useState<{ value: string | null; bad: boolean } | null>(null)
  const close = () => {
    setPercent(null)
    onClose()
  }
  const apply = () => {
    if (percent?.bad) return
    if (percent) hook.dispatch({ type: 'discount', percent: percent.value })
    close()
  }
  return (
    <Dialog open={open} onOpenChange={close} size="sm" title={say({ ar: 'خصم على الطلب كله', en: 'Discount on the whole order' })} className="hzs-pos-dialog">
      <form className="hzs-pos-pay" onSubmit={(event) => { event.preventDefault(); apply() }}>
        <PercentField data-autofocus="" label={say({ ar: 'نسبة الخصم', en: 'Discount rate' })} min={0} max={100} defaultValue={discount} onValueChange={(_, { canonical, status }) => setPercent({ value: canonical !== null && Number(canonical) > 0 ? canonical : null, bad: status === 'invalid' })} />
        <div className="hzs-pos-actions">
          <Button type="submit">{say({ ar: 'تطبيق', en: 'Apply' })}</Button>
          {discount ? <Button variant="ghost" tone="neutral" onPress={() => { hook.dispatch({ type: 'discount', percent: null }); close() }}>{say({ ar: 'إزالة الخصم', en: 'Remove the discount' })}</Button> : null}
        </div>
      </form>
    </Dialog>
  )
}

/** The switches that break things on purpose, and what really reached the other side. */
function Trouble({ hook, say }: { hook: TillHook; say: Say }) {
  const { conditions, setConditions, server, till } = hook
  const book = server.book()
  const charged = Object.values(book.charges).filter((c) => c.result === 'approved')
  return (
    <section className="hzs-pos-trouble" aria-labelledby="hzs-pos-trouble">
      <h2 id="hzs-pos-trouble">{say({ ar: 'جرّب المشكلات', en: 'Make it go wrong' })}</h2>
      <div className="hzs-pos-switches">
        <Switch label={say({ ar: 'الاتصال يعمل', en: 'Connection works' })} description={say({ ar: 'أطفئه وبِع نقدًا، ثم أعده.', en: 'Turn it off, sell for cash, then turn it on again.' })} checked={conditions.online} onCheckedChange={(next) => setConditions({ online: next })} />
        <Switch label={say({ ar: 'يضيع تأكيد كل عملية بيع', en: 'Every sale’s confirmation is lost' })} description={say({ ar: 'تصل العملية ولا يصل الرد، فيعيد الجهاز إرسالها.', en: 'The sale arrives and the answer does not, so the till sends it again.' })} checked={conditions.loseReceiptOfSale} onCheckedChange={(next) => setConditions({ loseReceiptOfSale: next })} />
        <SegmentedControl label={say({ ar: 'رد البنك على البطاقة', en: 'The bank’s answer to a card' })} value={conditions.card} onValueChange={(next) => next && setConditions({ card: next })} options={[{ value: 'approve', label: say({ ar: 'يقبل', en: 'Approves' }) }, { value: 'decline', label: say({ ar: 'يرفض', en: 'Declines' }) }, { value: 'lose-answer', label: say({ ar: 'يخصم ويضيع الرد', en: 'Charges, answer lost' }) }]} />
      </div>
      <dl className="hzs-pos-book" aria-label={say({ ar: 'ما وصل إلى الطرف الآخر', en: 'What reached the other side' })}>
        <div><dt>{say({ ar: 'طلبات بيع وصلت الخادم', en: 'Sale requests that reached the server' })}</dt><dd>{say({ ar: String(book.requests.sales), en: String(book.requests.sales) })}</dd></div>
        <div><dt>{say({ ar: 'عمليات بيع سجّلها', en: 'Sales it stored' })}</dt><dd>{say({ ar: String(Object.keys(book.sales).length), en: String(Object.keys(book.sales).length) })}</dd></div>
        <div><dt>{say({ ar: 'عمليات بيع على هذا الجهاز', en: 'Sales on this device' })}</dt><dd>{say({ ar: String(till.sales.length), en: String(till.sales.length) })}</dd></div>
        <div><dt>{say({ ar: 'مبالغ خُصمت من بطاقات', en: 'Card charges taken' })}</dt><dd>{say({ ar: String(charged.length), en: String(charged.length) })}</dd></div>
      </dl>
      <Button size="sm" variant="ghost" tone="neutral" onPress={hook.reset}>{say({ ar: 'البدء من جديد ومسح التجربة', en: 'Start over and clear the demo' })}</Button>
    </section>
  )
}
