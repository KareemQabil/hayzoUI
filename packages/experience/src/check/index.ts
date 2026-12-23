/**
 * The invariant checker.
 *
 * `checkExperience(task, tree)` verifies a layout tree against the generic rules, the claims of the tree's
 * grammar and the task's own constraints. It never looks at how the tree was made: it reads the tree as data,
 * so it is an independent oracle for the composer and works on hand-written trees too.
 *
 * `checkEquivalence(task, a, b)` is the testable statement "same meaning, different experience": two trees
 * are equivalent when the same information is reachable, the same actions are available, the primary action
 * is the same and every critical item is in view in both. `diffExperience(a, b)` then lists what differs.
 */
import { isolate, type Explained } from '../errors'
import {
  GRAMMARS,
  REACHES,
  REACH_RANK,
  REGION_KEYS,
  REGION_ROLES,
  TREE_SCHEMA,
  actionSlots,
  findSlot,
  informationSlots,
  isInView,
  persistentRegions,
  regionsOf,
  ruleOf,
  slotsOf,
  type ActionSlot,
  type ExperienceTree,
  type GrammarProfile,
  type InformationSlot,
  type LayoutNode,
  type PlacedSlot,
  type Reach,
  type RegionNode,
  type Slot,
} from '../grammar'
import { grammarRuleId, type RuleId, type RuleScope } from '../rules'
import { ACTION_IMPORTANCE_RANK, defineTask, type TaskInput, type TaskSpec } from '../task'

export interface Finding {
  /** The rule that is broken. */
  readonly code: RuleId
  readonly scope: RuleScope
  /** Ids of the items, actions, regions or states involved. */
  readonly subjects: readonly string[]
  /** The task constraint behind a `task` finding; null otherwise. */
  readonly constraint: string | null
  /** What was observed, then the rule, in English. */
  readonly message: string
  /** How to fix it, in English. */
  readonly fix: string
  readonly ar: Explained
}

export type Violation = Finding

export interface CheckOptions {
  /** Profiles of custom grammars, so their claims and rule sentences can be resolved. */
  readonly grammars?: readonly GrammarProfile[]
}

interface Observed {
  readonly en: string
  readonly ar: string
}

const q = (id: string | number): string => `"${id}"`
const iq = (id: string | number): string => `«${isolate(id)}»`

function finder(grammars: readonly GrammarProfile[]) {
  return (code: RuleId, subjects: readonly string[], observed: Observed, constraint: string | null = null): Finding => {
    const rule = ruleOf(code, grammars)
    return {
      code,
      scope: rule?.scope ?? 'generic',
      subjects,
      constraint,
      message: `${observed.en} ${rule?.statement.en ?? ''}`.trim(),
      fix: rule?.fix?.en ?? '',
      ar: { message: `${observed.ar} ${rule?.statement.ar ?? ''}`.trim(), fix: rule?.fix?.ar ?? '' },
    }
  }
}

/** How easy the slot is to reach once its region is taken into account. */
function effectiveReach(placed: PlacedSlot<InformationSlot | ActionSlot>): number {
  const own = REACH_RANK[placed.slot.reach] ?? 0
  return placed.region.presence === 'persistent' ? own : Math.min(own, REACH_RANK['one-step'])
}

/** The slots of a region that take a place in its row: separators, and information and actions with reach `always`. */
function laidOut(region: RegionNode): Slot[] {
  return region.slots.filter((slot) => slot.type === 'separator' || slot.reach === 'always')
}

/** Pairs of actions that are in view and next to each other, with nothing between them. */
function adjacentActions(tree: ExperienceTree): [string, string][] {
  const pairs: [string, string][] = []
  for (const region of persistentRegions(tree)) {
    // Whatever is not in view is not laid out in the row, so it neither touches nor separates anything.
    const row = laidOut(region)
    for (let i = 1; i < row.length; i += 1) {
      const before = row[i - 1]
      const after = row[i]
      if (before?.type === 'action' && after?.type === 'action') pairs.push([before.action, after.action])
    }
  }
  return pairs
}

const AXES: readonly string[] = ['block', 'inline']
const ARRANGEMENTS: readonly string[] = ['grid', 'list', 'table']
const PRESENTATIONS: readonly string[] = ['placeholder', 'banner', 'inline', 'blocking']

