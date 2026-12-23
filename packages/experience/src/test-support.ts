/** Helpers shared by the tests of this package. Not exported from the package. */
import {
  DENSITIES,
  DIRECTIONS,
  EXPERTISES,
  INPUT_MODALITIES,
  VIEWPORTS,
  findSlot,
  regionsOf,
  type ActionSlot,
  type ExperienceTree,
  type InformationSlot,
  type RegionNode,
  type Situation,
} from './grammar'

/** Readonly removed at every depth; a mapped type keeps tuples as tuples. */
type Mutable<T> = T extends object ? { -readonly [K in keyof T]: Mutable<T[K]> } : T

/** A detached, writable copy: trees and tasks are frozen, tests that break a rule on purpose edit a copy. */
export function editable<T>(value: T): Mutable<T> {
  return JSON.parse(JSON.stringify(value)) as Mutable<T>
}

export function infoSlot(tree: ExperienceTree, id: string): Mutable<InformationSlot> {
  const placed = findSlot(tree, { type: 'information', id })
  if (!placed || placed.slot.type !== 'information') throw new Error(`no information slot ${id}`)
  return placed.slot as Mutable<InformationSlot>
}

export function actSlot(tree: ExperienceTree, id: string): Mutable<ActionSlot> {
  const placed = findSlot(tree, { type: 'action', id })
  if (!placed || placed.slot.type !== 'action') throw new Error(`no action slot ${id}`)
  return placed.slot as Mutable<ActionSlot>
}

export function region(tree: ExperienceTree, id: string): Mutable<RegionNode> {
  const found = regionsOf(tree).find((r) => r.id === id)
  if (!found) throw new Error(`no region ${id}`)
  return found as Mutable<RegionNode>
}

export const regionOfSlot = (tree: ExperienceTree, type: 'information' | 'action', id: string): string => findSlot(tree, { type, id })?.region.id ?? 'not placed'

/** Every situation: 3 densities × 5 modalities × 3 viewports × 2 directions × 3 expertise levels = 270. */
export const ALL_SITUATIONS: readonly Situation[] = DENSITIES.flatMap((density) =>
  INPUT_MODALITIES.flatMap((inputModality) => VIEWPORTS.flatMap((viewport) => DIRECTIONS.flatMap((direction) => EXPERTISES.map((expertise) => ({ density, inputModality, viewport, direction, expertise }))))),
)

export const ARABIC_LETTER = /[\u0621-\u064A]/
