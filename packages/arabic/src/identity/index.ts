/**
 * @hayzo/arabic/identity: is this customer already in the list? (IDN)
 *
 *   import { compareIdentity } from '@hayzo/arabic/identity'
 *   compareIdentity({ name: 'محمد عبدالله', phones: '01012345678' }, { name: 'Mohamed Abdallah', phones: '+20 10 12345678' }).verdict // 'same'
 *
 * Rules and weights are data (rules.ts, lexicon.ts). A verdict is a suggestion with its evidence, never proof of
 * identity, and merging is always a person's decision. Everything runs where it is called: no network, no storage.
 */
export { compareIdentity } from './compare'
export type { AppliedLimit, IdentityComparison, IdentityOptions, IdentityRecord } from './compare'
export type { EvidenceStrength, IdentityEvidence, IdentityField } from './evidence'
export { createIdentityIndex, findDuplicates, findSimilar } from './find'
export type { DuplicateGroup, DuplicateLink, DuplicateReport, FindDuplicatesOptions, FindSimilarOptions, IdentityIndex, SeparatedLink, SimilarRecord } from './find'
export { latinLattice } from './lattice'
export type { LatinLattice, LatinReading, LatticeEdge } from './lattice'
export { suggestMerge } from './merge'
export type { MergeField, MergeStatus, MergeSuggestion, MergeValue } from './merge'
export { FIELD_POINTS, NAME_RELATION_POINTS, PART_FACTOR, PART_POINTS, THRESHOLDS, VERDICT_LIMITS } from './rules'
export type { IdentityFlag, IdentityVerdict, NameRelation, VerdictLimit } from './rules'
