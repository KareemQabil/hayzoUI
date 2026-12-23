/**
 * Explainability.
 *
 * `explain(tree)` answers "why is this here?" for every placed item, region and state: the chain of rules
 * that decided it, each with its sentence in English and Arabic. It mirrors what the token engine does for
 * values (a provenance trace), one layer up.
 *
 * `layersOf(task, tree)` returns the same experience three ways, as plain data a Studio page can render:
 * the information alone, the structure alone, and the embodied plan.
 */
import type { Bilingual } from '../errors'
import {
  GRAMMARS,
  regionsOf,
  ruleOf,
  type Accelerator,
  type CollectionArrangement,
  type ContentTreatment,
  type ExperienceTree,
  type FieldPlacement,
  type GrammarProfile,
  type LayoutNode,
  type Presence,
  type Reach,
  type RegionKey,
  type RegionNode,
  type RegionRole,
  type Situation,
  type SlotRef,
  type StatePlacement,
  type TraceAspect,
  type TraceStep,
} from '../grammar'
import { treatmentOf, type Treatment } from '../hierarchy'
import type { RuleId, RuleLayer, RuleScope } from '../rules'
import {
  analyseTask,
  defineTask,
  type ActionSpec,
  type Confirmation,
  type Emphasis,
  type Facet,
  type FacetReason,
  type InformationItem,
  type TaskConstraint,
  type TaskInput,
  type TaskIntent,
  type TaskSpec,
  type TaskState,
  type Transition,
} from '../task'

export interface ExplainedStep {
  readonly aspect: TraceAspect
  readonly rule: RuleId
  readonly scope: RuleScope | 'unknown'
  readonly layer: RuleLayer | 'unknown'
  /** The rule in words. For a rule that cannot be resolved, both languages hold its id. */
  readonly statement: Bilingual
  /** What the rule set the aspect to. */
  readonly value: string
}

export type ExplainedSubject =
  | { readonly type: 'information'; readonly id: string }
  | { readonly type: 'action'; readonly id: string }
  | { readonly type: 'separator'; readonly id: string }
  | { readonly type: 'region'; readonly id: string }
  | { readonly type: 'state'; readonly id: string }
  | { readonly type: 'focus'; readonly id: string }

export interface Explanation {
  readonly subject: ExplainedSubject
  /** The region the subject is in (for a region, itself); null for focus. */
  readonly region: { readonly id: RegionKey; readonly role: RegionRole; readonly presence: Presence } | null
  readonly emphasis: Emphasis | null
  readonly reach: Reach | null
  /** In decision order. */
  readonly steps: readonly ExplainedStep[]
}

export interface ExplainOptions {
  /** Profiles of custom grammars, so their rule sentences can be resolved. */
  readonly grammars?: readonly GrammarProfile[]
}

/** Why everything in the tree is where it is. One entry per region, slot, state and for the initial focus. */
export function explain(tree: ExperienceTree, options: ExplainOptions = {}): Explanation[] {
  const grammars = options.grammars ?? []
  const steps = (trace: readonly TraceStep[]): ExplainedStep[] =>
    trace.map((t) => {
      const rule = ruleOf(t.rule, grammars)
      return { aspect: t.aspect, rule: t.rule, scope: rule?.scope ?? 'unknown', layer: rule?.layer ?? 'unknown', statement: rule?.statement ?? { en: t.rule, ar: t.rule }, value: t.value }
    })
  const out: Explanation[] = []
  const regions = regionsOf(tree)
  for (const region of regions) {
    const at = { id: region.id, role: region.role, presence: region.presence }
    out.push({ subject: { type: 'region', id: region.id }, region: at, emphasis: null, reach: null, steps: steps(region.trace) })
    region.slots.forEach((slot, index) => {
      if (slot.type === 'separator') out.push({ subject: { type: 'separator', id: `${region.id}#${index}` }, region: at, emphasis: null, reach: null, steps: steps(slot.trace) })
      else out.push({ subject: slot.type === 'information' ? { type: 'information', id: slot.item } : { type: 'action', id: slot.action }, region: at, emphasis: slot.emphasis, reach: slot.reach, steps: steps(slot.trace) })
    })
  }
  for (const state of tree.states) {
    const region = regions.find((r) => r.id === state.region)
    out.push({ subject: { type: 'state', id: state.state }, region: region ? { id: region.id, role: region.role, presence: region.presence } : null, emphasis: null, reach: null, steps: steps(state.trace) })
  }
  out.push({ subject: { type: 'focus', id: tree.initialFocus?.id ?? 'none' }, region: null, emphasis: null, reach: null, steps: steps(tree.focusTrace) })
  return out
}