const PHYSICAL = /^(left|right)$/i
/** Words of a key or a value: split at anything that is not a letter and at camel-case humps (`marginLeft`, `text-align-right`). */
const wordsOf = (text: string): string[] => text.split(/[^a-zA-Z]+|(?<=[a-z])(?=[A-Z])/)
/**
 * Keys whose values are not layout vocabulary: ids and notes chosen by a task author, and the two places where
 * a direction is legitimately named (the situation, and the direction of a piece of content such as a phone number).
 */
const OPAQUE_KEYS = new Set(['item', 'action', 'field', 'state', 'value', 'id', 'task', 'grammar', 'situation', 'direction'])

function physicalTerms(value: unknown, path: string, into: string[]): string[] {
  if (Array.isArray(value)) value.forEach((entry, i) => physicalTerms(entry, `${path}[${i}]`, into))
  else if (value !== null && typeof value === 'object') {
    for (const [key, entry] of Object.entries(value)) {
      const at = path === '' ? key : `${path}.${key}`
      if (wordsOf(key).some((word) => PHYSICAL.test(word))) into.push(at)
      if (!OPAQUE_KEYS.has(key)) physicalTerms(entry, at, into)
    }
  } else if (typeof value === 'string' && wordsOf(value).some((word) => PHYSICAL.test(word))) into.push(path)
  return into
}

/**
 * Every rule the tree breaks; an empty list means the tree is a valid experience of the task.
 *
 * @throws ExperienceError `invalid-task` when the task itself is not valid.
 */
