import { useMemo, useState, type CSSProperties, type MouseEvent, type ReactNode } from 'react'
import { Button, RadioGroup, useExperience } from '@hayzo/react'
import { Experience, EXPERIENCE_LABELS, useExperienceTree, type ExperienceEntry } from '@hayzo/react/experience'
import { GRAMMARS, GRAMMAR_IDS, explain, labelOf, posCheckout, type Explanation, type GrammarId, type RegionKey, type StructureNode, type StructureRegion, type TraceAspect, type Viewport } from '@hayzo/experience'
import { PRODUCTS, useSamples } from './experience.lab'

/**
 * Layers Studio: one task seen three times. What it is about (information), where things are (structure), what a person
 * uses (embodied). Choosing anything in one view marks it in all three and shows the rules that put it there.
 */
type Subject = { type: 'information' | 'action' | 'region'; id: string }
interface Bi { ar: string; en: string }

const same = (a: Subject, b: Subject) => a.type === b.type && a.id === b.id
const IMPORTANCE: Record<string, Bi> = { critical: { ar: 'حرجة', en: 'Critical' }, primary: { ar: 'أساسية', en: 'Primary' }, secondary: { ar: 'ثانوية', en: 'Secondary' }, tertiary: { ar: 'تكميلية', en: 'Tertiary' } }
const REACH: Record<string, Bi> = { always: { ar: 'ظاهر دائمًا', en: 'Always in view' }, 'one-step': { ar: 'على بُعد خطوة', en: 'One step away' }, overflow: { ar: 'في «المزيد»', en: 'Behind “More”' } }
const VIEWPORT: Record<Viewport, Bi & { width: number | string }> = { narrow: { ar: 'هاتف', en: 'Phone', width: 400 }, medium: { ar: 'جهاز لوحي', en: 'Tablet', width: 860 }, wide: { ar: 'شاشة عريضة', en: 'Wide screen', width: '100%' } }
const ASPECT: Record<TraceAspect, Bi> = {
  facet: { ar: 'الدور', en: 'Role' }, region: { ar: 'المنطقة', en: 'Region' }, presence: { ar: 'الحضور', en: 'Presence' }, reach: { ar: 'القرب', en: 'Reach' },
  emphasis: { ar: 'الإبراز', en: 'Emphasis' }, arrangement: { ar: 'الترتيب', en: 'Arrangement' }, fields: { ar: 'الحقول', en: 'Fields' }, order: { ar: 'الموضع', en: 'Order' },
  accelerator: { ar: 'الاختصار', en: 'Shortcut' }, state: { ar: 'الحالة', en: 'State' }, focus: { ar: 'التركيز', en: 'Focus' }, content: { ar: 'اتجاه المحتوى', en: 'Content direction' },
}