// ── the three views ──────────────────────────────────────────────────────────────────────────────────────────

/** What the task is about, with no place and no look. */
export interface InformationLayer {
  readonly task: { readonly id: string; readonly version: string }
  readonly intent: TaskIntent
  readonly items: readonly (InformationItem & { readonly facet: Facet; readonly facetReason: FacetReason; readonly facetVia: string | null })[]
  readonly actions: readonly ActionSpec[]
  readonly states: readonly TaskState[]
  readonly transitions: readonly Transition[]
  readonly constraints: readonly TaskConstraint[]
}

export type StructureSlot = { readonly type: 'information'; readonly id: string } | { readonly type: 'action'; readonly id: string } | { readonly type: 'separator' }

export interface StructureRegion {
  readonly type: 'region'
  readonly id: RegionKey
  readonly role: RegionRole
  readonly presence: Presence
  readonly axis: 'block' | 'inline'
  readonly slots: readonly StructureSlot[]
}
export type StructureNode =
  | StructureRegion
  | { readonly type: 'stack'; readonly axis: 'block' | 'inline'; readonly children: readonly StructureNode[] }
  | { readonly type: 'split'; readonly axis: 'inline'; readonly start: StructureNode; readonly end: StructureNode; readonly ratio: { readonly start: number; readonly end: number } }

/** Regions and ordered slots: where things are, with no emphasis, reach or treatment. */
export interface StructureLayer {
  readonly grammar: { readonly id: string; readonly version: string }
  readonly root: StructureNode
  readonly onDemand: readonly StructureRegion[]
}

export type EmbodiedSlot =
  | {
      readonly type: 'information'
      readonly id: string
      readonly label: string
      readonly emphasis: Emphasis
      readonly reach: Reach
      readonly treatment: Treatment
      readonly arrangement: CollectionArrangement | null
      readonly fields: readonly (FieldPlacement & { readonly label: string })[]
      readonly content: ContentTreatment
    }
  | {
      readonly type: 'action'
      readonly id: string
      readonly label: string
      readonly emphasis: Emphasis
      readonly reach: Reach
      readonly treatment: Treatment
      readonly accelerator: Accelerator | null
      readonly confirmation: Confirmation
    }
  | { readonly type: 'separator' }

export interface EmbodiedRegion {
  readonly type: 'region'
  readonly id: RegionKey
  readonly role: RegionRole
  readonly presence: Presence
  readonly axis: 'block' | 'inline'
  readonly slots: readonly EmbodiedSlot[]
}
export type EmbodiedNode =
  | EmbodiedRegion
  | { readonly type: 'stack'; readonly axis: 'block' | 'inline'; readonly children: readonly EmbodiedNode[] }
  | { readonly type: 'split'; readonly axis: 'inline'; readonly start: EmbodiedNode; readonly end: EmbodiedNode; readonly ratio: { readonly start: number; readonly end: number } }

/** The plan a renderer follows: structure plus reach, emphasis and the abstract treatment of every slot. */
export interface EmbodiedLayer {
  readonly grammar: { readonly id: string; readonly version: string }
  readonly situation: Situation
  readonly root: EmbodiedNode
  readonly onDemand: readonly EmbodiedRegion[]
  readonly states: readonly (Omit<StatePlacement, 'trace'> & { readonly label: string })[]
  readonly initialFocus: SlotRef | null
}

export interface ExperienceLayers {
  readonly information: InformationLayer
  readonly structure: StructureLayer
  readonly embodied: EmbodiedLayer
}

function mapLayout<R, N>(node: LayoutNode, region: (node: RegionNode) => R, wrap: { stack: (axis: 'block' | 'inline', children: (R | N)[]) => N; split: (start: R | N, end: R | N, ratio: { start: number; end: number }) => N }): R | N {
  if (node.type === 'region') return region(node)
  if (node.type === 'stack') return wrap.stack(node.axis, node.children.map((child) => mapLayout(child, region, wrap)))
  return wrap.split(mapLayout(node.start, region, wrap), mapLayout(node.end, region, wrap), { start: node.ratio.start, end: node.ratio.end })
}

