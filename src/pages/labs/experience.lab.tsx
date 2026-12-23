import { useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { RadioGroup, useExperience } from '@hayzo/react'
import { Experience, type ExperienceEntry } from '@hayzo/react/experience'
import { GRAMMARS, GRAMMAR_IDS, TASKS, labelOf, posShiftCloseSample, type GrammarId, type StateKind, type TaskId } from '@hayzo/experience'

const egp = (minor: number) => ({ minor, currency: 'EGP' as const })

/** A made-up catalogue: prices and tax amounts are minor units chosen for the sample, not rates. */
export const PRODUCTS = [
  { id: 'p1', name: 'قهوة تركي محوّجة 250 جم', price: egp(14500), tax: 2030, stock: 34, sku: 'CF-0250' },
  { id: 'p2', name: 'شاي Lipton أخضر', price: egp(6250), tax: 875, stock: 120, sku: 'TE-LIP-25' },
  { id: 'p3', name: 'مياه معدنية 1.5 لتر', price: egp(1200), tax: 0, stock: 480, sku: 'WT-1500' },
  { id: 'p4', name: 'بسكويت Digestive بالشوكولاتة', price: egp(4875), tax: 683, stock: 57, sku: 'BS-DG-CH' },
  { id: 'p5', name: 'جبنة رومي قديمة', price: egp(23800), tax: 0, stock: 9, sku: 'CH-RM-01' },
  { id: 'p6', name: 'Nescafé Gold برطمان', price: egp(31500), tax: 4410, stock: 18, sku: 'CF-NG-100' },
  { id: 'p7', name: 'عصير مانجو طازج', price: egp(5500), tax: 770, stock: 22, sku: 'JU-MNG' },
  { id: 'p8', name: 'زبادي يوناني قليل الدسم بالعسل والمكسرات المحمصة', price: egp(3950), tax: 0, stock: 41, sku: 'YG-GR-HN' },
  { id: 'p9', name: 'كيك «أمّ علي»', price: egp(8900), tax: 1246, stock: 6, sku: 'CK-OMA' },
  { id: 'p10', name: 'Croissant بالزبدة', price: egp(3500), tax: 490, stock: 25, sku: 'BK-CR-01' },
] as const

const line = (product: number, quantity: number) => {
  const { id, name, price } = PRODUCTS[product]!
  return { id, product: name, quantity, 'unit-price': price, 'line-total': egp(price.minor * quantity) }
}

function samples(t: (ar: string, en: string) => string): Record<TaskId, Record<string, unknown>> {
  const invoice = (number: string, date: string, due: string, amount: number, paid: number, status: string): ExperienceEntry => ({ id: number, number, date, 'due-date': due, amount: egp(amount), paid: egp(paid), remaining: egp(amount - paid), status })
  return {
    'pos.checkout': {
      catalogue: PRODUCTS,
      'order-lines': [line(0, 2), line(3, 1), line(6, 3)],
      subtotal: egp(50375),
      discount: egp(2500),
      tax: egp(7053),
      total: egp(54928),
      customer: 'منى Adel عبد الرحمن',
      'customer-phone': '+201001234567',
      connection: t('متصل', 'Online'),
      'pending-sync': 0,
    },
    'pos.shift-close': {
      'shift-id': 'SH-2026-1223-02',
      cashier: 'سارة Magdy',
      'opened-at': '2026-12-23T09:05:00+02:00',
      denominations: posShiftCloseSample.denominations.map((row, i) => ({ id: `d${i}`, ...row })),
      'payments-by-method': [
        { id: 'cash', method: t('نقدي', 'Cash'), amount: egp(458250), count: 61 },
        { id: 'card', method: t('بطاقة Meeza', 'Meeza card'), amount: egp(312400), count: 38 },
        { id: 'wallet', method: 'Vodafone Cash', amount: egp(47150), count: 9 },
      ],
      'expected-cash': posShiftCloseSample.expectedCash,
      'counted-cash': posShiftCloseSample.countedCash,
      variance: posShiftCloseSample.variance,
      connection: t('متصل', 'Online'),
    },
    'erp.customer-ledger': {
      customers: [
        { id: 'c1', name: 'مؤسسة النور للتوريدات', code: 'CUS-0148', balance: egp(1845000), phone: '+201001234567' },
        { id: 'c2', name: 'Delta Foods دلتا للأغذية', code: 'CUS-0152', balance: egp(0), phone: '+201112345678' },
        { id: 'c3', name: 'صيدلية الشفاء', code: 'CUS-0161', balance: egp(236750), phone: '+201223456789' },
      ],
      'customer-name': 'مؤسسة النور للتوريدات',
      'customer-code': 'CUS-0148',
      'customer-phone': '+201001234567',
      'credit-limit': egp(5000000),
      balance: egp(1845000),
      overdue: egp(620000),
      'last-payment': '2026-12-02',
      invoices: [
        invoice('INV-2026-0912', '2026-10-05', '2026-11-04', 920000, 300000, t('متأخرة', 'Overdue')),
        invoice('INV-2026-0987', '2026-11-18', '2026-12-28', 750000, 0, t('مستحقة', 'Due')),
        invoice('INV-2026-1033', '2026-12-10', '2027-01-09', 475000, 0, t('جديدة', 'New')),
      ],
      connection: t('متصل', 'Online'),
    },
  }
}

/** Sample values of the shipped tasks in the language of the scope. */
export function useSamples() {
  const ar = useExperience().locale.startsWith('ar')
  return useMemo(() => samples((a, e) => (ar ? a : e)), [ar])
}

const WIDTH: Record<GrammarId, number> = { 'operator-dense': 1180, 'touch-guided': 1000, 'balanced-responsive': 1180 }
const KINDS: readonly { kind: StateKind; ar: string; en: string }[] = [
  { kind: 'ready', ar: 'جاهزة', en: 'Ready' },
  { kind: 'empty', ar: 'فارغة', en: 'Empty' },
  { kind: 'partial', ar: 'ناقصة', en: 'Partial' },
  { kind: 'error', ar: 'خطأ', en: 'Error' },
  { kind: 'offline', ar: 'بلا اتصال', en: 'Offline' },
]

/** Below this scale a 40 px control is under the 24 px a finger needs, so the screen is a picture and not something to operate. */
const USABLE = 0.6

/** Shows a screen of a fixed width at the width there is: every composition fits its column. */
function Miniature({ width, children }: { width: number; children: ReactNode }) {
  const frame = useRef<HTMLDivElement>(null)
  const [zoom, setZoom] = useState(0.42)
  useLayoutEffect(() => {
    if (!frame.current || typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(([entry]) => entry && entry.contentRect.width > 0 && setZoom(Math.min(1, entry.contentRect.width / width)))
    observer.observe(frame.current)
    return () => observer.disconnect()
  }, [width])
  return (
    <div ref={frame} style={{ overflow: 'clip' }}>
      <div style={{ inlineSize: width, zoom }} inert={zoom < USABLE}>{children}</div>
    </div>
  )
}

function ExperienceLab() {
  const lang = useExperience().locale.startsWith('ar') ? 'ar' : 'en'
  const values = useSamples()
  const [kind, setKind] = useState<StateKind>('ready')
  return (
    <div style={{ display: 'grid', gap: 32, gridTemplateColumns: 'minmax(0, 1fr)', fontFamily: 'var(--hz-typography-family-ui)', lineHeight: 1.7 }}>
      <RadioGroup orientation="horizontal" label={lang === 'ar' ? 'حالة المهام' : 'State of the tasks'} value={kind} onValueChange={(next) => next && setKind(next)} options={KINDS.map((k) => ({ value: k.kind, label: k[lang] }))} />
      {Object.values(TASKS).map((task) => (
        <section key={task.id} aria-label={labelOf(task.intent.goal, lang) ?? task.id} style={{ display: 'grid', gap: 12, minInlineSize: 0 }}>
          <strong>{labelOf(task.intent.goal, lang)}</strong>
          <div style={{ display: 'grid', gap: 16, gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 360px), 1fr))', alignItems: 'start' }}>
            {GRAMMAR_IDS.map((id) => (
              <figure key={id} style={{ margin: 0, minInlineSize: 0 }}>
                <figcaption style={{ marginBlockEnd: 6 }}>{GRAMMARS[id].name[lang]}</figcaption>
                <Miniature width={WIDTH[id]}>
                  <Experience
                    task={task}
                    grammar={id}
                    situation={{ viewport: GRAMMARS[id].defaults.viewport, inputModality: GRAMMARS[id].defaults.inputModality }}
                    values={values[task.id as TaskId]}
                    state={task.states.find((state) => state.kind === kind)?.id}
                    label={`${GRAMMARS[id].name[lang]}${lang === 'ar' ? '، ' : ', '}${labelOf(task.actions.find((a) => a.importance === 'primary')!.label, lang)}`}
                  />
                </Miniature>
              </figure>
            ))}
          </div>
        </section>
      ))}
    </div>
  )
}

export const lab = { id: 'experience', title: { ar: 'المهمة نفسها بثلاث تجارب', en: 'One task, three experiences' }, component: ExperienceLab }
