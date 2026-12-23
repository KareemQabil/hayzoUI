import { useMemo, useState, type ReactNode } from 'react'
import { checkEquivalence, compose, explain, GRAMMARS, labelOf, layersOf, posCheckout, primaryActionOf, type EmbodiedNode, type EmbodiedSlot, type StructureNode, type StructureSlot } from '../layers/experience'
import { useSite, type Bi } from '../prefs'
import { repoFile } from '../routes'
import { Badge, Segmented } from '../ui/kit'
import { T } from '../ui/text'

type GrammarId = keyof typeof GRAMMARS
type View = 'information' | 'structure' | 'embodied'
const GRAMMAR_IDS = Object.keys(GRAMMARS) as GrammarId[]

const VIEWS: Record<View, { name: Bi; note: Bi }> = {
  information: { name: { ar: 'المعلومات', en: 'Information' }, note: { ar: 'المهمة وحدها: ماذا يلزم معرفته وفعله، بلا أي مكان على الشاشة. لا تتغيّر بتغيّر النمط.', en: 'The task alone: what must be known and done, with no place on a screen. It does not change with the grammar.' } },
  structure: { name: { ar: 'البنية', en: 'Structure' }, note: { ar: 'المناطق وترتيبها فقط، بلا إبراز.', en: 'Regions and their order only, with no emphasis.' } },
  embodied: { name: { ar: 'المخطط الكامل', en: 'Embodied plan' }, note: { ar: 'البنية نفسها ومعها الإبراز وقرب كل عنصر من اليد. الإطار المتقطع لما يظهر عند الطلب.', en: 'The same structure with emphasis and reach. A dashed frame marks what appears on demand.' } },
}
const REGIONS: Record<string, Bi> = {
  workspace: { ar: 'مساحة العمل', en: 'Workspace' }, summary: { ar: 'الملخص', en: 'Summary' }, 'summary.pinned': { ar: 'ملخص مثبّت', en: 'Pinned summary' }, 'command-bar': { ar: 'شريط الأوامر', en: 'Command bar' },
  navigator: { ar: 'المتصفّح', en: 'Navigator' }, 'navigator.lookup': { ar: 'بحث عند الطلب', en: 'Lookup' }, inspector: { ar: 'التفاصيل', en: 'Inspector' }, status: { ar: 'الحالة', en: 'Status' },
}

/** The ladder of packages/experience/README.md, from the task up to the brand. One plate each. */
const LADDER: readonly { id: string; name: Bi; asks: Bi }[] = [
  { id: 'intent', name: { ar: 'القصد', en: 'Intent' }, asks: { ar: 'ماذا يريد الشخص أن ينجز؟', en: 'What does the person want to get done?' } },
  { id: 'information', name: { ar: 'المعلومات والإجراءات', en: 'Information and actions' }, asks: { ar: 'ماذا يلزم أن يعرف ويفعل، وما أهميته؟', en: 'What must they know and do, and how much does it matter?' } },
  { id: 'composition', name: { ar: 'التركيب', en: 'Composition' }, asks: { ar: 'أي منطقة لكل عنصر، وبأي ترتيب؟', en: 'Which region does each item go to, and in what order?' } },
  { id: 'hierarchy', name: { ar: 'الإبراز', en: 'Hierarchy' }, asks: { ar: 'كم يُبرَز كل عنصر؟', en: 'How much does each item stand out?' } },
  { id: 'brand', name: { ar: 'الشكل والعلامة', en: 'Look and brand' }, asks: { ar: 'كيف يبدو، وبأي هوية؟', en: 'What does it look like, and whose is it?' } },
]

/** A layout tree as bare blocks. `emphasis` fills a slot by its weight; `brand` gives the primary action its colour. */
function Plan({ node, primary, layer }: { node: EmbodiedNode; primary: string | null; layer: 'composition' | 'hierarchy' | 'brand' }): ReactNode {
  if (node.type === 'split') return <div data-node="split" style={{ gridTemplateColumns: `${node.ratio.start}fr ${node.ratio.end}fr` }}><Plan node={node.start} primary={primary} layer={layer} /><Plan node={node.end} primary={primary} layer={layer} /></div>
  if (node.type === 'stack') return <div data-node="stack" data-axis={node.axis}>{node.children.map((c, i) => <Plan key={i} node={c} primary={primary} layer={layer} />)}</div>
  return <div data-node="region">{layer === 'composition' ? null : node.slots.map((s, i) => (s.type === 'separator' ? null : <i key={i} data-weight={s.treatment.weightStep} data-size={s.treatment.sizeStep} data-primary={s.id === primary || undefined} />))}</div>
}