const CSS = `
.hzl { display: grid; gap: 20px; grid-template-columns: minmax(0, 1fr); line-height: 1.7; font-family: var(--hz-typography-family-ui); font-size: var(--hz-control-label-size); color: var(--hz-color-text-primary); }
.hzl-bar { display: flex; flex-wrap: wrap; gap: 12px 40px; }
.hzl-body { display: grid; gap: 20px; grid-template-columns: minmax(0, 1fr); align-items: start; }
.hzl-steps { display: grid; gap: 20px; grid-template-columns: minmax(0, 1fr); min-inline-size: 0; }
@media (min-width: 1100px) { .hzl-body { grid-template-columns: minmax(0, 1fr) 320px; } .hzl-steps { grid-template-columns: minmax(0, 2fr) minmax(0, 3fr); } .hzl-wide { grid-column: 1 / -1; } .hzl-why { position: sticky; inset-block-start: 12px; max-block-size: calc(100vh - 24px); overflow-y: auto; } }
.hzl-step { min-inline-size: 0; display: grid; gap: 10px; align-content: start; }
.hzl-step > h4, .hzl-why > h4 { margin: 0; font-size: var(--hz-control-title-size); font-weight: var(--hz-typography-weight-action); }
.hzl-step > p, .hzl-muted { margin: 0; color: var(--hz-color-text-secondary); }
.hzl button.hzl-pick { box-sizing: border-box; display: flex; justify-content: space-between; align-items: center; gap: 12px; min-block-size: max(28px, var(--hz-control-target-min)); inline-size: 100%; padding: 2px 10px; font: inherit; line-height: 1.6; color: inherit; text-align: start; background: none; border: 1px solid transparent; border-radius: 6px; cursor: pointer; }
.hzl button.hzl-pick:hover { background: var(--hz-color-surface-hover); }
.hzl button:focus-visible { outline: 2px solid var(--hz-color-focus-ring); outline-offset: 1px; }
.hzl button.hzl-pick[aria-pressed='true'] { border-color: var(--hz-color-action-primary); background: var(--hz-color-action-primary-soft); }
@media (forced-colors: active) { .hzl button.hzl-pick[aria-pressed='true'] { outline: 2px solid Highlight; } }
.hzl-list { margin: 0; padding: 0; list-style: none; }
.hzl-list + strong { margin-block-start: 8px; }
.hzl-tag { flex: none; color: var(--hz-color-text-secondary); font-size: var(--hz-control-help-size); }
.hzl-box { box-sizing: border-box; min-inline-size: 0; block-size: 100%; padding: 6px; border: 1.5px dashed var(--hz-color-border-strong); border-radius: 8px; }
.hzl-box .hzl-pick { font-size: var(--hz-control-help-size); }
.hzl-box > .hzl-pick { font-weight: var(--hz-typography-weight-action); color: var(--hz-color-text-secondary); }
.hzl-slots { display: flex; gap: 4px; }
.hzl-slots[data-axis='block'] { flex-direction: column; }
.hzl-slots[data-axis='inline'] { flex-wrap: wrap; }
.hzl .hzl-slots[data-axis='inline'] > button.hzl-pick { inline-size: auto; }
.hzl .hzl-slots button.hzl-pick:not([aria-pressed='true']) { border-color: var(--hz-color-border-strong); }
.hzl .hzl-slots button.hzl-pick[data-kind='action'] { border-radius: 999px; }
.hzl-stack { display: flex; flex-direction: column; gap: 8px; min-inline-size: 0; }
.hzl-split { display: flex; gap: 8px; min-inline-size: 0; }
.hzl-why { box-sizing: border-box; min-inline-size: 0; display: grid; gap: 12px; padding: 16px; border: 1px solid var(--hz-color-border-default); border-radius: 10px; background: var(--hz-color-surface-raised); }
.hzl-facts { display: grid; gap: 6px; margin: 0; }
.hzl-facts > div { display: flex; justify-content: space-between; gap: 12px; }
.hzl-facts dd { margin: 0; text-align: end; }
.hzl-why ol { display: grid; gap: 14px; margin: 0; padding: 0; list-style: none; }
.hzl-why li { display: grid; gap: 2px; padding-inline-start: 10px; border-inline-start: 2px solid var(--hz-color-border-strong); }
.hzl-both > :last-child { display: block; color: var(--hz-color-text-secondary); font-size: var(--hz-control-help-size); }
.hzl code { font-family: ui-monospace, monospace; font-size: 0.86em; overflow-wrap: anywhere; }
`

/** Both languages, the interface's own first. */
function Both({ text, inline = false }: { text: Bi; inline?: boolean }) {
  const lang = useLang()
  const part = (l: 'ar' | 'en') => <span lang={l} dir={l === 'ar' ? 'rtl' : 'ltr'}>{text[l]}</span>
  const [first, second] = lang === 'ar' ? (['ar', 'en'] as const) : (['en', 'ar'] as const)
  return inline ? <span>{part(first)} <span className="hzl-tag">· {part(second)}</span></span> : <span className="hzl-both">{part(first)}<span>{part(second)}</span></span>
}

const useLang = () => (useExperience().locale.startsWith('ar') ? 'ar' : 'en')
const both = (code: string): Bi => ({ ar: labelOf(code, 'ar') ?? code, en: labelOf(code, 'en') ?? code })

