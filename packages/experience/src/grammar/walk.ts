/** Read-only helpers over a layout tree. */
import type { ActionSlot, Direction, ExperienceTree, InformationSlot, LayoutNode, RegionNode, Slot, SlotRef } from './types'

/** Persistent regions in reading order: stacks top to bottom, splits from the logical start to the logical end. */
export function persistentRegions(tree: ExperienceTree): RegionNode[] {
  const out: RegionNode[] = []
  const visit = (node: LayoutNode): void => {
    if (node.type === 'region') out.push(node)
    else if (node.type === 'stack') node.children.forEach(visit)
    else {
      visit(node.start)
      visit(node.end)
    }
  }
  visit(tree.root)
  return out
}

/** Every region: the persistent ones in reading order, then the on-demand ones. */
export function regionsOf(tree: ExperienceTree): RegionNode[] {
  return [...persistentRegions(tree), ...tree.onDemand]
}

export interface PlacedSlot<S extends Slot = Slot> {
  readonly slot: S
  readonly region: RegionNode
  /** Position of the slot inside its region. */
  readonly index: number
}

/** Every slot with its region, in reading order. */
export function slotsOf(tree: ExperienceTree): PlacedSlot[] {
  return regionsOf(tree).flatMap((region) => region.slots.map((slot, index) => ({ slot, region, index })))
}

export function informationSlots(tree: ExperienceTree): PlacedSlot<InformationSlot>[] {
  return slotsOf(tree).filter((placed): placed is PlacedSlot<InformationSlot> => placed.slot.type === 'information')
}

export function actionSlots(tree: ExperienceTree): PlacedSlot<ActionSlot>[] {
  return slotsOf(tree).filter((placed): placed is PlacedSlot<ActionSlot> => placed.slot.type === 'action')
}

/** The slot a reference points at, or null. */
export function findSlot(tree: ExperienceTree, ref: SlotRef): PlacedSlot<InformationSlot | ActionSlot> | null {
  for (const placed of slotsOf(tree)) {
    const { slot } = placed
    if (ref.type === 'information' && slot.type === 'information' && slot.item === ref.id) return placed as PlacedSlot<InformationSlot>
    if (ref.type === 'action' && slot.type === 'action' && slot.action === ref.id) return placed as PlacedSlot<ActionSlot>
  }
  return null
}

/** In view: a persistent region and reach `always`. */
export function isInView(placed: PlacedSlot<InformationSlot | ActionSlot>): boolean {
  return placed.region.presence === 'persistent' && placed.slot.reach === 'always'
}

/**
 * The physical side of a logical one. The tree never contains the answer; a renderer asks at the last moment
 * (and normally does not need to: CSS logical properties already do this).
 */
export function physicalSide(side: 'start' | 'end', direction: Direction): 'left' | 'right' {
  return (side === 'start') === (direction === 'ltr') ? 'left' : 'right'
}
