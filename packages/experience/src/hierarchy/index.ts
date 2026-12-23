/**
 * Visual hierarchy as data: emphasis level → abstract treatment roles.
 *
 * A treatment says *how much* of each channel an emphasis level gets, never *what it looks like*: there are
 * no colours, pixels, font names or component variants here. `@hayzo/styles` will later map each role to
 * tokens (a size step to a type-scale token, a tone to a semantic colour, a containment to a surface recipe).
 *
 * The channels are size, weight, tone, containment and position. Letter case, italics and letter spacing are
 * deliberately not channels: Arabic script has no case and no italic tradition, and tracking breaks its joins.
 */
import type { Emphasis } from '../task'

export const HIERARCHY_CHANNELS = ['size', 'weight', 'tone', 'containment', 'position'] as const
export type HierarchyChannel = (typeof HIERARCHY_CHANNELS)[number]

/** Steps on the type scale relative to body text: -1 is one step smaller, 0 is body, 2 is two steps larger. */
export type SizeStep = -1 | 0 | 1 | 2
/** Steps on the weight scale relative to regular. */
export type WeightStep = 0 | 1 | 2
/** `danger` is never chosen by emphasis; it replaces the tone of a destructive action. */
export type ToneRole = 'muted' | 'subtle' | 'default' | 'strong' | 'accent' | 'danger'
/** How strongly the item is set apart from its surroundings. */
export type ContainmentRole = 'none' | 'outlined' | 'tinted' | 'filled' | 'surface'

export interface Treatment {
  readonly sizeStep: SizeStep
  readonly weightStep: WeightStep
  readonly tone: ToneRole
  readonly containment: ContainmentRole
  /** 0–4; where there is a choice, higher goes first in its container and is the last to be truncated. */
  readonly positionPriority: Emphasis
}

/** Information: emphasis is carried by size, weight and tone; only level 4 gets a surface of its own. */
export const INFORMATION_TREATMENTS: Readonly<Record<Emphasis, Treatment>> = Object.freeze({
  0: { sizeStep: -1, weightStep: 0, tone: 'muted', containment: 'none', positionPriority: 0 },
  1: { sizeStep: 0, weightStep: 0, tone: 'subtle', containment: 'none', positionPriority: 1 },
  2: { sizeStep: 0, weightStep: 0, tone: 'default', containment: 'none', positionPriority: 2 },
  3: { sizeStep: 1, weightStep: 1, tone: 'strong', containment: 'none', positionPriority: 3 },
  4: { sizeStep: 2, weightStep: 2, tone: 'strong', containment: 'surface', positionPriority: 4 },
})

/** Actions: emphasis is carried mostly by containment, the way solid, soft, outline and ghost buttons differ. */
export const ACTION_TREATMENTS: Readonly<Record<Emphasis, Treatment>> = Object.freeze({
  0: { sizeStep: 0, weightStep: 0, tone: 'muted', containment: 'none', positionPriority: 0 },
  1: { sizeStep: 0, weightStep: 0, tone: 'default', containment: 'none', positionPriority: 1 },
  2: { sizeStep: 0, weightStep: 0, tone: 'default', containment: 'outlined', positionPriority: 2 },
  3: { sizeStep: 0, weightStep: 1, tone: 'accent', containment: 'tinted', positionPriority: 3 },
  4: { sizeStep: 1, weightStep: 1, tone: 'accent', containment: 'filled', positionPriority: 4 },
})

export interface TreatmentOptions {
  /** A destructive action takes the `danger` tone whatever its emphasis. */
  readonly destructive?: boolean
  /** The largest size step allowed, from the grammar (`profile.hierarchy.maxSizeStep`). Dense grammars use 1. */
  readonly maxSizeStep?: number
}

/** A number that can be clamped: infinities can, `NaN` and anything that is not a number cannot. */
const isNumber = (value: unknown): value is number => typeof value === 'number' && !Number.isNaN(value)

/**
 * The treatment of one slot: `treatmentOf('information', 4)`.
 * Emphasis outside 0–4 is clamped (so is an infinity); something that is not a number counts as 0, and a
 * `maxSizeStep` that is not a number is ignored. The tables above are the whole truth.
 */
export function treatmentOf(kind: 'information' | 'action', emphasis: number, options: TreatmentOptions = {}): Treatment {
  const level = (isNumber(emphasis) ? Math.min(4, Math.max(0, Math.round(emphasis))) : 0) as Emphasis
  const base = kind === 'action' ? ACTION_TREATMENTS[level] : INFORMATION_TREATMENTS[level]
  const max = isNumber(options.maxSizeStep) ? options.maxSizeStep : 2
  return {
    ...base,
    sizeStep: Math.min(base.sizeStep, Math.max(-1, Math.min(2, Math.round(max)))) as SizeStep,
    tone: kind === 'action' && options.destructive === true ? 'danger' : base.tone,
  }
}
