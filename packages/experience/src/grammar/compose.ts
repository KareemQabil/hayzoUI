/**
 * The composer: interprets a grammar profile for one task in one situation and returns a layout tree.
 *
 * It is one pipeline for every grammar. What differs between grammars is the profile (data); what is the
 * same is the order of decisions and the generic rules, which always win over a grammar's own rules.
 * Every decision appends a trace step naming the rule behind it.
 */
import { ExperienceError, deepFreeze, show, type Issue } from '../errors'
import { grammarRuleId, type GrammarRuleKey, type RuleId } from '../rules'
import {
  ACTION_IMPORTANCE_RANK,
  DATA_TYPE_TRAITS,
  FREQUENCY_RANK,
  IMPORTANCE_RANK,
  analyseTask,
  defineTask,
  type ActionSpec,
  type DataType,
  type Emphasis,
  type Importance,
  type InformationItem,
  type TaskInput,
  type TaskSpec,
} from '../task'
import { GRAMMARS, GRAMMAR_IDS, type GrammarId } from './profiles'
import {
  DENSITIES,
  DIRECTIONS,
  EXPERTISES,
  INPUT_MODALITIES,
  REACHES,
  REACH_RANK,
  REGION_ROLE_OF,
  TREE_SCHEMA,
  VIEWPORTS,
  type Accelerator,
  type ActionSlot,
  type CollectionArrangement,
  type ContentTreatment,
  type ExperienceTree,
  type FieldPlacement,
  type GrammarProfile,
  type InformationSlot,
  type LayoutNode,
  type LayoutTemplate,
  type Presence,
  type Reach,
  type RegionKey,
  type RegionNode,
  type Situation,
  type Slot,
  type SlotRef,
  type StatePlacement,
  type TraceAspect,
  type TraceStep,
} from './types'

const step = (aspect: TraceAspect, rule: RuleId, value: string | number): TraceStep => ({ aspect, rule, value: String(value) })

/** The base emphasis tables (rules E-BASE and E-ACTION-BASE). */
export const INFORMATION_EMPHASIS: Readonly<Record<Importance, Emphasis>> = { critical: 4, primary: 3, secondary: 2, tertiary: 1 }
export const ACTION_EMPHASIS: Readonly<Record<ActionSpec['importance'], Emphasis>> = { primary: 4, secondary: 2, tertiary: 1 }

const SITUATION_VALUES = {
  density: DENSITIES,
  inputModality: INPUT_MODALITIES,
  viewport: VIEWPORTS,
  direction: DIRECTIONS,
  expertise: EXPERTISES,
} as const satisfies Record<keyof Situation, readonly string[]>

/**
 * A grammar's default situation with the given fields replaced.
 *
 * @throws ExperienceError `invalid-situation` for a value outside the vocabulary or an unknown field.
 */
