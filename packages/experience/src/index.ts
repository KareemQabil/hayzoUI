/**
 * @hayzo/experience — experience as data: describe a task, compose it with a grammar, check it, explain it.
 *
 *   import { compose, checkExperience, posCheckout } from '@hayzo/experience'
 *   const tree = compose(posCheckout)
 *   checkExperience(posCheckout, tree) // []
 */
export { ExperienceError, type Bilingual, type ExperienceErrorCode, type Explained, type Issue } from './errors'
export * from './task'
export * from './rules'
export * from './grammar'
export * from './hierarchy'
export * from './check'
export * from './explain'
export * from './tasks'