export function checkExperience(taskInput: TaskSpec | TaskInput, tree: ExperienceTree, options: CheckOptions = {}): Violation[] {
  const task = defineTask(taskInput)
  const grammars = options.grammars ?? []
  const found = finder(grammars)
  const out: Violation[] = []

  const regions = regionsOf(tree)
  const persistent = persistentRegions(tree)
  const info = informationSlots(tree)
  const actions = actionSlots(tree)

  // ── G-WELL-FORMED ──────────────────────────────────────────────────────────────────────────────────────────
  if (tree.schema !== TREE_SCHEMA) out.push(found('G-WELL-FORMED', [], { en: `The tree's schema is ${q(String(tree.schema))}.`, ar: `مخطط الشجرة ${iq(String(tree.schema))}.` }))
  const seenRegions = new Set<string>()
  for (const region of regions) {
    if (seenRegions.has(region.id)) out.push(found('G-WELL-FORMED', [region.id], { en: `The region ${q(region.id)} appears twice.`, ar: `المنطقة ${iq(region.id)} مكرَّرة.` }))
    seenRegions.add(region.id)
    if (!REGION_KEYS.includes(region.id) || !REGION_ROLES.includes(region.role)) {
      out.push(found('G-WELL-FORMED', [region.id], { en: `The region ${q(region.id)} with role ${q(region.role)} is not a known region.`, ar: `المنطقة ${iq(region.id)} بالدور ${iq(region.role)} غير معروفة.` }))
    }
  }
  for (const region of regions) {
    if (!AXES.includes(region.axis)) out.push(found('G-WELL-FORMED', [region.id], { en: `The region ${q(region.id)} has the axis ${q(String(region.axis))}.`, ar: `محور المنطقة ${iq(region.id)} هو ${iq(String(region.axis))}.` }))
  }
  for (const region of persistent) {
    if (region.presence !== 'persistent') out.push(found('G-WELL-FORMED', [region.id], { en: `The region ${q(region.id)} is inside the layout but marked ${q(region.presence)}.`, ar: `المنطقة ${iq(region.id)} داخل التخطيط لكنها موسومة ${iq(region.presence)}.` }))
  }
  for (const region of tree.onDemand) {
    if (region.presence !== 'on-demand') out.push(found('G-WELL-FORMED', [region.id], { en: `The region ${q(region.id)} is beside the layout but marked ${q(region.presence)}.`, ar: `المنطقة ${iq(region.id)} خارج التخطيط لكنها موسومة ${iq(region.presence)}.` }))
  }
  for (const { slot, region } of [...info, ...actions]) {
    const id = slot.type === 'information' ? slot.item : slot.action
    if (!Number.isInteger(slot.emphasis) || slot.emphasis < 0 || slot.emphasis > 4) out.push(found('G-WELL-FORMED', [id], { en: `${q(id)} has emphasis ${String(slot.emphasis)}.`, ar: `درجة إبراز ${iq(id)} هي ${isolate(String(slot.emphasis))}.` }))
    if (!REACHES.includes(slot.reach)) out.push(found('G-WELL-FORMED', [id], { en: `${q(id)} has reach ${q(String(slot.reach))}.`, ar: `بُعد ${iq(id)} هو ${iq(String(slot.reach))}.` }))
    else if (slot.reach === 'always' && region.presence !== 'persistent') {
      out.push(found('G-WELL-FORMED', [id, region.id], { en: `${q(id)} claims reach always inside the on-demand region ${q(region.id)}.`, ar: `${iq(id)} موسوم بالظهور الدائم داخل المنطقة عند الطلب ${iq(region.id)}.` }))
    }
  }
  for (const { slot } of info) {
    if (slot.arrangement !== null && !ARRANGEMENTS.includes(slot.arrangement)) out.push(found('G-WELL-FORMED', [slot.item], { en: `${q(slot.item)} has the arrangement ${q(String(slot.arrangement))}.`, ar: `ترتيب ${iq(slot.item)} هو ${iq(String(slot.arrangement))}.` }))
  }
  for (const placement of tree.states) {
    if (!PRESENTATIONS.includes(placement.presentation)) out.push(found('G-WELL-FORMED', [placement.state], { en: `The state ${q(placement.state)} has the presentation ${q(String(placement.presentation))}.`, ar: `طريقة عرض الحالة ${iq(placement.state)} هي ${iq(String(placement.presentation))}.` }))
  }
  const ratios = (node: LayoutNode): void => {
    if (node.type === 'stack') node.children.forEach(ratios)
    else if (node.type === 'split') {
      for (const share of [node.ratio.start, node.ratio.end]) {
        if (!Number.isInteger(share) || share < 1) out.push(found('G-WELL-FORMED', [], { en: `A split has the ratio ${String(node.ratio.start)}:${String(node.ratio.end)}.`, ar: `في أحد التقسيمات النسبة ${isolate(`${String(node.ratio.start)}:${String(node.ratio.end)}`)}.` }))
      }
      ratios(node.start)
      ratios(node.end)
    }
  }
  ratios(tree.root)

  // ── G-LOGICAL-ONLY ─────────────────────────────────────────────────────────────────────────────────────────
  for (const path of physicalTerms(tree, '', [])) {
    out.push(found('G-LOGICAL-ONLY', [path], { en: `A physical side appears at ${path}.`, ar: `وردت جهة فعلية في ${isolate(path)}.` }))
  }

  // ── G-COMPLETE ─────────────────────────────────────────────────────────────────────────────────────────────
  if (tree.task.id !== task.id || tree.task.version !== task.version) {
    out.push(found('G-COMPLETE', [tree.task.id], { en: `The tree composes ${tree.task.id}@${tree.task.version}, not ${task.id}@${task.version}.`, ar: `الشجرة تركيب للمهمة ${isolate(`${tree.task.id}@${tree.task.version}`)} لا للمهمة ${isolate(`${task.id}@${task.version}`)}.` }))
  }
  const complete = (kind: 'information item' | 'action', kindAr: string, expected: readonly string[], placed: readonly string[]): void => {
    for (const id of expected) {
      const count = placed.filter((p) => p === id).length
      if (count === 0) out.push(found('G-COMPLETE', [id], { en: `The ${kind} ${q(id)} is not placed.`, ar: `${kindAr} ${iq(id)} غير موضوع في الشجرة.` }))
      if (count > 1) out.push(found('G-COMPLETE', [id], { en: `The ${kind} ${q(id)} is placed ${count} times.`, ar: `${kindAr} ${iq(id)} موضوع ${isolate(count)} مرات.` }))
    }
    for (const id of new Set(placed)) {
      if (!expected.includes(id)) out.push(found('G-COMPLETE', [id], { en: `A slot points at ${q(id)}, which is not an ${kind} of the task.`, ar: `خانة تشير إلى ${iq(id)}، وهو ليس من عناصر المهمة.` }))
    }
  }
  complete('information item', 'المعلومة', task.information.map((item) => item.id), info.map((p) => p.slot.item))
  complete('action', 'الإجراء', task.actions.map((action) => action.id), actions.map((p) => p.slot.action))

  // ── critical information ───────────────────────────────────────────────────────────────────────────────────
  for (const item of task.information) {
    if (item.importance !== 'critical') continue
    const placed = info.find((p) => p.slot.item === item.id)
    if (!placed) continue
    if (placed.slot.emphasis < 3) out.push(found('G-CRITICAL-EMPHASIS', [item.id], { en: `${q(item.id)} is critical and has emphasis ${placed.slot.emphasis}.`, ar: `${iq(item.id)} معلومة حرجة ودرجة إبرازها ${isolate(placed.slot.emphasis)}.` }))
    if (!isInView(placed)) {
      out.push(found('G-CRITICAL-VISIBLE', [item.id, placed.region.id], { en: `${q(item.id)} is critical and has reach ${placed.slot.reach} in the ${placed.region.presence} region ${q(placed.region.id)}.`, ar: `${iq(item.id)} معلومة حرجة وبُعدها ${iq(placed.slot.reach)} في المنطقة ${iq(placed.region.id)} وحضورها ${iq(placed.region.presence)}.` }))
    }
  }

  // ── the primary action ─────────────────────────────────────────────────────────────────────────────────────
  const primarySpec = task.actions.find((action) => action.importance === 'primary')
  const primary = primarySpec ? actions.find((p) => p.slot.action === primarySpec.id) : undefined
  if (primary) {
    if (!isInView(primary)) out.push(found('G-PRIMARY-UNIQUE', [primary.slot.action], { en: `The primary action ${q(primary.slot.action)} has reach ${primary.slot.reach} in a ${primary.region.presence} region.`, ar: `الإجراء الأساسي ${iq(primary.slot.action)} بُعده ${iq(primary.slot.reach)} في منطقة حضورها ${iq(primary.region.presence)}.` }))
    for (const other of actions) {
      if (other !== primary && other.slot.emphasis >= primary.slot.emphasis) {
        out.push(found('G-PRIMARY-UNIQUE', [primary.slot.action, other.slot.action], { en: `${q(other.slot.action)} has emphasis ${other.slot.emphasis}, as high as the primary action ${q(primary.slot.action)}.`, ar: `درجة إبراز ${iq(other.slot.action)} هي ${isolate(other.slot.emphasis)}، فلا تقل عن الإجراء الأساسي ${iq(primary.slot.action)}.` }))
      }
    }
    for (const slot of primary.region.slots) {
      if (slot === primary.slot || slot.type === 'separator') continue
      // Actions as emphatic as the primary are reported above as G-PRIMARY-UNIQUE; here, the information beside it.
      if (slot.type === 'information' && slot.emphasis >= primary.slot.emphasis) {
        out.push(found('G-PRIMARY-HIGHEST', [primary.slot.action, slot.item], { en: `${q(slot.item)} has emphasis ${slot.emphasis} in the region of the primary action ${q(primary.slot.action)}, which has ${primary.slot.emphasis}.`, ar: `درجة إبراز ${iq(slot.item)} هي ${isolate(slot.emphasis)} في منطقة الإجراء الأساسي ${iq(primary.slot.action)} ودرجته ${isolate(primary.slot.emphasis)}.` }))
      }
    }
  }

  // ── G-DESTRUCTIVE-APART ────────────────────────────────────────────────────────────────────────────────────
  const adjacent = adjacentActions(tree)
  const risk = new Map(task.actions.map((action) => [action.id, action.risk]))
  if (primarySpec) {
    for (const [a, b] of adjacent) {
      const other = a === primarySpec.id ? b : b === primarySpec.id ? a : null
      if (other !== null && risk.get(other) === 'destructive') out.push(found('G-DESTRUCTIVE-APART', [other, primarySpec.id], { en: `The destructive action ${q(other)} is next to the primary action ${q(primarySpec.id)}.`, ar: `الإجراء المُتلِف ${iq(other)} يجاور الإجراء الأساسي ${iq(primarySpec.id)}.` }))
    }
  }

  // ── G-REACH-MONOTONE ───────────────────────────────────────────────────────────────────────────────────────
  const safeActions = task.actions.filter((action) => action.risk !== 'destructive')
  // The first slot of every action, looked up once: the pairs below are quadratic already.
  const slotOfAction = new Map<string, PlacedSlot<ActionSlot>>()
  for (const placed of actions) if (!slotOfAction.has(placed.slot.action)) slotOfAction.set(placed.slot.action, placed)
  for (const more of safeActions) {
    for (const less of safeActions) {
      if (ACTION_IMPORTANCE_RANK[more.importance] <= ACTION_IMPORTANCE_RANK[less.importance]) continue
      const a = slotOfAction.get(more.id)
      const b = slotOfAction.get(less.id)
      if (a && b && effectiveReach(a) < effectiveReach(b)) {
        out.push(found('G-REACH-MONOTONE', [more.id, less.id], { en: `The ${more.importance} action ${q(more.id)} is harder to reach than the ${less.importance} action ${q(less.id)}.`, ar: `الإجراء ${iq(more.id)} أهم من ${iq(less.id)} لكنه أبعد منه منالًا.` }))
      }
    }
  }

  // ── G-STATES-PRESENTED ─────────────────────────────────────────────────────────────────────────────────────
  const persistentIds = new Set(persistent.map((region) => region.id as string))
  for (const state of task.states) {
    if (state.kind === 'ready') continue
    const placements = tree.states.filter((s) => s.state === state.id)
    if (placements.length !== 1) out.push(found('G-STATES-PRESENTED', [state.id], { en: `The state ${q(state.id)} is presented ${placements.length} times.`, ar: `الحالة ${iq(state.id)} معروضة ${isolate(placements.length)} مرات.` }))
    for (const placement of placements) {
      if (!persistentIds.has(placement.region)) out.push(found('G-STATES-PRESENTED', [state.id, placement.region], { en: `The state ${q(state.id)} is presented in ${q(placement.region)}, which is not a persistent region of the tree.`, ar: `الحالة ${iq(state.id)} معروضة في ${iq(placement.region)}، وهي ليست منطقة دائمة في الشجرة.` }))
    }
  }
  for (const placement of tree.states) {
    if (!task.states.some((state) => state.id === placement.state && state.kind !== 'ready')) out.push(found('G-STATES-PRESENTED', [placement.state], { en: `The tree presents ${q(placement.state)}, which is not a state of the task to present.`, ar: `الشجرة تعرض ${iq(placement.state)}، وهي ليست حالة تُعرض في المهمة.` }))
  }

  // ── G-ACCELERATOR-UNIQUE ───────────────────────────────────────────────────────────────────────────────────
  const accelerators = new Map<string, string>()
  for (const { slot } of actions) {
    if (slot.accelerator === null) continue
    const key = slot.accelerator.kind === 'intent' ? `intent ${slot.accelerator.intent}` : `position ${slot.accelerator.index}`
    const holder = accelerators.get(key)
    if (holder !== undefined) out.push(found('G-ACCELERATOR-UNIQUE', [holder, slot.action], { en: `${q(holder)} and ${q(slot.action)} share the accelerator ${key}.`, ar: `${iq(holder)} و${iq(slot.action)} يشتركان في الاختصار ${isolate(key)}.` }))
    else accelerators.set(key, slot.action)
  }

  // ── what the tree's grammar claims ─────────────────────────────────────────────────────────────────────────
  const profile = grammars.find((g) => g.id === tree.grammar.id) ?? (Object.hasOwn(GRAMMARS, tree.grammar.id) ? (GRAMMARS as Record<string, GrammarProfile>)[tree.grammar.id] : undefined)
  if (profile) {
    for (const claim of profile.claims) {
      if (claim === 'every-action-accelerated') {
        for (const { slot } of actions) {
          if (slot.accelerator === null) out.push(found(grammarRuleId(profile.prefix, 'ACCELERATORS'), [slot.action], { en: `${q(slot.action)} has no accelerator.`, ar: `${iq(slot.action)} بلا اختصار.` }))
        }
      } else if (claim === 'no-grid' || claim === 'no-table') {
        const banned = claim === 'no-grid' ? 'grid' : 'table'
        for (const { slot } of info) {
          if (slot.arrangement === banned) out.push(found(grammarRuleId(profile.prefix, 'COLLECTIONS'), [slot.item], { en: `${q(slot.item)} is arranged as a ${banned}.`, ar: `${iq(slot.item)} معروضة بالترتيب ${iq(banned)}.` }))
        }
      } else if (claim === 'destructive-guarded') {
        for (const placed of actions) {
          if (placed !== primary && risk.get(placed.slot.action) === 'destructive' && isInView(placed)) {
            out.push(found(grammarRuleId(profile.prefix, 'ACTIONS'), [placed.slot.action], { en: `The destructive action ${q(placed.slot.action)} is in view.`, ar: `الإجراء المُتلِف ${iq(placed.slot.action)} ظاهر.` }))
          }
        }
      } else if (claim === 'primary-anchored-end') {
        if (primary && !isAnchoredAtEnd(tree, primary)) {
          out.push(found(grammarRuleId(profile.prefix, 'LAYOUT'), [primary.slot.action, primary.region.id], { en: `The primary action ${q(primary.slot.action)} is not the last thing at the logical end and bottom of the layout.`, ar: `الإجراء الأساسي ${iq(primary.slot.action)} ليس آخر ما في النهاية المنطقية وأسفل التخطيط.` }))
        }
      } else if (claim === 'workspace-persistent') {
        const workspace = regions.find((region) => region.id === 'workspace')
        if (workspace && !persistent.includes(workspace)) out.push(found('C-WORKSPACE-STAYS', ['workspace'], { en: 'The workspace is on demand.', ar: 'مساحة العمل عند الطلب.' }))
      }
    }
  }

  // ── the task's own constraints ─────────────────────────────────────────────────────────────────────────────
  const order = slotsOf(tree)
  for (const constraint of task.constraints) {
    const where = { en: `(constraint ${q(constraint.id)})`, ar: `(القيد ${iq(constraint.id)})` }
    const report = (code: RuleId, subjects: string[], observed: Observed): void =>
      void out.push(found(code, subjects, { en: `${observed.en} ${where.en}`, ar: `${observed.ar} ${where.ar}` }, constraint.id))
    switch (constraint.kind) {
      case 'always-visible': {
        const placed = findSlot(tree, { type: 'information', id: constraint.item })
        if (!placed || !isInView(placed)) report('K-ALWAYS-VISIBLE', [constraint.item], { en: `${q(constraint.item)} is not in view.`, ar: `${iq(constraint.item)} غير ظاهرة.` })
        const during = constraint.while ?? task.states.map((state) => state.id)
        for (const state of task.states) {
          if (during.includes(state.id) && state.hiddenInformation.includes(constraint.item)) {
            report('K-ALWAYS-VISIBLE', [constraint.item, state.id], { en: `The state ${q(state.id)} hides ${q(constraint.item)}.`, ar: `الحالة ${iq(state.id)} تُخفي ${iq(constraint.item)}.` })
          }
        }
        break
      }
      case 'action-reach': {
        const placed = findSlot(tree, { type: 'action', id: constraint.action })
        if (!placed || effectiveReach(placed) < REACH_RANK[constraint.atMost]) {
          report('K-ACTION-REACH', [constraint.action], { en: `${q(constraint.action)} is ${placed ? reachName(effectiveReach(placed)) : 'not placed'}; the task allows at most ${constraint.atMost}.`, ar: `بُعد ${iq(constraint.action)} هو ${iq(placed ? reachName(effectiveReach(placed)) : 'not placed')}، والمهمة تسمح بـ${iq(constraint.atMost)} على الأكثر.` })
        }
        break
      }
      case 'together': {
        const homes = constraint.items.map((id) => findSlot(tree, { type: 'information', id })?.region.id ?? 'not placed')
        if (new Set(homes).size > 1) report('K-TOGETHER', [...constraint.items], { en: `${constraint.items.map(q).join(', ')} are in ${homes.map(q).join(', ')}.`, ar: `${constraint.items.map(iq).join('، ')} موزَّعة على ${homes.map(iq).join('، ')}.` })
        break
      }
      case 'before': {
        const first = order.findIndex((p) => p.slot.type === 'information' && p.slot.item === constraint.first)
        const then = order.findIndex((p) => p.slot.type === 'information' && p.slot.item === constraint.then)
        const a = order[first]
        const b = order[then]
        // The constraint speaks about what the person sees together; a disclosed item has no place in that order.
        if (a && b && isInView(a as PlacedSlot<InformationSlot>) && isInView(b as PlacedSlot<InformationSlot>) && first > then) {
          report('K-BEFORE', [constraint.first, constraint.then], { en: `${q(constraint.then)} comes before ${q(constraint.first)}.`, ar: `${iq(constraint.then)} تسبق ${iq(constraint.first)}.` })
        }
        break
      }
      case 'not-adjacent': {
        const [x, y] = constraint.actions
        if (adjacent.some(([a, b]) => (a === x && b === y) || (a === y && b === x))) report('K-NOT-ADJACENT', [x, y], { en: `${q(x)} and ${q(y)} are next to each other.`, ar: `${iq(x)} و${iq(y)} متجاوران.` })
        break
      }
      case 'min-emphasis': {
        const placed = findSlot(tree, { type: 'information', id: constraint.item })
        if (!placed || placed.slot.emphasis < constraint.level) {
          report('K-MIN-EMPHASIS', [constraint.item], { en: `${q(constraint.item)} has emphasis ${placed ? placed.slot.emphasis : 'none'}; the task requires ${constraint.level}.`, ar: `درجة إبراز ${iq(constraint.item)} هي ${isolate(placed ? placed.slot.emphasis : 'none')}، والمهمة تشترط ${isolate(constraint.level)}.` })
        }
        break
      }
      case 'action-availability': {
        const state = task.states.find((s) => s.id === constraint.state)
        const available = state !== undefined && !state.unavailableActions.includes(constraint.action)
        if (available !== constraint.available) {
          report('K-ACTION-AVAILABILITY', [constraint.action, constraint.state], { en: `${q(constraint.action)} is ${available ? 'available' : 'unavailable'} in ${q(constraint.state)}.`, ar: `${iq(constraint.action)} ${available ? 'متاح' : 'غير متاح'} في ${iq(constraint.state)}.` })
        }
        break
      }
    }
  }

  return out
}

