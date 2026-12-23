/**
 * Situation, layout tree and grammar profile.
 *
 * The tree is plain, JSON-serialisable data. It speaks only of logical sides (`start`, `end`, `block`,
 * `inline`): nothing in it changes between a right-to-left and a left-to-right interface except
 * `situation.direction`. It holds no colours, sizes, pixels or component names.
 */
import type { Bilingual } from '../errors'
import type { GrammarRuleKey, RuleId } from '../rules'
import type {
  Confirmation,
  ContentDirection,
  Emphasis,
  Facet,
  Importance,
  ShortcutIntent,
  StateKind,
} from '../task'

// ── situation ────────────────────────────────────────────────────────────────────────────────────────────────

export const DENSITIES = ['compact', 'default', 'touch'] as const
export type Density = (typeof DENSITIES)[number]

/** Same vocabulary as the experience context in `@hayzo/tokens`. */
export const INPUT_MODALITIES = ['unknown', 'pointer', 'touch', 'keyboard', 'assistive'] as const
export type InputModality = (typeof INPUT_MODALITIES)[number]

/** A class, not a width: the host decides which class a window is in. */
export const VIEWPORTS = ['narrow', 'medium', 'wide'] as const
export type Viewport = (typeof VIEWPORTS)[number]

export const DIRECTIONS = ['rtl', 'ltr'] as const
export type Direction = (typeof DIRECTIONS)[number]

export const EXPERTISES = ['novice', 'intermediate', 'expert'] as const
export type Expertise = (typeof EXPERTISES)[number]

export interface Situation {
  readonly density: Density
  readonly inputModality: InputModality
  readonly viewport: Viewport
  /** Interface direction. Default `rtl`. It never changes the structure of the tree. */
  readonly direction: Direction
  /** How well the operator knows this task. */
  readonly expertise: Expertise
}

// ── tree ─────────────────────────────────────────────────────────────────────────────────────────────────────

export const REGION_ROLES = ['workspace', 'summary', 'command-bar', 'navigator', 'inspector', 'status'] as const
export type RegionRole = (typeof REGION_ROLES)[number]

/**
 * The regions a grammar can fill. Two roles have a second region: `navigator.lookup` (a source reached by
 * searching instead of browsing) and `summary.pinned` (critical information kept in view when its region
 * is not).
 */
export const REGION_KEYS = ['status', 'command-bar', 'navigator', 'navigator.lookup', 'workspace', 'summary', 'summary.pinned', 'inspector'] as const
export type RegionKey = (typeof REGION_KEYS)[number]

export const REGION_ROLE_OF: Readonly<Record<RegionKey, RegionRole>> = {
  status: 'status',
  'command-bar': 'command-bar',
  navigator: 'navigator',
  'navigator.lookup': 'navigator',
  workspace: 'workspace',
  summary: 'summary',
  'summary.pinned': 'summary',
  inspector: 'inspector',
}

/** `always`: in view with no step. `one-step`: one deliberate, labelled step away. `overflow`: behind a generic "more". */
export const REACHES = ['always', 'one-step', 'overflow'] as const
export type Reach = (typeof REACHES)[number]
/** Higher is easier to reach. */
export const REACH_RANK: Readonly<Record<Reach, number>> = { always: 2, 'one-step': 1, overflow: 0 }

/** `persistent` regions take layout space; `on-demand` regions open in one step (a drawer, a sheet, a tab). */
export type Presence = 'persistent' | 'on-demand'

export type Axis = 'block' | 'inline'
export type CollectionArrangement = 'grid' | 'list' | 'table'

export type TraceAspect =
  | 'facet'
  | 'region'
  | 'presence'
  | 'reach'
  | 'emphasis'
  | 'arrangement'
  | 'fields'
  | 'order'
  | 'accelerator'
  | 'state'
  | 'focus'
  | 'content'

/** One decision: which rule set which aspect to which value. */
export interface TraceStep {
  readonly aspect: TraceAspect
  readonly rule: RuleId
  readonly value: string
}

export interface ContentTreatment {
  /** Direction of the content itself; see `DATA_TYPE_TRAITS`. */
  readonly direction: ContentDirection
  /** Numbers sit at the logical end of a table column; everything else at the start. */
  readonly align: 'start' | 'end'
}

