/**
 * @hayzo/headless/fit — wording that adapts to the space instead of being cut.
 *
 * Authors write a label from full to shortest; the engine picks the fullest wording that fits, keeps siblings at the
 * same level, says what was lost, and says «does not fit» instead of clipping. See README.md.
 */
export { FitError, type FitErrorCode } from './errors'
export { FONT_SCALE, columns, estimator, type EstimatedFont, type EstimatorOptions, type Measure } from './measure'
export {
  cutVariants,
  moneyVariants,
  negationsIn,
  numberVariants,
  numbersIn,
  reviewVariants,
  type CutOptions,
  type FitVariant,
  type MoneyVariantOptions,
  type NumberVariantOptions,
  type RefusalReason,
  type RefusedVariant,
  type UsableVariant,
} from './variants'
export {
  fitGroup,
  fitText,
  type FitGroupOptions,
  type FitItem,
  type FitLoss,
  type FitMemory,
  type FitOptions,
  type FitTextOptions,
  type FittedItem,
  type FittedText,
  type GroupFit,
  type RefusedItemVariant,
  type TextFit,
} from './fit'
