/** What the parts of one <Experience> share. Internal. */
import { createContext, useContext, type ReactNode } from 'react'
import type { ActionSpec, ActionSlot, CollectionArrangement, Emphasis, ExperienceTree, Facet, InformationItem, Reach, RegionKey, TaskSpec, TaskState, Treatment } from '@hayzo/experience'
import type { ExperienceLabels } from './labels'

/** One row of a collection: the canonical value of each field by field id, plus an optional stable `id`. */
export type ExperienceEntry = Readonly<Record<string, unknown>>

/** What a slot renderer receives. */
export interface ExperienceSlotInfo {
  readonly type: 'information' | 'action' | 'field'
  /** `total`, `pay`, or `order-lines.quantity` for one field of a collection. */
  readonly id: string
  /** In the language of the scope. */
  readonly label: string
  readonly value: unknown
  readonly emphasis: Emphasis
  readonly reach: Reach
  /** The abstract treatment of the emphasis: size step, weight step, tone, containment. */
  readonly treatment: Treatment
  /** Collections only. */
  readonly arrangement: CollectionArrangement | null
  /** The action is unavailable in the current state. */
  readonly disabled: boolean
  /** The value may be out of date in the current state. */
  readonly stale: boolean
  /** Fields only: the row the field belongs to. */
  readonly entry: ExperienceEntry | null
  readonly index: number | null
  /** Inputs and editable fields: reports the new value through `onItemValueChange`. */
  readonly setValue: (value: unknown) => void
  /** Actions: takes the action the way its button would, the confirmation included. */
  readonly act: () => void
  /** What would be drawn without this renderer. Return it, or wrap it. */
  readonly fallback: ReactNode
}

export type ExperienceSlotRenderer = (slot: ExperienceSlotInfo) => ReactNode

export type ExperienceActionSource = 'button' | 'menu' | 'shortcut'

export interface ExperienceItemChange {
  /** The field that was edited, for a collection. */
  readonly field: string | null
  readonly entry: ExperienceEntry | null
  readonly index: number | null
}

export interface Runtime {
  readonly task: TaskSpec
  readonly tree: ExperienceTree
  readonly state: TaskState | null
  readonly text: ExperienceLabels
  /** Text of a message code. */
  readonly message: (code: string) => string
  readonly items: ReadonlyMap<string, InformationItem>
  readonly facets: ReadonlyMap<string, { readonly facet: Facet; readonly via: string | null }>
  readonly actions: ReadonlyMap<string, ActionSpec>
  readonly slots: Readonly<Record<string, ExperienceSlotRenderer>>
  readonly regionName: (region: RegionKey) => string
  readonly maxSizeStep: number
  readonly valueOf: (id: string) => unknown
  /** The rows of a collection after its own filter, and whether that filter removed any. */
  readonly entriesOf: (id: string) => { readonly entries: readonly { readonly entry: ExperienceEntry; readonly index: number }[]; readonly filtered: boolean }
  readonly setValue: (id: string, value: unknown, change?: ExperienceItemChange) => void
  readonly selectEntry: ((id: string, entry: ExperienceEntry, index: number) => void) | null
  readonly act: (id: string, source: ExperienceActionSource) => void
  readonly busy: ReadonlySet<string>
  /** The action that is waiting for its second press. */
  readonly armed: string | null
  readonly disarm: () => void
  readonly shortcut: (slot: ActionSlot) => string | null
  readonly openRegion: RegionKey | null
  readonly setOpenRegion: (region: RegionKey | null) => void
}

export const RuntimeContext = createContext<Runtime | null>(null)

export function useRuntime(): Runtime {
  const runtime = useContext(RuntimeContext)
  if (runtime === null) throw new Error('This part belongs inside <Experience>.')
  return runtime
}

/** The channels of a treatment as attributes the recipe reads. */
export function treatmentAttributes(emphasis: Emphasis, treatment: Treatment) {
  return {
    'data-emphasis': emphasis,
    'data-size-step': treatment.sizeStep,
    'data-weight-step': treatment.weightStep,
    'data-tone': treatment.tone,
    'data-containment': treatment.containment,
  }
}