export interface FieldPlacement {
  readonly field: string
  /** `detail` fields are one step away inside the entry. */
  readonly visibility: 'shown' | 'detail'
  readonly content: ContentTreatment
}

export interface InformationSlot {
  readonly type: 'information'
  readonly item: string
  readonly emphasis: Emphasis
  readonly reach: Reach
  /** Collections only. */
  readonly arrangement: CollectionArrangement | null
  /** Collections only; empty otherwise. */
  readonly fields: readonly FieldPlacement[]
  readonly content: ContentTreatment
  readonly trace: readonly TraceStep[]
}

export type Accelerator =
  /** The action declared what its shortcut is for. */
  | { readonly kind: 'intent'; readonly intent: ShortcutIntent; readonly shown: boolean }
  /** The grammar numbered the action (a function-key slot, counted from 1). */
  | { readonly kind: 'position'; readonly index: number; readonly shown: boolean }

export interface ActionSlot {
  readonly type: 'action'
  readonly action: string
  readonly emphasis: Emphasis
  readonly reach: Reach
  readonly accelerator: Accelerator | null
  readonly confirmation: Confirmation
  readonly trace: readonly TraceStep[]
}

/** A deliberate gap between two neighbours of one region. */
export interface SeparatorSlot {
  readonly type: 'separator'
  readonly trace: readonly TraceStep[]
}

export type Slot = InformationSlot | ActionSlot | SeparatorSlot

export interface RegionNode {
  readonly type: 'region'
  readonly id: RegionKey
  readonly role: RegionRole
  readonly presence: Presence
  /** Slots of a region are stacked along this axis, in order, from the logical start. */
  readonly arrangement: 'stack'
  readonly axis: Axis
  readonly slots: readonly Slot[]
  readonly trace: readonly TraceStep[]
}

export interface StackNode {
  readonly type: 'stack'
  readonly arrangement: 'stack'
  readonly axis: Axis
  readonly children: readonly LayoutNode[]
}

export interface SplitNode {
  readonly type: 'split'
  readonly arrangement: 'split'
  readonly axis: 'inline'
  /** The side at the logical start: the right in a right-to-left interface, the left otherwise. */
  readonly start: LayoutNode
  readonly end: LayoutNode
  /** Shares of the inline size, as small positive integers. */
  readonly ratio: { readonly start: number; readonly end: number }
}

export type LayoutNode = RegionNode | StackNode | SplitNode

export type StatePresentation =
  /** Takes the place of the content it concerns. */
  | 'placeholder'
  /** A persistent line in its region; work continues. */
  | 'banner'
  /** Next to the content it concerns; never moves focus. */
  | 'inline'
  /** Takes over until the person answers it. */
  | 'blocking'

export interface StatePlacement {
  readonly state: string
  readonly kind: StateKind
  readonly presentation: StatePresentation
  readonly region: RegionKey
  readonly trace: readonly TraceStep[]
}

export type SlotRef = { readonly type: 'information'; readonly id: string } | { readonly type: 'action'; readonly id: string }

export const TREE_SCHEMA = 'hayzo.experience.tree/1'

export interface ExperienceTree {
  readonly schema: typeof TREE_SCHEMA
  readonly task: { readonly id: string; readonly version: string }
  readonly grammar: { readonly id: string; readonly version: string }
  readonly situation: Situation
  /** Everything that takes layout space, in reading order. */
  readonly root: LayoutNode
  /** Regions one step away. */
  readonly onDemand: readonly RegionNode[]
  /** How every state other than `ready` is presented. */
  readonly states: readonly StatePlacement[]
  /** Where focus starts, or null when nothing takes focus on open. */
  readonly initialFocus: SlotRef | null
  readonly focusTrace: readonly TraceStep[]
}

// ── grammar profile ──────────────────────────────────────────────────────────────────────────────────────────

/** A layout template: region keys nested in stacks and splits. Empty and on-demand regions are pruned. */
export type LayoutTemplate =
  | RegionKey
  | { readonly stack: readonly LayoutTemplate[] }
  | { readonly split: { readonly start: LayoutTemplate; readonly end: LayoutTemplate }; readonly ratio: readonly [start: number, end: number] }