export function resolveSituation(profile: GrammarProfile, input?: Partial<Situation> | null): Situation {
  const issues: Issue[] = []
  const resolved: Record<string, string> = { ...profile.defaults }
  // Nothing given (undefined or null) is the grammar's default situation; anything but an object is a mistake.
  if (input !== undefined && input !== null && (typeof input !== 'object' || Array.isArray(input))) {
    issues.push({
      code: 'situation.shape',
      path: 'situation',
      message: `situation is ${show(input)}.`,
      fix: `Pass an object with any of ${Object.keys(SITUATION_VALUES).join(', ')}, or leave it out for the grammar's defaults.`,
      ar: { message: `القيمة \u2068${show(input)}\u2069 ليست ظرفًا.`, fix: `يُمرَّر كائن فيه ما يلزم من الحقول \u2068${Object.keys(SITUATION_VALUES).join(', ')}\u2069، أو يُترك فتُستعمل القيم الافتراضية للنمط.` },
    })
  }
  for (const [key, value] of issues.length > 0 ? [] : Object.entries(input ?? {})) {
    if (value === undefined) continue
    const allowed: readonly string[] | undefined = Object.hasOwn(SITUATION_VALUES, key) ? SITUATION_VALUES[key as keyof Situation] : undefined
    if (allowed === undefined) {
      issues.push({
        code: 'situation.field',
        path: `situation.${key}`,
        message: `situation.${key} is not a field of a situation.`,
        fix: `Use only ${Object.keys(SITUATION_VALUES).join(', ')}.`,
        ar: { message: `الحقل \u2068situation.${key}\u2069 ليس من حقول الظرف.`, fix: `الحقول المقبولة: \u2068${Object.keys(SITUATION_VALUES).join(', ')}\u2069.` },
      })
    } else if (typeof value !== 'string' || !allowed.includes(value)) {
      issues.push({
        code: 'situation.value',
        path: `situation.${key}`,
        message: `situation.${key} is ${show(value)}.`,
        fix: `Use one of: ${allowed.join(', ')}.`,
        ar: { message: `القيمة \u2068${show(value)}\u2069 في \u2068situation.${key}\u2069 غير مقبولة.`, fix: `القيم المقبولة: \u2068${allowed.join(', ')}\u2069.` },
      })
    } else resolved[key] = value
  }
  const first = issues[0]
  if (first !== undefined) throw new ExperienceError('invalid-situation', issues, { message: first.message, fix: first.fix }, first.ar)
  return resolved as unknown as Situation
}

interface InfoWork {
  readonly item: InformationItem
  key: RegionKey
  reach: Reach
  emphasis: Emphasis
  arrangement: CollectionArrangement | null
  fields: FieldPlacement[]
  readonly trace: TraceStep[]
}

interface ActionWork {
  readonly action: ActionSpec
  readonly order: number
  reach: Reach
  emphasis: Emphasis
  accelerator: Accelerator | null
  readonly trace: TraceStep[]
}

const contentOf = (dataType: DataType, inTable: boolean): ContentTreatment => {
  const traits = DATA_TYPE_TRAITS[dataType]
  return { direction: traits.direction, align: inTable && traits.numeric ? 'end' : 'start' }
}

const stricter = (a: Importance | undefined, b: Importance | undefined): Importance => {
  const floor = [a, b].filter((v): v is Importance => v !== undefined)
  return floor.reduce<Importance>((best, v) => (IMPORTANCE_RANK[v] > IMPORTANCE_RANK[best] ? v : best), 'tertiary')
}

/**
 * Composes `task` with a grammar profile. Prefer `compose` or the three named grammar functions; use this
 * with a profile from `defineGrammar` to run your own grammar through the same pipeline.
 */
