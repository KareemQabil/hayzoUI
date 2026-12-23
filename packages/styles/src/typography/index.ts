/**
 * @hayzo/styles/typography — Arabic typography derived from each font's measured metrics.
 *
 *   import { safeLineHeight } from '@hayzo/styles/typography'
 *   safeLineHeight('Cairo') // 1.7
 *
 * Pure TypeScript: no DOM, no dependencies beyond the token types. Every number comes from the generated table
 * (`../generated/font-metrics.ts`, compiled from the research corpus by `knowledge/compile/fonts.mjs`) and was
 * read from font files, not from rendered pixels. See README.md for the formulas and their limits.
 */
export {
  FONT_METRICS,
  FONT_METRICS_CORPUS_COMMIT,
  LATIN_REFERENCE_FACES,
  type CorpusBound,
  type DigitWidth,
  type FontCategory,
  type FontConfidence,
  type FontLimit,
  type FontMetrics,
  type InkExtent,
  type LatinFaceMetrics,
  type VerticalMetricSet,
} from '../generated/font-metrics'
export { TypographyError, type BilingualText, type TypographyErrorCode } from './errors'
export { findFont, findLatinFace, fontFromStack, fontKey, listFonts, requireFont, type FaceMetrics, type FontRef, type LineMetrics, type ListFontsFilter } from './metrics'
export {
  blockEdgeOverflow,
  controlClipReport,
  controlClipping,
  controlHeightFor,
  latinLeadingFor,
  leadingFor,
  lineHeightBounds,
  safeLineHeight,
  tashkeelLevel,
  type BlockEdgeOverflow,
  type BlockEdgeOverflowOptions,
  type ControlClipRow,
  type ControlClipping,
  type ControlClippingInput,
  type ControlHeightOptions,
  type ControlPreset,
  type LatinLeading,
  type Leading,
  type LineHeightBounds,
  type SafeLineHeightOptions,
  type TashkeelLevel,
  type TashkeelOption,
} from './line-height'
export {
  LATIN_FULL_RANGE,
  LATIN_LETTERS_RANGE,
  cssPercent,
  fontFaceFallbackCss,
  pairFonts,
  usableXHeightEm,
  type FontFaceFallbackOptions,
  type FontPairing,
  type MetricOverrides,
  type OpticalBasis,
  type PairFontsOptions,
} from './pairing'
export { TYPOGRAPHY_GUIDANCE, numeralsFor, type GuidanceEvidence, type NumeralSupport, type TypographyGuidance } from './guidance'
export {
  DEFAULT_TYPOGRAPHY_FAMILY,
  TYPOGRAPHY_TOKEN_BASIS,
  headingScale,
  typographyContextOverrides,
  typographyProposalLayer,
  typographyTokenLayer,
  typographyVisualSystemOverrides,
  type HeadingScale,
  type TokenBasis,
} from './token-proposal'
export {
  detectScript,
  detectTashkeel,
  typographyChecks,
  type CssDeclarations,
  type TextScript,
  type TypographyCheckContext,
  type TypographyFinding,
  type TypographyFindingCode,
} from './checks'