/** Where an item of a facet goes. `with-target` puts a filter in the region of the collection it filters. */
export type RegionTarget = Exclude<RegionKey, 'summary.pinned'> | 'with-target'

export interface AcceleratorClause {
  readonly modality?: readonly InputModality[]
  readonly expertise?: readonly Expertise[]
}

/**
 * A composition grammar as data. `composeWith(profile, task, situation)` interprets it; nothing about a
 * grammar lives in code paths.
 */
export interface GrammarProfile {
  readonly id: string
  readonly version: string
  /** Two letters or fewer; prefixes the ids of this grammar's rules (`D-REGIONS`). */
  readonly prefix: string
  readonly name: { readonly en: string; readonly ar: string }
  readonly summary: { readonly en: string; readonly ar: string }
  readonly defaults: Situation

  /** Facet → region. */
  readonly regions: Readonly<Record<Facet, RegionTarget>>

  readonly presence: {
    /** How many of navigator, summary and inspector stay persistent, per viewport class. The workspace always stays. */
    readonly budget: Readonly<Record<Viewport, number>>
    /** Ties between equally important regions are kept in this order. */
    readonly keepOrder: readonly ('navigator' | 'summary' | 'inspector')[]
    /** Regions that are on demand in every situation. */
    readonly alwaysOnDemand: readonly ('navigator' | 'summary' | 'inspector')[]
  }

  readonly layout: Readonly<Record<Viewport, LayoutTemplate>>
  readonly commandBarAxis: Axis

  readonly collections: {
    /** A collection expecting more entries than this is "large". Unknown cardinality counts as small. */
    readonly threshold: number
    /** A collection with at least this many fields is also "large"; null turns the rule off. */
    readonly fieldsForLarge: number | null
    readonly large: Readonly<Record<Viewport, CollectionArrangement>>
    readonly small: CollectionArrangement
    /** Fields below this importance are one step away inside the entry. Critical fields are always shown. */
    readonly fieldFloor: Readonly<Record<CollectionArrangement, Importance>>
  }

  /** Information below the floor is disclosed. The stricter of the two tables applies. */
  readonly disclosure: {
    readonly byViewport: Readonly<Record<Viewport, Importance>> | null
    readonly byExpertise: Readonly<Record<Expertise, Importance>> | null
  }

  readonly actions: {
    /** How many actions are in view, the primary included, per viewport class. */
    readonly budget: Readonly<Record<Viewport, number>>
    /** `overflow` sends every tertiary action to overflow whatever the budget. */
    readonly tertiary: 'budget' | 'overflow'
    /** `one-step` moves rare secondary actions one step away even inside the budget. */
    readonly rareSecondary: 'budget' | 'one-step'
    /** Destructive actions other than the primary are never in view. */
    readonly guardDestructive: boolean
  }

  readonly accelerators: {
    /** `all` numbers the actions that declared no shortcut intent; `declared` leaves them without one. */
    readonly assign: 'all' | 'declared'
    /** Accelerators are shown when any clause matches; a clause matches when all its lists contain the situation's value. */
    readonly showWhen: readonly AcceleratorClause[]
  }

  readonly initialFocus: {
    readonly target: 'first-input' | 'none'
    readonly unlessModality: readonly InputModality[]
    readonly unlessViewport: readonly Viewport[]
  }

  readonly states: Readonly<Record<Exclude<StateKind, 'ready'>, { readonly presentation: StatePresentation; readonly region: 'workspace' | 'status' }>>

  /** The largest size step `treatmentOf` may use under this grammar. */
  readonly hierarchy: { readonly maxSizeStep: number }

  /** One sentence per rule of this grammar, kept next to the data it describes. */
  readonly statements: Readonly<Record<GrammarRuleKey, Bilingual>>

  /** Rules of this grammar that `checkExperience` verifies on its trees. */
  readonly claims: readonly GrammarClaim[]
}

export const GRAMMAR_CLAIMS = ['every-action-accelerated', 'no-grid', 'no-table', 'primary-anchored-end', 'destructive-guarded', 'workspace-persistent'] as const
export type GrammarClaim = (typeof GRAMMAR_CLAIMS)[number]