/** Five plates lying on each other. They come apart as the section scrolls in; the finished picture is the open stack. */
function Plates({ tree, items, actions, primary }: { tree: EmbodiedNode; items: number; actions: number; primary: string | null }) {
  const { t } = useSite()
  return (
    <div className="hzs-plates" data-ground="dusk">
      <div className="hzs-plates__scene" aria-hidden="true">
        {LADDER.map((l, i) => (
          <div key={l.id} className="hzs-plate" data-layer={l.id} style={{ '--i': i } as React.CSSProperties}>
            {l.id === 'intent' ? <b /> : l.id === 'information' ? <div className="hzs-plate__bits">{Array.from({ length: items + actions }, (_, k) => <i key={k} data-action={k >= items || undefined} />)}</div>
              : <Plan node={tree} primary={primary} layer={l.id as 'composition'} />}
          </div>
        ))}
      </div>
      <ol className="hzs-plates__names" reversed>
        {[...LADDER].reverse().map((l, i) => <li key={l.id} style={{ '--i': LADDER.length - 1 - i } as React.CSSProperties}><strong>{t(l.name)}</strong><span><T text={l.asks} /></span></li>)}
      </ol>
    </div>
  )
}

export default function Layers() {
  const { prefs, dir, t, n } = useSite()
  const [grammar, setGrammar] = useState<GrammarId>('touch-guided')
  const [view, setView] = useState<View>('embodied')
  const [selected, setSelected] = useState('total')

  const built = useMemo(() => GRAMMAR_IDS.map((id) => {
    const tree = compose(posCheckout, { grammar: id, situation: { direction: dir } })
    return { id, tree, layers: layersOf(posCheckout, tree), reasons: explain(tree) }
  }), [dir])
  const current = built.find((b) => b.id === grammar)!
  const same = built.every((b) => checkEquivalence(posCheckout, built[0]!.tree, b.tree).equivalent)
  const label = (code: string) => labelOf(code, prefs.language) ?? code
  const names = new Map([...current.layers.information.items, ...current.layers.information.actions].map((x) => [x.id, label(x.label)]))
  const primaryId = primaryActionOf(current.tree)
  const reasonsFor = (b: (typeof built)[number]) => b.reasons.find((r) => r.subject.id === selected && (r.subject.type === 'information' || r.subject.type === 'action'))
  const reason = reasonsFor(current)

  const slot = (s: StructureSlot | EmbodiedSlot, i: number): ReactNode => {
    if (s.type === 'separator') return null
    const full = 'treatment' in s ? s : null
    return (
      <button key={s.id + i} type="button" className="hzs-slot" aria-pressed={s.id === selected} onClick={() => setSelected(s.id)} data-size={full?.treatment.sizeStep} data-weight={full?.treatment.weightStep} data-tone={full?.treatment.tone} data-reach={full?.reach} data-primary={(full && s.id === primaryId) || undefined}>
        {names.get(s.id) ?? s.id}{full?.type === 'information' && full.arrangement ? <small> <T text={{ table: { ar: 'جدول', en: 'table' }, grid: { ar: 'بطاقات', en: 'tiles' }, list: { ar: 'قائمة', en: 'list' } }[full.arrangement]} /></small> : null}
      </button>
    )
  }
  const node = (x: StructureNode | EmbodiedNode, key: string): ReactNode => {
    if (x.type === 'region') return region(x, key)
    if (x.type === 'stack') return <div key={key} data-node="stack" data-axis={x.axis}>{x.children.map((c, i) => node(c, key + i))}</div>
    return <div key={key} data-node="split" style={{ gridTemplateColumns: `minmax(0, ${x.ratio.start}fr) minmax(0, ${x.ratio.end}fr)` }}>{node(x.start, key + 's')}{node(x.end, key + 'e')}</div>
  }
  const region = (x: Extract<StructureNode | EmbodiedNode, { type: 'region' }>, key: string) => (
    <div key={key} data-node="region" className="hzs-region" data-presence={x.presence}><p><T text={REGIONS[x.id] ?? { ar: x.id, en: x.id }} /></p><div data-axis={x.axis}>{x.slots.map(slot)}</div></div>
  )
  const plan = view === 'structure' ? current.layers.structure : current.layers.embodied

  return (
    <>
      <Plates tree={current.layers.embodied.root} items={current.layers.information.items.length} actions={current.layers.information.actions.length} primary={primaryId} />
      <p className="hzs-exp__note"><strong>{label(current.layers.information.intent.goal)}.</strong> <T text={{ ar: 'هذه مهمة واحدة موصوفة بالبيانات، تركّبها ثلاثة أنماط. الناتج أدناه محسوب الآن من الحزمة نفسها.', en: 'This is one task described as data and composed by three grammars. What follows is computed now by the package itself.' }} /></p>
      <div className="hzs-exp">
        <div>
          <div className="hzs-exp__axes">
            <Segmented showLabel label={{ ar: 'نمط التركيب', en: 'Grammar' }} value={grammar} onChange={setGrammar} options={GRAMMAR_IDS.map((id) => ({ value: id, label: t(GRAMMARS[id].name) }))} />
            <Segmented showLabel label={{ ar: 'ما يُعرض', en: 'View' }} value={view} onChange={setView} options={(Object.keys(VIEWS) as View[]).map((v) => ({ value: v, label: t(VIEWS[v].name) }))} />
          </div>
          <p className="hzs-hint"><T text={VIEWS[view].note} /></p>
          {view === 'information' ? (
            <div className="hzs-tree">
              {[{ name: { ar: 'المعلومات', en: 'Information' }, list: current.layers.information.items }, { name: { ar: 'الإجراءات', en: 'Actions' }, list: current.layers.information.actions }].map((g) => (
                <div key={g.name.en} className="hzs-region"><p><T text={g.name} /></p><div data-axis="inline">{g.list.map((x) => <button key={x.id} type="button" className="hzs-slot" aria-pressed={x.id === selected} onClick={() => setSelected(x.id)}>{label(x.label)} <small><code dir="ltr">{x.importance}</code></small></button>)}</div></div>
              ))}
            </div>
          ) : (
            <div className="hzs-tree">{node(plan.root, 'r')}{plan.onDemand.map((r) => region(r, 'd' + r.id))}</div>
          )}
        </div>
        <aside aria-live="polite">
          <h3><T text={{ ar: 'لماذا هنا؟', en: 'Why here?' }} /> <span className="hzs-hint">{names.get(selected)}</span></h3>
          <table className="hzs-table">
            <thead><tr><th scope="col"><T text={{ ar: 'النمط', en: 'Grammar' }} /></th><th scope="col"><T text={{ ar: 'المنطقة', en: 'Region' }} /></th><th scope="col" data-numeric=""><T text={{ ar: 'الإبراز', en: 'Emphasis' }} /></th></tr></thead>
            <tbody>{built.map((b) => {
              const r = reasonsFor(b)
              return <tr key={b.id} data-dim={b.id !== grammar || undefined}><td>{t(GRAMMARS[b.id].name)}</td><td>{r?.region ? <T text={REGIONS[r.region.id] ?? { ar: r.region.id, en: r.region.id }} /> : '—'}</td><td data-numeric="">{typeof r?.emphasis === 'number' ? n(r.emphasis) : '—'}</td></tr>
            })}</tbody>
          </table>
          <ol className="hzs-trace">{reason?.steps.map((s, i) => <li key={i}><T text={s.statement} /> <code dir="ltr">{s.rule}</code></li>)}</ol>
          <p><Badge tone={same ? 'good' : 'bad'}><T text={same ? { ar: 'الأنماط الثلاثة متكافئة المعنى', en: 'All three grammars mean the same' } : { ar: 'الأنماط غير متكافئة', en: 'The grammars are not equivalent' }} /></Badge> <code dir="ltr" className="hzs-hint">checkEquivalence()</code></p>
          <p className="hzs-hint"><T text={{ ar: 'اللغة البصرية والعلامة ليستا هنا: قسم المكوّنات يعرضهما. ', en: 'Visual language and brand are not decided here; the components section shows them. ' }} /><a href={repoFile('packages/experience/README.md')}><T text={{ ar: 'توثيق الحزمة', en: 'Package docs' }} /></a></p>
        </aside>
      </div>
    </>
  )
}