const reachName = (rank: number): Reach => REACHES.find((reach) => REACH_RANK[reach] === rank) ?? 'overflow'

/**
 * True when the action is the last thing in view in its region and that region closes the layout: reached
 * from the root only through the last child of stacks and the logical end of splits.
 */
function isAnchoredAtEnd(tree: ExperienceTree, primary: PlacedSlot<ActionSlot>): boolean {
  const inView = laidOut(primary.region)
  if (inView[inView.length - 1] !== primary.slot) return false
  const closes = (node: LayoutNode, target: RegionNode): 'absent' | 'closing' | 'elsewhere' => {
    if (node.type === 'region') return node === target ? 'closing' : 'absent'
    if (node.type === 'split') {
      if (closes(node.start, target) !== 'absent') return 'elsewhere'
      return closes(node.end, target)
    }
    for (let i = 0; i < node.children.length; i += 1) {
      const found = closes(node.children[i] as LayoutNode, target)
      if (found !== 'absent') return i === node.children.length - 1 ? found : 'elsewhere'
    }
    return 'absent'
  }
  return closes(tree.root, primary.region) === 'closing'
}

// ── equivalence ──────────────────────────────────────────────────────────────────────────────────────────────

export interface EquivalenceReport {
  /** True when nothing in `differences`. */
  readonly equivalent: boolean
  readonly differences: readonly Finding[]
}