function nameOf(subject: Subject): Bi {
  if (subject.type === 'region') return { ar: EXPERIENCE_LABELS.ar.regions[subject.id as RegionKey], en: EXPERIENCE_LABELS.en.regions[subject.id as RegionKey] }
  const found = subject.type === 'action' ? posCheckout.actions.find((a) => a.id === subject.id) : posCheckout.information.find((i) => i.id === subject.id)
  return both(found?.label ?? subject.id)
}

interface PickProps {
  subject: Subject
  selected: Subject
  onPick: (subject: Subject) => void
  tag?: ReactNode
}
function Pick({ subject, selected, onPick, tag }: PickProps) {
  const lang = useLang()
  return (
    <button type="button" className="hzl-pick" data-kind={subject.type} aria-pressed={same(subject, selected)} onClick={() => onPick(subject)}>
      <span>{nameOf(subject)[lang]}</span>
      {tag ? <span className="hzl-tag">{tag}</span> : null}
    </button>
  )
}

type PickState = Pick<PickProps, 'selected' | 'onPick'>

function InformationView(pick: PickState) {
  const lang = useLang()
  const rows = (type: 'information' | 'action', list: readonly { id: string; importance: string }[]) => (
    <ul className="hzl-list">
      {list.map((entry) => <li key={entry.id}><Pick {...pick} subject={{ type, id: entry.id }} tag={IMPORTANCE[entry.importance]?.[lang]} /></li>)}
    </ul>
  )
  return (
    <div>
      <strong>{lang === 'ar' ? 'ما يحتاج البائع إلى معرفته' : 'What the cashier needs to know'}</strong>
      {rows('information', posCheckout.information)}
      <strong>{lang === 'ar' ? 'ما يستطيع فعله' : 'What the cashier can do'}</strong>
      {rows('action', posCheckout.actions)}
    </div>
  )
}

function Wire({ node, pick }: { node: StructureNode; pick: PickState }): ReactNode {
  if (node.type === 'region') return <WireRegion region={node} pick={pick} />
  if (node.type === 'stack') return <div className="hzl-stack">{node.children.map((child, i) => <Wire key={i} node={child} pick={pick} />)}</div>
  const side = (at: 'start' | 'end') => <div style={{ flex: `${node.ratio[at]} 1 0%`, minInlineSize: 0 }}><Wire node={node[at]} pick={pick} /></div>
  return <div className="hzl-split">{side('start')}{side('end')}</div>
}
function WireRegion({ region, pick }: { region: StructureRegion; pick: PickState }) {
  return (
    <div className="hzl-box">
      <Pick {...pick} subject={{ type: 'region', id: region.id }} />
      <div className="hzl-slots" data-axis={region.axis}>
        {region.slots.map((slot, i) => (slot.type === 'separator' ? <span key={i} aria-hidden="true">|</span> : <Pick key={slot.id} {...pick} subject={{ type: slot.type, id: slot.id }} />))}
      </div>
    </div>
  )
}

function Why({ explanation, subject }: { explanation: Explanation | undefined; subject: Subject }) {
  const lang = useLang()
  const t = (ar: string, en: string) => (lang === 'ar' ? ar : en)
  const fact = (name: Bi, value: ReactNode) => <div><dt><Both inline text={name} /></dt><dd>{value}</dd></div>
  return (
    <section className="hzl-why" tabIndex={0} aria-label={t('لماذا هنا؟', 'Why is it here?')} aria-live="polite">
      <h4><Both text={{ ar: 'لماذا هنا؟', en: 'Why is it here?' }} /></h4>
      <strong data-why={subject.id}><Both text={nameOf(subject)} /></strong>
      {explanation ? (
        <>
          <dl className="hzl-facts">
            {explanation.region && subject.type !== 'region' ? fact(ASPECT.region, <Both text={nameOf({ type: 'region', id: explanation.region.id })} />) : null}
            {explanation.emphasis === null ? null : fact(ASPECT.emphasis, <bdi>{explanation.emphasis} / 4</bdi>)}
            {explanation.reach === null ? null : fact(ASPECT.reach, <Both text={REACH[explanation.reach]!} />)}
          </dl>
          <ol>
            {explanation.steps.map((step, i) => (
              <li key={i} data-rule={step.rule}>
                <span><strong><Both inline text={ASPECT[step.aspect]} /></strong></span>
                <span><code dir="ltr">{step.rule}</code> <span aria-hidden="true">{t('←', '→')}</span> <code dir="ltr">{step.value}</code></span>
                <Both text={step.statement} />
              </li>
            ))}
          </ol>
        </>
      ) : (
        <p className="hzl-muted"><Both text={{ ar: 'هذه المنطقة غير مستعملة في هذا النمط.', en: 'This grammar does not use this region.' }} /></p>
      )}
    </section>
  )
}

