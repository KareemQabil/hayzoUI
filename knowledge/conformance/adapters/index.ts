import type { Adapter } from '../types'
import { adapter as amounts } from './amounts'
import { adapter as amountsHarvested } from './amounts-harvested'
import { adapter as dates } from './dates'
import { adapter as formattingHarvested } from './formatting-harvested'
import { adapter as mixedDirection } from './mixed-direction'
import { adapter as mixedTextRunsHarvested } from './mixed-text-runs-harvested'
import { adapter as names } from './names'
import { adapter as numeralsInCopy } from './numerals-in-copy'
import { adapter as phoneInputs } from './phone-inputs'
import { adapter as phonesHarvested } from './phones-harvested'
import { adapter as pluralAgreement } from './plural-agreement'
import { adapter as propertiesHarvested } from './properties-harvested'
import { adapter as searchHarvested } from './search-harvested'
import { adapter as searchPairs } from './search-pairs'
import { adapter as tableHarvested } from './table-harvested'
import { adapter as textStress } from './text-stress'
import { adapter as unicodeBidiConformance } from './unicode-bidi-conformance'

/**
 * One entry per fixture set of the corpus, keyed by set id. A set without an entry fails the runner (KN-21): a
 * new fixture set cannot be dropped by forgetting it.
 */
export const ADAPTERS: Record<string, Adapter> = Object.fromEntries(
  [
    amounts,
    amountsHarvested,
    dates,
    formattingHarvested,
    mixedDirection,
    mixedTextRunsHarvested,
    names,
    numeralsInCopy,
    phoneInputs,
    phonesHarvested,
    pluralAgreement,
    propertiesHarvested,
    searchHarvested,
    searchPairs,
    tableHarvested,
    textStress,
    unicodeBidiConformance,
  ].map((adapter) => [adapter.set, adapter]),
)