/** The action a tree treats as primary: the single most emphatic action in view, or null when there is no such one. */
export function primaryActionOf(tree: ExperienceTree): string | null {
  const inView = actionSlots(tree).filter(isInView)
  const top = Math.max(-1, ...inView.map((p) => p.slot.emphasis))
  const leaders = inView.filter((p) => p.slot.emphasis === top)
  return leaders.length === 1 && leaders[0] ? leaders[0].slot.action : null
}

/**
 * Do two trees give the same task: the same information reachable, the same actions available, the same
 * primary action, every critical item in view in both? Where and how things appear may differ freely.
 */
export function checkEquivalence(taskInput: TaskSpec | TaskInput, a: ExperienceTree, b: ExperienceTree, options: CheckOptions = {}): EquivalenceReport {
  const task = defineTask(taskInput)
  const found = finder(options.grammars ?? [])
  const differences: Finding[] = []
  const sides = [
    { name: 'a', nameAr: 'الأولى', tree: a },
    { name: 'b', nameAr: 'الثانية', tree: b },
  ] as const

  for (const side of sides) {
    if (side.tree.task.id !== task.id || side.tree.task.version !== task.version) {
      differences.push(found('Q-SAME-TASK', [side.name], { en: `Tree ${side.name} composes ${side.tree.task.id}@${side.tree.task.version}, not ${task.id}@${task.version}.`, ar: `الشجرة ${side.nameAr} تركيب للمهمة ${isolate(`${side.tree.task.id}@${side.tree.task.version}`)} لا للمهمة ${isolate(`${task.id}@${task.version}`)}.` }))
    }
    const items = new Set(informationSlots(side.tree).map((p) => p.slot.item))
    for (const item of task.information) {
      if (!items.has(item.id)) differences.push(found('Q-INFORMATION', [item.id, side.name], { en: `${q(item.id)} cannot be reached in tree ${side.name}.`, ar: `لا يمكن الوصول إلى ${iq(item.id)} في الشجرة ${side.nameAr}.` }))
    }
    const available = new Set(actionSlots(side.tree).map((p) => p.slot.action))
    for (const action of task.actions) {
      if (!available.has(action.id)) differences.push(found('Q-ACTIONS', [action.id, side.name], { en: `${q(action.id)} is not available in tree ${side.name}.`, ar: `${iq(action.id)} غير متاح في الشجرة ${side.nameAr}.` }))
    }
    for (const item of task.information) {
      if (item.importance !== 'critical') continue
      const placed = findSlot(side.tree, { type: 'information', id: item.id })
      if (placed && !isInView(placed)) differences.push(found('Q-CRITICAL', [item.id, side.name], { en: `The critical item ${q(item.id)} is not in view in tree ${side.name}.`, ar: `المعلومة الحرجة ${iq(item.id)} غير ظاهرة في الشجرة ${side.nameAr}.` }))
    }
  }
  const expected = task.actions.find((action) => action.importance === 'primary')?.id ?? null
  const primaryA = primaryActionOf(a)
  const primaryB = primaryActionOf(b)
  if (primaryA !== primaryB || primaryA !== expected) {
    differences.push(found('Q-PRIMARY', [String(primaryA), String(primaryB)], { en: `The primary action is ${q(String(primaryA))} in tree a and ${q(String(primaryB))} in tree b; the task says ${q(String(expected))}.`, ar: `الإجراء الأساسي ${iq(String(primaryA))} في الشجرة الأولى و${iq(String(primaryB))} في الثانية، والمهمة تنص على ${iq(String(expected))}.` }))
  }
  return { equivalent: differences.length === 0, differences }
}

