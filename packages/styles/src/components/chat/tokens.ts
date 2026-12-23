/**
 * S2 component tokens of the chat family (MarkdownMessage, StreamingText, ChatMessage, ChatThread, PromptInput). Pure
 * aliases of semantic tokens. Names that follow the context say so (`gap`, `padding`, `…size`); the others follow the
 * visual system, the brand or the appearance.
 */
import type { TokenDefinition, TokenLayer } from '@hayzo/tokens'

const alias = (path: string, type: TokenDefinition['type'], target: string): TokenDefinition => ({ path: `component.chat.${path}`, type, value: { $ref: target }, overridableBy: [] }) as TokenDefinition

export const layer: TokenLayer = {
  id: 'hz-components-chat',
  type: 'component',
  tokens: [
    alias('font-family', 'font-family', 'typography.family.ui'),
    alias('font-size', 'dimension', 'control.font-size'),
    alias('heading-size', 'dimension', 'control.title-size'),
    alias('help-size', 'dimension', 'control.help-size'),
    alias('weight.medium', 'font-weight', 'typography.weight.label'),
    alias('weight.strong', 'font-weight', 'typography.weight.action'),
    alias('gap', 'dimension', 'control.gap'),
    alias('stack-gap', 'dimension', 'control.stack-gap'),
    alias('padding', 'dimension', 'control.padding-inline'),
    alias('avatar-size', 'dimension', 'control.height.sm'),
    alias('color.text', 'color', 'color.text.primary'),
    alias('color.muted', 'color', 'color.text.secondary'),
    alias('color.link', 'color', 'color.action.primary'),
    alias('color.link-hover', 'color', 'color.action.primary-hover'),
    alias('color.error', 'color', 'color.status.danger'),
    alias('color.line', 'color', 'color.border.default'),
    alias('color.line-strong', 'color', 'color.border.strong'),
    alias('color.surface', 'color', 'color.surface.raised'),
    alias('color.fill', 'color', 'color.surface.sunken'),
    alias('avatar.background', 'color', 'color.action.primary-soft'),
    alias('avatar.color', 'color', 'color.text.primary'),
    alias('border-width', 'dimension', 'shape.border.width'),
    alias('radius', 'dimension', 'shape.radius.control'),
    alias('radius-small', 'dimension', 'shape.radius.indicator'),
    alias('focus.color', 'color', 'color.focus.ring'),
    alias('focus.width', 'dimension', 'shape.focus.width'),
    alias('focus.offset', 'dimension', 'shape.focus.offset'),
    alias('input.background', 'color', 'color.field.surface'),
    alias('input.background-disabled', 'color', 'color.surface.sunken'),
    alias('input.border-color', 'color', 'color.field.border'),
    alias('input.border-color-hover', 'color', 'color.text.secondary'),
    alias('input.border-color-invalid', 'color', 'color.status.danger'),
    alias('input.border-width-inline', 'dimension', 'shape.field.border-inline'),
    alias('input.border-width-block-start', 'dimension', 'shape.field.border-block-start'),
    alias('input.border-width-block-end', 'dimension', 'shape.field.border-block-end'),
    alias('input.radius', 'dimension', 'shape.radius.field'),
    alias('input.field-padding', 'dimension', 'shape.field.inset'),
    alias('input.placeholder', 'color', 'color.text.placeholder'),
    alias('disabled-opacity', 'opacity', 'opacity.disabled'),
  ],
}
