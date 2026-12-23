/**
 * Task spec: intent, information architecture and interaction contract as plain data.
 *
 * `TaskInput` is what an author writes (optional fields may be left out); `TaskSpec` is what `defineTask`
 * returns: validated, normalised (every list present, every empty value `null`) and deeply frozen.
 * A task says nothing about regions, sizes, colours or components.
 */
import type {
  ActionImportance,
  Capture,
  Confirmation,
  ConstraintKind,
  DataType,
  Frequency,
  Importance,
  InformationKind,
  Risk,
  ShortcutIntent,
  StateKind,
  Volatility,
} from './vocabulary'

/** A key into a message catalogue (`pos.checkout.total`), never display text. */
export type MessageCode = string

export type Emphasis = 0 | 1 | 2 | 3 | 4

export interface TaskIntent {
  /** What the person is trying to get done. */
  readonly goal: MessageCode
  /** The condition under which the task counts as done. */
  readonly success: MessageCode
  /** The action that completes the task. It must be the primary action. */
  readonly completedBy: string
}

export interface CardinalityHint {
  /** How many entries a normal session shows. A hint for arrangement, not a limit. */
  readonly typical: number
  readonly max?: number | null
}

export interface ItemFieldInput {
  readonly id: string
  readonly dataType: DataType
  readonly importance: Importance
  readonly label: MessageCode
  /** The person edits this field in place (a count, a quantity). */
  readonly editable?: boolean
}
export interface ItemField extends Required<ItemFieldInput> {}

export interface InformationItemInput {
  readonly id: string
  readonly kind: InformationKind
  readonly dataType: DataType
  readonly importance: Importance
  readonly volatility: Volatility
  readonly label: MessageCode
  /** Items with the same group belong together and move together. */
  readonly group?: string | null
  /** This item changes when those change (a list filtered by a search, a balance of the chosen customer). */
  readonly dependsOn?: readonly string[]
  /** This item is computed from those. Required for `summary`. */
  readonly summarises?: readonly string[]
  /** Collections only: picking from this collection adds to those collections. */
  readonly feeds?: readonly string[]
  /** Collections only. */
  readonly cardinality?: CardinalityHint | null
  /** Collections only: the fields of one entry. */
  readonly fields?: readonly ItemFieldInput[]
  /** Inputs only. Default `['type']`. */
  readonly capture?: readonly Capture[]
}

export interface InformationItem {
  readonly id: string
  readonly kind: InformationKind
  readonly dataType: DataType
  readonly importance: Importance
  readonly volatility: Volatility
  readonly label: MessageCode
  readonly group: string | null
  readonly dependsOn: readonly string[]
  readonly summarises: readonly string[]
  readonly feeds: readonly string[]
  readonly cardinality: { readonly typical: number; readonly max: number | null } | null
  readonly fields: readonly ItemField[]
  readonly capture: readonly Capture[]
}

export interface ActionInput {
  readonly id: string
  readonly label: MessageCode
  readonly importance: ActionImportance
  readonly frequency: Frequency
  readonly risk: Risk
  /** Information the person must be able to see or have entered to take this action. */
  readonly needs?: readonly string[]
  readonly shortcut?: ShortcutIntent | null
  /** Default `none`. A destructive action cannot be `none`. */
  readonly confirmation?: Confirmation
}

export interface ActionSpec {
  readonly id: string
  readonly label: MessageCode
  readonly importance: ActionImportance
  readonly frequency: Frequency
  readonly risk: Risk
  readonly needs: readonly string[]
  readonly shortcut: ShortcutIntent | null
  readonly confirmation: Confirmation
}

export interface TaskStateInput {
  readonly id: string
  readonly kind: StateKind
  readonly label: MessageCode
  readonly unavailableActions?: readonly string[]
  readonly hiddenInformation?: readonly string[]
  /** Shown, but possibly out of date in this state. */
  readonly staleInformation?: readonly string[]
}
export interface TaskState extends Required<TaskStateInput> {}

export type TransitionTrigger = { readonly action: string } | { readonly event: MessageCode }

export interface Transition {
  readonly from: string
  readonly to: string
  readonly on: TransitionTrigger
}

interface ConstraintBase<K extends ConstraintKind> {
  readonly kind: K
  readonly id: string
  /** Why the constraint exists, as a message code. */
  readonly label: MessageCode
}

/** The item is in view without any step, and no listed state hides it. `while` defaults to every state. */
export interface AlwaysVisibleConstraint extends ConstraintBase<'always-visible'> {
  readonly item: string
  readonly while?: readonly string[]
}
/** The action is never further away than this. */
export interface ActionReachConstraint extends ConstraintBase<'action-reach'> {
  readonly action: string
  readonly atMost: 'always' | 'one-step'
}
/** The items share one region. */
export interface TogetherConstraint extends ConstraintBase<'together'> {
  readonly items: readonly string[]
}
/** When both are in view, `first` comes earlier in reading order than `then`. */
export interface BeforeConstraint extends ConstraintBase<'before'> {
  readonly first: string
  readonly then: string
}
/** The two actions are never next to each other in a region. */
export interface NotAdjacentConstraint extends ConstraintBase<'not-adjacent'> {
  readonly actions: readonly [string, string]
}
export interface MinEmphasisConstraint extends ConstraintBase<'min-emphasis'> {
  readonly item: string
  readonly level: Emphasis
}
/** The action is (or is not) available in the state. Checked against the state's `unavailableActions`. */
export interface ActionAvailabilityConstraint extends ConstraintBase<'action-availability'> {
  readonly action: string
  readonly state: string
  readonly available: boolean
}

export type TaskConstraint =
  | AlwaysVisibleConstraint
  | ActionReachConstraint
  | TogetherConstraint
  | BeforeConstraint
  | NotAdjacentConstraint
  | MinEmphasisConstraint
  | ActionAvailabilityConstraint

export interface TaskInput {
  /** Dotted and lower-case: `pos.checkout`. */
  readonly id: string
  /** `major.minor.patch`. */
  readonly version: string
  readonly intent: TaskIntent
  /** In reading order: the order here is the order inside a region. */
  readonly information: readonly InformationItemInput[]
  readonly actions: readonly ActionInput[]
  readonly states: readonly TaskStateInput[]
  /** The state the task opens in. */
  readonly initial: string
  readonly transitions?: readonly Transition[]
  readonly constraints?: readonly TaskConstraint[]
}

export interface TaskSpec {
  readonly id: string
  readonly version: string
  readonly intent: TaskIntent
  readonly information: readonly InformationItem[]
  readonly actions: readonly ActionSpec[]
  readonly states: readonly TaskState[]
  readonly initial: string
  readonly transitions: readonly Transition[]
  readonly constraints: readonly TaskConstraint[]
}