export type DifferenceAspect = 'region' | 'presence' | 'reach' | 'emphasis' | 'arrangement' | 'accelerator' | 'presentation'

export interface ExperienceDifference {
  readonly subject: { readonly type: 'information' | 'action' | 'state'; readonly id: string }
  readonly aspect: DifferenceAspect
  readonly a: string
  readonly b: string
}

/** What differs between two trees, slot by slot: the "different experience" half of the statement. */
export function diffExperience(a: ExperienceTree, b: ExperienceTree): ExperienceDifference[] {
  const out: ExperienceDifference[] = []
  const compare = (subject: ExperienceDifference['subject'], aspect: DifferenceAspect, left: unknown, right: unknown): void => {
    if (left !== right) out.push({ subject, aspect, a: String(left), b: String(right) })
  }
  for (const pa of slotsOf(a)) {
    if (pa.slot.type === 'separator') continue
    const subject = pa.slot.type === 'information' ? ({ type: 'information', id: pa.slot.item } as const) : ({ type: 'action', id: pa.slot.action } as const)
    const pb = findSlot(b, subject)
    if (!pb) continue
    compare(subject, 'region', pa.region.role, pb.region.role)
    compare(subject, 'presence', pa.region.presence, pb.region.presence)
    compare(subject, 'reach', pa.slot.reach, pb.slot.reach)
    compare(subject, 'emphasis', pa.slot.emphasis, pb.slot.emphasis)
    if (pa.slot.type === 'information' && pb.slot.type === 'information') compare(subject, 'arrangement', pa.slot.arrangement, pb.slot.arrangement)
    if (pa.slot.type === 'action' && pb.slot.type === 'action') compare(subject, 'accelerator', describeAccelerator(pa.slot), describeAccelerator(pb.slot))
  }
  for (const sa of a.states) {
    const sb = b.states.find((s) => s.state === sa.state)
    if (!sb) continue
    const subject = { type: 'state', id: sa.state } as const
    compare(subject, 'presentation', sa.presentation, sb.presentation)
    compare(subject, 'region', sa.region, sb.region)
  }
  return out
}

function describeAccelerator(slot: ActionSlot): string {
  const acc = slot.accelerator
  if (acc === null) return 'none'
  return `${acc.kind === 'intent' ? acc.intent : `position ${acc.index}`} (${acc.shown ? 'shown' : 'not shown'})`
}