interface Line { id: string; quantity: number }
const START: readonly Line[] = [{ id: 'p1', quantity: 2 }, { id: 'p4', quantity: 1 }, { id: 'p7', quantity: 3 }]
const egp = (minor: number) => ({ minor, currency: 'EGP' })

/** The order behind the sample till. Integer minor units throughout. */
function useOrder() {
  const samples = useSamples()['pos.checkout']
  const [lines, setLines] = useState(START)
  const [discount, setDiscount] = useState(2500)
  const rows = lines.map(({ id, quantity }) => ({ id, quantity, product: PRODUCTS.find((p) => p.id === id)! }))
  const subtotal = rows.reduce((sum, r) => sum + r.product.price.minor * r.quantity, 0)
  const tax = rows.reduce((sum, r) => sum + r.product.tax * r.quantity, 0)
  const off = Math.min(discount, subtotal)
  return {
    empty: lines.length === 0,
    values: {
      ...samples,
      'order-lines': rows.map(({ id, quantity, product }) => ({ id, product: product.name, quantity, 'unit-price': product.price, 'line-total': egp(product.price.minor * quantity) })),
      subtotal: egp(subtotal),
      discount: egp(off),
      tax: egp(tax),
      total: egp(subtotal - off + tax),
    },
    add: (entry: ExperienceEntry) => setLines((held) => (held.some((l) => l.id === entry['id']) ? held.map((l) => (l.id === entry['id'] ? { ...l, quantity: l.quantity + 1 } : l)) : [...held, { id: String(entry['id']), quantity: 1 }])),
    count: (id: unknown, quantity: number | null) => setLines((held) => held.flatMap((l) => (l.id !== id ? [l] : quantity === 0 ? [] : [{ ...l, quantity: quantity ?? l.quantity }]))),
    clear: () => setLines([]),
    reset: () => (setLines(START), setDiscount(2500)),
    reduce: () => setDiscount((held) => held + 500),
  }
}