export function composeWith(profile: GrammarProfile, taskInput: TaskSpec | TaskInput, situationInput?: Partial<Situation> | null): ExperienceTree {
  const task = defineTask(taskInput)
  const situation = resolveSituation(profile, situationInput)
  const { viewport } = situation
  const rule = (key: GrammarRuleKey): RuleId => grammarRuleId(profile.prefix, key)
  const analysis = analyseTask(task)

  // 1 ── facet, then region ──────────────────────────────────────────────────────────────────────────────────
  const info: InfoWork[] = task.information.map((item, i) => {
    const a = analysis.items[i]
    const facet = a?.facet ?? 'detail'
    const trace: TraceStep[] = [step('facet', a?.reason === 'follows-group-lead' ? 'C-GROUP-FOLLOWS-LEAD' : 'C-FACET', a?.via ? `${facet} (${a.reason}: ${a.via})` : `${facet} (${a?.reason ?? 'plain-value'})`)]
    const target = profile.regions[facet]
    // `with-target` is resolved below, once the collections have their regions.
    let key: RegionKey = target === 'with-target' ? 'workspace' : target
    if (target !== 'with-target') trace.push(step('region', rule('REGIONS'), key))
    if (key === 'navigator.lookup' && item.importance === 'critical') {
      key = 'workspace'
      trace.push(step('region', 'G-CRITICAL-VISIBLE', key))
    }
    return { item, key, reach: 'always', emphasis: 0, arrangement: null, fields: [], trace }
  })
  const infoById = new Map(info.map((w) => [w.item.id, w]))
  const filterTarget = new Map<string, string>()
  info.forEach((w, i) => {
    const a = analysis.items[i]
    if (a?.facet !== 'filter' || profile.regions.filter !== 'with-target') return
    const target = a.via === null ? undefined : infoById.get(a.via)
    if (target) {
      w.key = target.key
      filterTarget.set(w.item.id, target.item.id)
      w.trace.push(step('region', rule('REGIONS'), `${w.key} (with ${target.item.id})`))
    } else w.trace.push(step('region', rule('REGIONS'), w.key))
  })

  // 2 ── which regions stay ──────────────────────────────────────────────────────────────────────────────────
  const presence = new Map<RegionKey, Presence>([
    ['status', 'persistent'],
    ['command-bar', 'persistent'],
    ['workspace', 'persistent'],
    ['summary.pinned', 'persistent'],
    ['navigator.lookup', 'on-demand'],
  ])
  const regionTrace = new Map<RegionKey, TraceStep[]>()
  for (const key of ['status', 'command-bar', 'workspace', 'summary.pinned'] as const) regionTrace.set(key, [step('presence', 'C-WORKSPACE-STAYS', 'persistent')])
  regionTrace.set('navigator.lookup', [step('presence', rule('REGIONS'), 'on-demand')])
  const weight = (key: RegionKey): number => Math.max(-1, ...info.filter((w) => w.key === key).map((w) => IMPORTANCE_RANK[w.item.importance]))
  const collapsible = profile.presence.keepOrder.filter((key) => info.some((w) => w.key === key))
  const candidates = collapsible.filter((key) => !profile.presence.alwaysOnDemand.includes(key))
  // Stable sort: more important regions first, the profile's keepOrder breaks ties.
  const kept = [...candidates].sort((a, b) => weight(b) - weight(a)).slice(0, profile.presence.budget[viewport])
  for (const key of collapsible) {
    const value: Presence = kept.includes(key) ? 'persistent' : 'on-demand'
    presence.set(key, value)
    regionTrace.set(key, [step('presence', rule('PRESENCE'), value)])
  }
  // Regions the profile never fills still need an answer if a custom keepOrder left one out.
  for (const key of ['navigator', 'summary', 'inspector'] as const) {
    if (!presence.has(key)) {
      presence.set(key, 'persistent')
      regionTrace.set(key, [step('presence', rule('PRESENCE'), 'persistent')])
    }
  }

  // 3 ── reach of information ────────────────────────────────────────────────────────────────────────────────
  const floor = stricter(profile.disclosure.byViewport?.[viewport], profile.disclosure.byExpertise?.[situation.expertise])
  for (const w of info) {
    const distance = IMPORTANCE_RANK[floor] - IMPORTANCE_RANK[w.item.importance]
    if (distance <= 0) w.trace.push(step('reach', rule('DISCLOSURE'), 'always'))
    else {
      w.reach = distance === 1 ? 'one-step' : 'overflow'
      w.trace.push(step('reach', rule('DISCLOSURE'), `below the floor (${floor})`), step('reach', 'C-DISCLOSURE-DISTANCE', w.reach))
    }
    if (presence.get(w.key) === 'on-demand') {
      if (w.item.importance === 'critical') {
        w.key = 'summary.pinned'
        w.reach = 'always'
        w.trace.push(step('region', 'G-CRITICAL-VISIBLE', w.key), step('reach', 'G-CRITICAL-VISIBLE', 'always'))
      } else if (w.reach === 'always') {
        w.reach = 'one-step'
        w.trace.push(step('reach', 'C-ON-DEMAND-REACH', w.reach))
      }
    }
  }

  // 4 ── emphasis of information ─────────────────────────────────────────────────────────────────────────────
  for (const w of info) {
    w.emphasis = INFORMATION_EMPHASIS[w.item.importance]
    w.trace.push(step('emphasis', 'E-BASE', w.emphasis))
    if (w.item.importance === 'tertiary' && w.item.volatility === 'static') {
      w.emphasis = 0
      w.trace.push(step('emphasis', 'E-STATIC-TERTIARY', 0))
    }
    // The primary action lives in the command bar and must be alone at the top of it.
    if (w.key === 'command-bar' && w.emphasis > 3) {
      w.emphasis = 3
      w.trace.push(step('emphasis', 'G-PRIMARY-HIGHEST', 3))
    }
    if (w.item.importance === 'critical' && w.emphasis < 3) {
      w.emphasis = 3
      w.trace.push(step('emphasis', 'G-CRITICAL-EMPHASIS', 3))
    }
  }

  // 5 ── collections ─────────────────────────────────────────────────────────────────────────────────────────
  for (const w of info) {
    if (w.item.kind !== 'collection') continue
    const c = profile.collections
    const typical = w.item.cardinality?.typical ?? null
    const large = (typical !== null && typical > c.threshold) || (c.fieldsForLarge !== null && w.item.fields.length >= c.fieldsForLarge)
    const arrangement = large ? c.large[viewport] : c.small
    w.arrangement = arrangement
    w.trace.push(step('arrangement', rule('COLLECTIONS'), `${arrangement} (${typical === null ? 'unknown size' : `${typical} expected`}, ${w.item.fields.length} fields)`))
    const fieldFloor = IMPORTANCE_RANK[c.fieldFloor[arrangement]]
    w.fields = w.item.fields.map((field) => ({
      field: field.id,
      visibility: field.importance === 'critical' || IMPORTANCE_RANK[field.importance] >= fieldFloor ? 'shown' : 'detail',
      content: contentOf(field.dataType, arrangement === 'table'),
    }))
    if (w.fields.length > 0) w.trace.push(step('fields', rule('COLLECTIONS'), `${w.fields.filter((f) => f.visibility === 'shown').length} of ${w.fields.length} shown`))
  }

  // 6 ── actions: reach, accelerator, emphasis ───────────────────────────────────────────────────────────────
  const byPriority = task.actions
    .map((action, order) => ({ action, order }))
    .sort((a, b) => ACTION_IMPORTANCE_RANK[b.action.importance] - ACTION_IMPORTANCE_RANK[a.action.importance] || FREQUENCY_RANK[b.action.frequency] - FREQUENCY_RANK[a.action.frequency] || a.order - b.order)
  const budget = profile.actions.budget[viewport]
  let position = 0
  const showAccelerators = profile.accelerators.showWhen.some(
    (clause) => (clause.modality === undefined || clause.modality.includes(situation.inputModality)) && (clause.expertise === undefined || clause.expertise.includes(situation.expertise)),
  )
  const actions: ActionWork[] = byPriority.map(({ action, order }, rank) => {
    const trace: TraceStep[] = [step('region', 'C-ACTION-ORDER', 'command-bar')]
    const isPrimary = action.importance === 'primary'
    let reach: Reach = 'always'
    if (isPrimary) trace.push(step('reach', 'G-PRIMARY-UNIQUE', reach))
    else {
      if (profile.actions.tertiary === 'overflow' && action.importance === 'tertiary') reach = 'overflow'
      else if (rank >= budget) reach = action.importance === 'secondary' ? 'one-step' : 'overflow'
      else if (profile.actions.rareSecondary === 'one-step' && action.importance === 'secondary' && action.frequency === 'rare') reach = 'one-step'
      if (profile.actions.guardDestructive && action.risk === 'destructive' && reach === 'always') reach = 'one-step'
      trace.push(step('reach', rule('ACTIONS'), reach))
    }

    let accelerator: Accelerator | null = null
    if (action.shortcut !== null) accelerator = { kind: 'intent', intent: action.shortcut, shown: showAccelerators }
    else if (profile.accelerators.assign === 'all') accelerator = { kind: 'position', index: (position += 1), shown: showAccelerators }
    trace.push(step('accelerator', rule('ACCELERATORS'), accelerator === null ? 'none' : `${accelerator.kind === 'intent' ? accelerator.intent : `position ${accelerator.index}`}, ${accelerator.shown ? 'shown' : 'not shown'}`))

    let emphasis: number = ACTION_EMPHASIS[action.importance]
    trace.push(step('emphasis', 'E-ACTION-BASE', emphasis))
    if (!isPrimary) {
      const shifted = Math.min(3, Math.max(0, emphasis + (action.frequency === 'every-time' ? 1 : action.frequency === 'rare' ? -1 : 0)))
      if (shifted !== emphasis) trace.push(step('emphasis', 'E-FREQUENCY', shifted))
      emphasis = shifted
      if (action.risk === 'destructive' && emphasis > 2) {
        emphasis = 2
        trace.push(step('emphasis', 'E-DESTRUCTIVE-CAP', 2))
      }
    }
    return { action, order, reach, emphasis: emphasis as Emphasis, accelerator, trace }
  })
  // The generic rule wins over the profile: when a profile moves a secondary action away while its tertiary
  // actions stay inside the budget, no safe tertiary action remains easier to reach than a safe secondary one.
  const safe = actions.filter((w) => w.action.risk !== 'destructive')
  const farthestSecondary = Math.min(REACH_RANK.always, ...safe.filter((w) => w.action.importance === 'secondary').map((w) => REACH_RANK[w.reach]))
  for (const w of safe) {
    if (w.action.importance !== 'tertiary' || REACH_RANK[w.reach] <= farthestSecondary) continue
    w.reach = REACHES.find((reach) => REACH_RANK[reach] === farthestSecondary) ?? 'one-step'
    w.trace.push(step('reach', 'G-REACH-MONOTONE', w.reach))
  }

  // 7 ── slots, in order ─────────────────────────────────────────────────────────────────────────────────────
  const informationSlot = (w: InfoWork): InformationSlot => ({
    type: 'information',
    item: w.item.id,
    emphasis: w.emphasis,
    reach: w.reach,
    arrangement: w.arrangement,
    fields: w.fields,
    content: contentOf(w.item.dataType, false),
    trace: [...w.trace, step('content', 'C-CONTENT-DIRECTION', DATA_TYPE_TRAITS[w.item.dataType].direction)],
  })
  const slotsByKey = new Map<RegionKey, Slot[]>()
  const push = (key: RegionKey, slot: Slot): void => void slotsByKey.set(key, [...(slotsByKey.get(key) ?? []), slot])
  const placed = new Set<string>()
  for (const w of info) {
    if (placed.has(w.item.id)) continue
    // A filter that shares a region with its collection is emitted right before it, wherever the task listed it.
    const targetId = filterTarget.get(w.item.id)
    const target = targetId === undefined ? undefined : infoById.get(targetId)
    if (target !== undefined && target.key === w.key && !placed.has(target.item.id)) continue
    for (const filter of info) {
      if (filterTarget.get(filter.item.id) === w.item.id && filter.key === w.key && !placed.has(filter.item.id)) {
        filter.trace.push(step('order', 'C-FILTER-BEFORE-TARGET', `before ${w.item.id}`))
        push(filter.key, informationSlot(filter))
        placed.add(filter.item.id)
      }
    }
    w.trace.push(step('order', 'C-ORDER-SPEC', `task position ${task.information.indexOf(w.item) + 1}`))
    push(w.key, informationSlot(w))
    placed.add(w.item.id)
  }
  // Filters whose collection came earlier in the task, or moved to another region, keep their own turn.
  for (const w of info) {
    if (placed.has(w.item.id)) continue
    w.trace.push(step('order', 'C-ORDER-SPEC', `task position ${task.information.indexOf(w.item) + 1}`))
    push(w.key, informationSlot(w))
    placed.add(w.item.id)
  }

  const actionSlot = (w: ActionWork, order: string): ActionSlot => ({
    type: 'action',
    action: w.action.id,
    emphasis: w.emphasis,
    reach: w.reach,
    accelerator: w.accelerator,
    confirmation: w.action.confirmation,
    trace: [...w.trace, step('order', 'C-ACTION-ORDER', order)],
  })
  const isPrimary = (w: ActionWork): boolean => w.action.importance === 'primary'
  const inView = actions.filter((w) => w.reach === 'always' && !isPrimary(w))
  const destructive = inView.filter((w) => w.action.risk === 'destructive')
  // `actions` is sorted most important first; the bar wants the most important nearest the primary, so reverse.
  const others = inView.filter((w) => w.action.risk !== 'destructive').reverse()
  for (const w of destructive) push('command-bar', actionSlot(w, 'logical start (destructive)'))
  for (const w of others) push('command-bar', actionSlot(w, 'between'))
  const primary = actions.find(isPrimary)
  if (primary) {
    // The slot that would sit right before the primary action. Ordering keeps destructive actions away from it
    // whenever another action is in view; when none is, a separator does.
    const neighbour = others.length > 0 ? others[others.length - 1] : destructive[destructive.length - 1]
    if (neighbour !== undefined && neighbour.action.risk === 'destructive') {
      push('command-bar', { type: 'separator', trace: [step('order', 'C-SEPARATOR', `between ${neighbour.action.id} and ${primary.action.id}`)] })
    }
    push('command-bar', actionSlot(primary, 'logical end (primary)'))
  }
  for (const w of actions.filter((a) => a.reach === 'one-step')) push('command-bar', actionSlot(w, 'one step away'))
  for (const w of actions.filter((a) => a.reach === 'overflow')) push('command-bar', actionSlot(w, 'overflow'))

  // 8 ── states ──────────────────────────────────────────────────────────────────────────────────────────────
  const states: StatePlacement[] = []
  for (const state of task.states) {
    if (state.kind === 'ready') continue
    const wanted = profile.states[state.kind]
    const trace: TraceStep[] = [step('state', rule('STATES'), `${wanted.presentation} in ${wanted.region}`)]
    let region: RegionKey = wanted.region
    if (region === 'workspace' && (slotsByKey.get('workspace') ?? []).length === 0) {
      region = 'status'
      trace.push(step('state', 'C-STATE-FALLBACK', region))
    }
    states.push({ state: state.id, kind: state.kind, presentation: wanted.presentation, region, trace })
  }
  const statusNeeded = states.some((s) => s.region === 'status')

  // 9 ── regions and layout ──────────────────────────────────────────────────────────────────────────────────
  const regionNode = (key: RegionKey): RegionNode | null => {
    const slots = slotsByKey.get(key) ?? []
    if (slots.length === 0 && !(key === 'status' && statusNeeded)) return null
    return {
      type: 'region',
      id: key,
      role: REGION_ROLE_OF[key],
      presence: presence.get(key) ?? 'persistent',
      arrangement: 'stack',
      axis: key === 'command-bar' ? profile.commandBarAxis : key === 'status' ? 'inline' : 'block',
      slots,
      trace: [...(regionTrace.get(key) ?? []), step('region', rule('LAYOUT'), viewport)],
    }
  }
  const build = (template: LayoutTemplate): LayoutNode | null => {
    if (typeof template === 'string') {
      const node = regionNode(template)
      return node !== null && node.presence === 'persistent' ? node : null
    }
    if ('stack' in template) {
      const children = template.stack.map(build).filter((child): child is LayoutNode => child !== null)
      if (children.length === 0) return null
      return children.length === 1 ? (children[0] as LayoutNode) : { type: 'stack', arrangement: 'stack', axis: 'block', children }
    }
    const start = build(template.split.start)
    const end = build(template.split.end)
    if (start === null || end === null) return start ?? end
    return { type: 'split', arrangement: 'split', axis: 'inline', start, end, ratio: { start: template.ratio[0], end: template.ratio[1] } }
  }
  // A task always has an action, so the command bar exists and the layout is never empty.
  const root = build(profile.layout[viewport]) as LayoutNode
  const onDemand = (['navigator', 'navigator.lookup', 'summary', 'inspector'] as const)
    .map(regionNode)
    .filter((node): node is RegionNode => node !== null && node.presence === 'on-demand')

  // 10 ── initial focus ──────────────────────────────────────────────────────────────────────────────────────
  let initialFocus: SlotRef | null = null
  const focusTrace: TraceStep[] = []
  const f = profile.initialFocus
  if (f.target === 'first-input' && !f.unlessModality.includes(situation.inputModality) && !f.unlessViewport.includes(viewport)) {
    const inViewInputs: InfoWork[] = []
    const visit = (node: LayoutNode): void => {
      if (node.type === 'stack') node.children.forEach(visit)
      else if (node.type === 'split') (visit(node.start), visit(node.end))
      else {
        for (const slot of node.slots) {
          const w = slot.type === 'information' ? infoById.get(slot.item) : undefined
          const editable = w !== undefined && (w.item.kind === 'input' || (w.item.kind === 'collection' && w.item.fields.some((field) => field.editable)))
          if (w !== undefined && editable && w.reach === 'always') inViewInputs.push(w)
        }
      }
    }
    visit(root)
    const facetOf = new Map(analysis.items.map((a) => [a.id, a.facet]))
    const chosen = inViewInputs.find((w) => facetOf.get(w.item.id) === 'filter') ?? inViewInputs[0]
    if (chosen) initialFocus = { type: 'information', id: chosen.item.id }
    focusTrace.push(step('focus', rule('FOCUS'), 'first editable'), step('focus', 'C-FOCUS-FIRST-INPUT', chosen ? chosen.item.id : 'none in view'))
  } else focusTrace.push(step('focus', rule('FOCUS'), 'none'))

  return deepFreeze({
    schema: TREE_SCHEMA,
    task: { id: task.id, version: task.version },
    grammar: { id: profile.id, version: profile.version },
    situation,
    root,
    onDemand,
    states,
    initialFocus,
    focusTrace,
  })
}

