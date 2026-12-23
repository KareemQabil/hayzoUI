/**
 * Experience — atomic.experience@0.1.0. Contract: ./contract.ts. Draws the layout tree a composition grammar makes of a
 * task (@hayzo/experience), out of the components of this package.
 *
 *   <Experience task={posCheckout} values={{ total: { minor: 45600, currency: 'EGP' } }} onAction={run} />
 *
 * The task never says where anything goes, and neither does this file: regions, order, emphasis, reach and accelerators
 * are read from the tree. What is decided here is only which component realises each of them.
 *
 *   region            a labelled <section>; on demand: a button in the command bar and a Drawer
 *   emphasis          data-size-step / -weight-step / -tone / -containment, which the recipe maps to tokens
 *   reach             always: in place · one-step: <details>, or a menu named after the action · overflow: «المزيد»
 *   accelerator       a real key (./shortcuts.ts), written on the button when the grammar shows accelerators
 *   confirmation      explicit: a dialog · inline: a second press on the same button
 *
 * Root passthrough: the <div> is root and primary element.
 */
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode, type Ref } from 'react'
import { LENIENT_SEARCH, matchTokens } from '@hayzo/arabic'
import { GRAMMARS, analyseTask, labelOf, type GrammarId, type GrammarProfile, type LayoutNode, type RegionKey, type RegionNode, type Situation, type TaskInput, type TaskMessage, type TaskSpec, type Viewport } from '@hayzo/experience'
import { Button } from '../components/button'
import { Dialog } from '../components/dialog'
import { Drawer } from '../components/drawer'
import { labelLanguage, listSeparator, pickLabels } from '../internal/locale'
import { useMergedRefs, type RootDomProps } from '../internal/props'
import { warnOnce } from '../internal/warn-once'
import { useExperience } from '../platform/experience'
import '@hayzo/styles/recipes/layer.css'
import '@hayzo/styles/components/experience/experience.css'
import { Actions, ConfirmAction } from './actions'
import { Information } from './information'
import { EXPERIENCE_LABELS, type ExperienceLabels } from './labels'
import { RuntimeContext, useRuntime, type ExperienceActionSource, type ExperienceEntry, type ExperienceItemChange, type ExperienceSlotRenderer, type Runtime } from './runtime'
import { shortcutOf, useExperienceShortcuts, type ExperienceShortcuts } from './shortcuts'
import { DEVELOPMENT, useExperienceTree } from './use-experience-tree'

interface ExperienceOwnProps {
  /** What the person is doing. Define it once, outside the component. */
  task: TaskSpec | TaskInput
  /** How it is composed: `operator-dense`, `touch-guided`, `balanced-responsive` (default) or your own profile. */
  grammar?: GrammarId | GrammarProfile
  /**
   * Any part of the situation. Density, input modality and direction default to the scope. `viewport` defaults to the
   * width of this element, not of the window, and follows it.
   */
  situation?: Partial<Situation>
  /**
   * The canonical value of each item by id: `{ minor, currency }` for money, a string, a number, an ISO date, and an
   * array of rows for a collection. An input whose id is absent keeps its own value, and a search field then filters
   * its collection by itself.
   */
  values?: Readonly<Record<string, unknown>>
  /** Your own drawing of any slot, by id: `total`, `pay`, or `order-lines.quantity` for one field. Called, not mounted. */
  slots?: Readonly<Record<string, ExperienceSlotRenderer>>
  /** The current state of the task. Default: its first `ready` state. */
  state?: string
  /** An action was taken, after its confirmation. A returned promise keeps the action busy until it settles. */
  onAction?: (action: string, details: { source: ExperienceActionSource }) => void | Promise<unknown>
  /** An input or an editable field changed. */
  onItemValueChange?: (item: string, value: unknown, change: ExperienceItemChange) => void
  /** An entry of a collection one picks from was chosen. Without it, entries are not buttons. */
  onEntrySelect?: (item: string, entry: ExperienceEntry, details: { index: number }) => void
  /** The person answered a state that takes over. Without it such a state is an alert in its region. */
  onStateDismiss?: (state: string) => void
  /** Texts of the message codes your task uses, over those of the shipped tasks. */
  messages?: Readonly<Record<string, TaskMessage>>
  /** Keys of the shortcut intents: `{ confirm: 'F9', print: null }`. */
  shortcuts?: ExperienceShortcuts
  /** Move focus on mount to the item the grammar starts with, if it starts anywhere. Default false. */
  autoFocus?: boolean
  /** Accessible name. Default: the goal of the task. When given, it is added to the names of the regions too. */
  label?: string
  labels?: Partial<Omit<ExperienceLabels, 'regions'>> & { regions?: Partial<ExperienceLabels['regions']> }
  ref?: Ref<HTMLDivElement>
}
export type ExperienceProps = ExperienceOwnProps & RootDomProps<'div', ExperienceOwnProps>