function LayersStudio() {
  const lang = useLang()
  const t = (ar: string, en: string) => (lang === 'ar' ? ar : en)
  const [grammar, setGrammar] = useState<GrammarId>('operator-dense')
  const [viewport, setViewport] = useState<Viewport>('wide')
  const [subject, setSubject] = useState<Subject>({ type: 'information', id: 'total' })
  const [done, setDone] = useState<string | null>(null)
  const order = useOrder()
  const { inputModality, expertise } = GRAMMARS[grammar].defaults
  const situation = { viewport, inputModality, expertise }
  const { tree, layers } = useExperienceTree({ task: posCheckout, grammar, situation })
  const reasons = useMemo(() => explain(tree), [tree])
  const pick: PickState = { selected: subject, onPick: setSubject }

  const choose = (event: MouseEvent) => {
    const hit = (event.target as Element).closest<HTMLElement>('[data-item], [data-action], [data-opens], [data-region]')
    const { item, action, opens, region = opens } = hit?.dataset ?? {}
    if (item) setSubject({ type: 'information', id: item })
    else if (action) setSubject({ type: 'action', id: action })
    else if (region) setSubject({ type: 'region', id: region })
  }
  const mark = `[data-studio] [data-${subject.type === 'information' ? 'item' : subject.type}='${subject.id}'] { outline: 2px dashed var(--hz-color-action-primary); outline-offset: 3px; border-radius: 6px; }`
  const step = (n: number, title: string, hint: string, body: ReactNode, wide = false) => (
    <section className={wide ? 'hzl-step hzl-wide' : 'hzl-step'} aria-label={title}>
      <h4>{new Intl.NumberFormat(lang === 'ar' ? 'ar-EG' : 'en').format(n)}. {title}{n < 3 ? <span aria-hidden="true"> {t('←', '→')}</span> : null}</h4>
      <p>{hint}</p>
      {body}
    </section>
  )
  return (
    <div className="hzl">
      <style>{CSS}{mark}</style>
      <div className="hzl-bar">
        <RadioGroup orientation="horizontal" label={t('نمط التركيب', 'Composition grammar')} value={grammar} onValueChange={(next) => next && (setGrammar(next), setViewport(GRAMMARS[next].defaults.viewport))} options={GRAMMAR_IDS.map((id) => ({ value: id, label: GRAMMARS[id].name[lang] }))} description={GRAMMARS[grammar].summary[lang]} />
        <RadioGroup orientation="horizontal" label={t('الشاشة', 'Screen')} value={viewport} onValueChange={(next) => next && setViewport(next)} options={(Object.keys(VIEWPORT) as Viewport[]).reverse().map((v) => ({ value: v, label: VIEWPORT[v][lang] }))} />
      </div>
      <div className="hzl-body">
        <div className="hzl-steps">
          {step(1, t('المعلومات', 'Information'), t('المهمة وحدها: لا مواضع ولا أشكال.', 'The task alone: no places, no looks.'), <InformationView {...pick} />)}
          {step(2, t('الهيكل', 'Structure'), t('أين يقع كل شيء في هذا النمط.', 'Where everything goes in this grammar.'), (
            <div className="hzl-stack">
              <Wire node={layers.structure.root} pick={pick} />
              {layers.structure.onDemand.length > 0 ? <span className="hzl-muted">{t('تُفتح عند الطلب', 'Opened on demand')}</span> : null}
              {layers.structure.onDemand.map((region) => <WireRegion key={region.id} region={region} pick={pick} />)}
            </div>
          ))}
          {step(3, t('التجسيد البصري', 'Embodied'), t('شاشة تعمل: اختر صنفًا، أو غيّر كمية، أو اضغط أي عنصر لتعرف لماذا وُضع هنا.', 'A working screen: pick a product, change a quantity, or press anything to see why it is there.'), (
            <div data-studio="" onClickCapture={choose} style={{ maxInlineSize: VIEWPORT[viewport].width, inlineSize: '100%' } as CSSProperties}>
              <Experience
                task={posCheckout}
                grammar={grammar}
                situation={situation}
                values={order.values}
                state={order.empty ? 'empty' : 'building'}
                onEntrySelect={(_, entry) => order.add(entry)}
                onItemValueChange={(item, value, { entry }) => item === 'order-lines' && order.count(entry?.['id'], value as number | null)}
                onAction={(action) => {
                  setSubject({ type: 'action', id: action })
                  setDone(action)
                  if (action === 'pay' || action === 'void-order' || action === 'hold') order.clear()
                  if (action === 'apply-discount') order.reduce()
                }}
              />
            </div>
          ), true)}
          <div className="hzl-wide hzl-bar" style={{ alignItems: 'center' }}>
            <Button size="sm" variant="outline" tone="neutral" onPress={() => (order.reset(), setDone(null))}>{t('إعادة الطلب التجريبي', 'Restore the sample order')}</Button>
            <output>{done === null ? null : <>{t('نُفِّذ: ', 'Done: ')}{nameOf({ type: 'action', id: done })[lang]}</>}</output>
          </div>
        </div>
        <Why subject={subject} explanation={reasons.find((r) => r.subject.type === subject.type && r.subject.id === subject.id)} />
      </div>
    </div>
  )
}

export const lab = { id: 'layers-studio', title: { ar: 'استوديو الطبقات', en: 'Layers Studio' }, component: LayersStudio }