export interface ComposeOptions {
  /** Default `balanced-responsive`. */
  readonly grammar?: GrammarId
  /** Any part of the situation; the rest comes from the grammar's defaults. `null` means none, like leaving it out. */
  readonly situation?: Partial<Situation> | null
}

/**
 * One call: a task in, a layout tree out. With no options it uses the balanced, responsive grammar in its
 * default situation: right-to-left, wide viewport, pointer input.
 *
 * @throws ExperienceError `invalid-task`, `invalid-situation` or `unknown-grammar`.
 */
export function compose(task: TaskSpec | TaskInput, options?: ComposeOptions | null): ExperienceTree {
  const id = options?.grammar ?? 'balanced-responsive'
  if (!Object.hasOwn(GRAMMARS, id)) {
    const known = GRAMMAR_IDS.join(', ')
    const issue: Issue = {
      code: 'grammar.unknown',
      path: 'options.grammar',
      message: `There is no grammar called ${show(id)}.`,
      fix: `Use one of ${known}, or run your own profile with composeWith(defineGrammar(profile), task).`,
      ar: {
        message: `لا يوجد نمط تركيب باسم \u2068${show(id)}\u2069.`,
        fix: `الأنماط المتاحة: \u2068${known}\u2069. ولتشغيل نمط خاص تُستعمل composeWith(defineGrammar(profile), task).`,
      },
    }
    throw new ExperienceError('unknown-grammar', [issue], { message: issue.message, fix: issue.fix }, issue.ar)
  }
  return composeWith(GRAMMARS[id], task, options?.situation)
}

/** Keyboard-first, tables, everything in view, accelerators shown. */
export const operatorDense = (task: TaskSpec | TaskInput, situation?: Partial<Situation>): ExperienceTree => composeWith(GRAMMARS['operator-dense'], task, situation)
/** Large tiles, one primary action anchored at the logical end and bottom, progressive disclosure. */
export const touchGuided = (task: TaskSpec | TaskInput, situation?: Partial<Situation>): ExperienceTree => composeWith(GRAMMARS['touch-guided'], task, situation)
/** The SaaS and ERP default; regions collapse by importance as the viewport narrows. */
export const balancedResponsive = (task: TaskSpec | TaskInput, situation?: Partial<Situation>): ExperienceTree => composeWith(GRAMMARS['balanced-responsive'], task, situation)