/**
 * The owner's three views of one experience: information only, structure only, and the embodied plan.
 * Labels stay message codes; resolve them with your catalogue (`labelOf` for the shipped tasks).
 */
export function layersOf(taskInput: TaskSpec | TaskInput, tree: ExperienceTree, options: ExplainOptions = {}): ExperienceLayers {
  const task = defineTask(taskInput)
  const analysis = analyseTask(task)
  const profile = (options.grammars ?? []).find((g) => g.id === tree.grammar.id) ?? (Object.hasOwn(GRAMMARS, tree.grammar.id) ? (GRAMMARS as Record<string, GrammarProfile>)[tree.grammar.id] : undefined)
  const maxSizeStep = profile?.hierarchy.maxSizeStep ?? 2
  const items = new Map(task.information.map((item) => [item.id, item]))
  const actions = new Map(task.actions.map((action) => [action.id, action]))

  const information: InformationLayer = {
    task: { id: task.id, version: task.version },
    intent: task.intent,
    items: task.information.map((item, i) => ({ ...item, facet: analysis.items[i]?.facet ?? 'detail', facetReason: analysis.items[i]?.reason ?? 'plain-value', facetVia: analysis.items[i]?.via ?? null })),
    actions: task.actions,
    states: task.states,
    transitions: task.transitions,
    constraints: task.constraints,
  }

  const structureRegion = (region: RegionNode): StructureRegion => ({
    type: 'region',
    id: region.id,
    role: region.role,
    presence: region.presence,
    axis: region.axis,
    slots: region.slots.map((slot): StructureSlot => (slot.type === 'separator' ? { type: 'separator' } : slot.type === 'information' ? { type: 'information', id: slot.item } : { type: 'action', id: slot.action })),
  })
  const structure: StructureLayer = {
    grammar: tree.grammar,
    root: mapLayout<StructureRegion, StructureNode>(tree.root, structureRegion, {
      stack: (axis, children) => ({ type: 'stack', axis, children }),
      split: (start, end, ratio) => ({ type: 'split', axis: 'inline', start, end, ratio }),
    }),
    onDemand: tree.onDemand.map(structureRegion),
  }

  const embodiedRegion = (region: RegionNode): EmbodiedRegion => ({
    type: 'region',
    id: region.id,
    role: region.role,
    presence: region.presence,
    axis: region.axis,
    slots: region.slots.map((slot): EmbodiedSlot => {
      if (slot.type === 'separator') return { type: 'separator' }
      if (slot.type === 'information') {
        const item = items.get(slot.item)
        return {
          type: 'information',
          id: slot.item,
          label: item?.label ?? slot.item,
          emphasis: slot.emphasis,
          reach: slot.reach,
          treatment: treatmentOf('information', slot.emphasis, { maxSizeStep }),
          arrangement: slot.arrangement,
          fields: slot.fields.map((field) => ({ ...field, label: item?.fields.find((f) => f.id === field.field)?.label ?? field.field })),
          content: slot.content,
        }
      }
      const action = actions.get(slot.action)
      return {
        type: 'action',
        id: slot.action,
        label: action?.label ?? slot.action,
        emphasis: slot.emphasis,
        reach: slot.reach,
        treatment: treatmentOf('action', slot.emphasis, { maxSizeStep, destructive: action?.risk === 'destructive' }),
        accelerator: slot.accelerator,
        confirmation: slot.confirmation,
      }
    }),
  })
  const embodied: EmbodiedLayer = {
    grammar: tree.grammar,
    situation: tree.situation,
    root: mapLayout<EmbodiedRegion, EmbodiedNode>(tree.root, embodiedRegion, {
      stack: (axis, children) => ({ type: 'stack', axis, children }),
      split: (start, end, ratio) => ({ type: 'split', axis: 'inline', start, end, ratio }),
    }),
    onDemand: tree.onDemand.map(embodiedRegion),
    states: tree.states.map((s) => ({ state: s.state, kind: s.kind, presentation: s.presentation, region: s.region, label: task.states.find((state) => state.id === s.state)?.label ?? s.state })),
    initialFocus: tree.initialFocus,
  }

  return { information, structure, embodied }
}
