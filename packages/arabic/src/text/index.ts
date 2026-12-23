// @hayzo/arabic/text — mixed-direction content: direction from content (also while it streams), Markdown blocks
// with a direction each, grapheme-safe truncation, tatweel. Pure: no React, no DOM, no timers.
export { detectDirection, dirAttribute, firstStrongDirection, strongDirection } from './direction'
export type { DetectDirectionOptions, DirectionStrategy, TextDirection } from './direction'
export { createStreamDirection, segmentMarkdownBlocks } from './markdown'
export type {
  BlockKind,
  DirAttribute,
  DirectionFallback,
  MarkdownBlock,
  MarkdownListItem,
  MarkdownSpan,
  SegmentOptions,
  StreamBlock,
  StreamDirection,
  StreamDirectionOptions,
  StreamDirectionState,
  StreamedDirection,
  StreamListItem,
  StreamSpan,
} from './markdown'
export { fallbackGraphemes, graphemeLength, graphemes, truncate } from './grapheme'
export type { TruncateOptions } from './grapheme'
export { insertKashida, kashidaPoints, stripTatweel, TATWEEL } from './kashida'
export type { KashidaPoint, StripTatweelOptions } from './kashida'
export { TextError } from './errors'
export type { BilingualText, TextErrorCode } from './errors'