const NONE = {}
/** A list on screen forgives more than a record search: «جبنه» finds «جبنة», and a wrong extra row costs nothing. */
const FILTER = { ...LENIENT_SEARCH, taaMarbuta: true, alefMaqsura: true }
/** Widths of this element, in CSS pixels, below which it is narrow and medium. A design choice, not measured with users. */
const NARROW_BELOW = 640
const MEDIUM_BELOW = 1024

/** Another task is another screen: nothing typed, asked or armed for the last one carries over. */
export function Experience(props: ExperienceProps) {
  return <TaskExperience key={props.task.id} {...props} />
}

function TaskExperience({ task: input, grammar, situation, values = NONE, slots = NONE, state: stateId, onAction, onItemValueChange, onEntrySelect, onStateDismiss, messages, shortcuts, autoFocus = false, label, labels, ref, ...rest }: ExperienceProps) {
  const { locale } = useExperience()
  const root = useRef<HTMLDivElement>(null)
  const rootRef = useMergedRefs(root, ref)
  const measured = useMeasuredViewport(root, situation?.viewport === undefined)
  const { task, tree } = useExperienceTree({ task: input, grammar, situation: { ...situation, viewport: situation?.viewport ?? measured } })

  const [own, setOwn] = useState<Readonly<Record<string, unknown>>>({})
  const [openRegion, setOpenRegion] = useState<RegionKey | null>(null)
  const [asking, setAsking] = useState<string | null>(null)
  const [armed, setArmed] = useState<string | null>(null)
  const [busy, setBusy] = useState<ReadonlySet<string>>(new Set())
  const inFlight = useRef(new Set<string>())
  // A drawer of one composition means nothing in another.
  const composition = `${tree.grammar.id}/${tree.situation.viewport}`
  useEffect(() => setOpenRegion(null), [composition])

  const language = labelLanguage(locale)
  const message = (code: string): string => {
    const text = messages?.[code]?.[language] ?? labelOf(code, language)
    if (text !== null) return text
    if (DEVELOPMENT) warnOnce(`[hz] Experience has no text for the message code "${code}". Pass it: messages={{ '${code}': { ar: '…', en: '…' } }}.\nلا يوجد نص لرمز الرسالة ${code}. يُمرَّر في الخاصية messages.`)
    return code.split('.').at(-1)!.replace(/-/g, ' ')
  }
  const state = task.states.find((s) => (stateId === undefined ? s.kind === 'ready' : s.id === stateId)) ?? null
  if (DEVELOPMENT && stateId !== undefined && state === null) warnOnce(`[hz] Experience: the task ${task.id} has no state "${stateId}". Use one of ${task.states.map((s) => s.id).join(', ')}.\nلا توجد في المهمة حالة بهذا الاسم.`)

  const maps = useMemo(() => ({ items: new Map(task.information.map((i) => [i.id, i])), actions: new Map(task.actions.map((a) => [a.id, a])), facets: new Map(analyseTask(task).items.map((a) => [a.id, a])) }), [task])
  const defaults = pickLabels(locale, EXPERIENCE_LABELS)
  const text: ExperienceLabels = { ...defaults, ...labels, regions: { ...defaults.regions, ...labels?.regions } }

  const run = async (id: string, source: ExperienceActionSource) => {
    const result = onAction?.(id, { source })
    if (!result || typeof result.then !== 'function') return
    inFlight.current.add(id)
    setBusy(new Set(inFlight.current))
    try {
      await result
    } finally {
      inFlight.current.delete(id)
      setBusy(new Set(inFlight.current))
    }
  }
  const [source, setSource] = useState<ExperienceActionSource>('button')
  // A question about an action that has since become unavailable is withdrawn, not answered.
  useEffect(() => {
    const available = (id: string | null) => (id !== null && state?.unavailableActions.includes(id) ? null : id)
    setAsking(available)
    setArmed(available)
  }, [state])
  const act = (id: string, from: ExperienceActionSource) => {
    const spec = maps.actions.get(id)
    if (!spec || inFlight.current.has(id) || state?.unavailableActions.includes(id)) return
    if (spec.confirmation === 'none' || armed === id) {
      setArmed(null)
      void run(id, from)
    } else if (spec.confirmation === 'inline' && from === 'button') setArmed(id)
    else {
      setSource(from)
      setAsking(id)
    }
  }

  const valueOf = (id: string) => (values[id] !== undefined ? values[id] : own[id])
  const entriesOf: Runtime['entriesOf'] = (id) => {
    const rows = valueOf(id)
    const all = (Array.isArray(rows) ? (rows as ExperienceEntry[]) : []).map((entry, index) => ({ entry, index }))
    const fields = (maps.items.get(id)?.fields ?? []).filter((f) => f.dataType === 'text' || f.dataType === 'identifier' || f.dataType === 'phone')
    // Only a field nobody else controls filters here: a controlled query is filtered by whoever holds it.
    const queries = [...maps.facets.values()].filter((f) => f.facet === 'filter' && f.via === id && values[f.id] === undefined).map((f) => own[f.id]).filter((q): q is string => typeof q === 'string' && q.trim() !== '')
    if (queries.length === 0) return { entries: all, filtered: false }
    const entries = all.filter(({ entry }) => queries.every((q) => matchTokens(q, fields.map((f) => entry[f.id]).filter((v) => typeof v === 'string').join(' '), FILTER).match))
    return { entries, filtered: entries.length < all.length }
  }

  const profile: GrammarProfile = typeof grammar === 'object' ? grammar : GRAMMARS[grammar ?? 'balanced-responsive']
  const runtime: Runtime = {
    task,
    tree,
    state,
    text,
    message,
    ...maps,
    slots,
    regionName: (region) => text.regions[region],
    maxSizeStep: profile.hierarchy.maxSizeStep,
    valueOf,
    entriesOf,
    setValue: (id, value, change = { field: null, entry: null, index: null }) => {
      if (change.field === null) setOwn((held) => ({ ...held, [id]: value }))
      onItemValueChange?.(id, value, change)
    },
    selectEntry: onEntrySelect
      ? (id, entry, index) => {
          // One pick answers a lookup; the drawer returns focus to where the search started.
          if (openRegion === 'navigator.lookup') setOpenRegion(null)
          onEntrySelect(id, entry, { index })
        }
      : null,
    act,
    busy,
    armed,
    disarm: useCallback(() => setArmed(null), []),
    shortcut: (slot) => shortcutOf(slot.accelerator, shortcuts),
    openRegion,
    setOpenRegion,
  }

  const bindings = new Map<string, string>()
  for (const region of [...regionsIn(tree.root), ...tree.onDemand]) {
    for (const slot of region.slots) {
      const keys = slot.type === 'action' ? runtime.shortcut(slot) : null
      if (keys === null || slot.type !== 'action') continue
      if (DEVELOPMENT && bindings.has(keys)) warnOnce(`[hz] Experience: ${keys} is the shortcut of both "${bindings.get(keys)}" and "${slot.action}"; only the first works. Give one of them another key in \`shortcuts\`.\nالاختصار ${keys} مكرَّر بين إجراءين.`)
      else bindings.set(keys, slot.action)
    }
  }
  useExperienceShortcuts(root, bindings, (id) => act(id, 'shortcut'))

  const focusId = tree.initialFocus?.id
  useEffect(() => {
    if (autoFocus && focusId !== undefined) root.current?.querySelector<HTMLElement>(`[data-item='${focusId}'] input, [data-action='${focusId}'] button`)?.focus()
    // On mount only: re-composing must not take focus from the person.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const regionLabel = (region: RegionKey) => (label === undefined ? text.regions[region] : `${text.regions[region]}${listSeparator(locale)}${label}`)
  return (
    <RuntimeContext.Provider value={runtime}>
      <div
        {...rest}
        ref={rootRef}
        role="group"
        aria-label={label ?? message(task.intent.goal)}
        aria-busy={state?.kind === 'loading' || undefined}
        data-hz="experience"
        data-task={task.id}
        data-grammar={tree.grammar.id}
        data-viewport={tree.situation.viewport}
        data-state-kind={state?.kind}
      >
        <Layout node={tree.root} regionLabel={regionLabel} onStateDismiss={onStateDismiss} />
        {tree.onDemand.map((region) => (
          <Drawer
            key={region.id}
            open={openRegion === region.id}
            onOpenChange={() => setOpenRegion(null)}
            title={onDemandName(runtime, region)}
            side={tree.situation.viewport === 'narrow' ? 'block-end' : region.role === 'navigator' ? 'inline-start' : 'inline-end'}
          >
            <div data-hz="experience" data-surface="panel" data-region={region.id}>
              <Information region={region} title={onDemandName(runtime, region)} />
            </div>
          </Drawer>
        ))}
        <ConfirmAction
          action={asking}
          onAnswer={(confirmed) => {
            setAsking(null)
            if (confirmed && asking !== null) void run(asking, source)
          }}
        />
      </div>
    </RuntimeContext.Provider>
  )
}

/** What is behind the button says more than the role of its region: «الأصناف», «العميل». */
function onDemandName({ items, message, regionName }: Runtime, region: RegionNode): string {
  const held = region.slots.flatMap((slot) => (slot.type === 'information' ? (items.get(slot.item) ?? []) : []))
  const collections = held.filter((item) => item.kind === 'collection')
  const pair = held.length === 1 || (held.length === 2 && held[0]!.group !== null && held[0]!.group === held[1]!.group)
  const named = collections.length === 1 ? collections[0] : pair ? held[0] : undefined
  return named ? message(named.label) : regionName(region.id)
}

function regionsIn(node: LayoutNode): RegionNode[] {
  if (node.type === 'region') return [node]
  return node.type === 'stack' ? node.children.flatMap(regionsIn) : [...regionsIn(node.start), ...regionsIn(node.end)]
}

interface LayoutProps {
  regionLabel: (region: RegionKey) => string
  onStateDismiss?: (state: string) => void
}

function Layout({ node, ...props }: LayoutProps & { node: LayoutNode }): ReactNode {
  if (node.type === 'region') return <Region region={node} {...props} />
  if (node.type === 'stack') {
    return (
      <div data-slot="stack" data-axis={node.axis}>
        {node.children.map((child, i) => <Layout key={child.type === 'region' ? child.id : i} node={child} {...props} />)}
      </div>
    )
  }
  const pane = (side: 'start' | 'end') => (
    <div data-slot="pane" data-side={side} style={{ '--_share': node.ratio[side] } as CSSProperties}>
      <Layout node={node[side]} {...props} />
    </div>
  )
  return (
    <div data-slot="split">
      {pane('start')}
      {pane('end')}
    </div>
  )
}

function Region({ region, regionLabel, onStateDismiss }: LayoutProps & { region: RegionNode }) {
  const runtime = useRuntime()
  const { tree, setOpenRegion, openRegion } = runtime
  return (
    <section data-slot="region" data-region={region.id} data-role={region.role} data-axis={region.axis} aria-label={regionLabel(region.id)}>
      <StateMessage region={region} onStateDismiss={onStateDismiss} />
      <Information region={region} />
      {region.id === 'command-bar' && tree.onDemand.length > 0 ? (
        <div data-slot="openers">
          {tree.onDemand.map((target) => (
            <Button key={target.id} data-opens={target.id} variant="outline" tone="neutral" aria-haspopup="dialog" aria-expanded={openRegion === target.id} onPress={() => setOpenRegion(target.id)}>
              {onDemandName(runtime, target)}
            </Button>
          ))}
        </div>
      ) : null}
      <Actions region={region} />
    </section>
  )
}

/** The current state, where the grammar puts it. The live region is there before there is anything to say. */
function StateMessage({ region, onStateDismiss }: { region: RegionNode; onStateDismiss?: (state: string) => void }) {
  const { tree, state, message, text } = useRuntime()
  if (!tree.states.some((placed) => placed.region === region.id)) return null
  const placed = tree.states.find((s) => s.region === region.id && s.state === state?.id)
  const words = placed && state ? message(state.label) : null
  if (words !== null && state && placed?.presentation === 'blocking' && onStateDismiss) {
    const dismiss = () => onStateDismiss(state.id)
    return <Dialog open size="sm" onOpenChange={dismiss} title={text.blockingTitle} description={words} footer={<Button onPress={dismiss}>{text.dismiss}</Button>} />
  }
  return (
    <div data-slot="state" role={placed?.kind === 'error' ? 'alert' : 'status'} data-presentation={placed?.presentation} data-kind={placed?.kind}>
      {words}
    </div>
  )
}

/** The viewport class of the element itself. Undefined, so the grammar's default, until it can be measured. */
function useMeasuredViewport(root: { current: HTMLElement | null }, enabled: boolean): Viewport | undefined {
  const [viewport, setViewport] = useState<Viewport>()
  useLayoutEffect(() => {
    const element = root.current
    if (!enabled || !element || typeof ResizeObserver === 'undefined') return
    const read = (width: number) => {
      if (width > 0) setViewport(width < NARROW_BELOW ? 'narrow' : width < MEDIUM_BELOW ? 'medium' : 'wide')
    }
    // The content width, as the observer reports it: a host's padding must not re-compose the first drawing.
    const { paddingInlineStart, paddingInlineEnd } = getComputedStyle(element)
    read(element.clientWidth - (parseFloat(paddingInlineStart) || 0) - (parseFloat(paddingInlineEnd) || 0))
    const observer = new ResizeObserver((entries) => read(entries.at(-1)?.contentRect.width ?? 0))
    observer.observe(element)
    return () => observer.disconnect()
  }, [enabled, root])
  return enabled ? viewport : undefined
}
