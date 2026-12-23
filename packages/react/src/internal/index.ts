/**
 * @hayzo/react/internal — shared building blocks for component authors inside this package.
 * Not part of the public API of @hayzo/react: names here may change between versions without notice.
 */
export { VisuallyHidden, visuallyHiddenStyle } from './visually-hidden'
export { MixedText, type MixedTextProps } from './mixed-text'
export { displayNumerals, isArabicLocale, labelLanguage, listSeparator, pickLabels, type LabelLanguage } from './locale'
export { composeEventHandlers, mergeProps, mergeRefs, useMergedRefs, type RootDomProps } from './props'
export { ScopedPortal, useScopeSnapshot, type ExperienceScopeSnapshot, type ScopedPortalProps } from '../platform/portal'
