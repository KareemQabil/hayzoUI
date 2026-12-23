/** S2 component tokens of the button and the panel that DatePicker and DateRangePicker share. Pure aliases. */
import type { TokenDefinition, TokenLayer } from '@hayzo/tokens'

const alias = (path: string, type: TokenDefinition['type'], target: string) => ({ path: `component.date-picker.${path}`, type, value: { $ref: target }, overridableBy: [] }) as TokenDefinition

export const layer: TokenLayer = {
  id: 'hz-components-date-picker',
  type: 'component',
  tokens: [
    alias('trigger-size', 'dimension', 'control.height.sm'),
    alias('icon-size', 'dimension', 'control.indicator-size'),
    alias('target-min', 'dimension', 'control.target-min'),
    alias('gap', 'dimension', 'control.gap'),
    alias('radius', 'dimension', 'shape.radius.control'),
    alias('foreground', 'color', 'color.text.secondary'),
    alias('foreground-hover', 'color', 'color.text.primary'),
    alias('focus-color', 'color', 'color.focus.ring'),
    alias('focus-width', 'dimension', 'shape.focus.width'),
    alias('panel-background', 'color', 'color.surface.raised'),
    alias('panel-padding', 'dimension', 'control.overlay-padding'),
    alias('separator-color', 'color', 'color.border.default'),
    alias('separator-width', 'dimension', 'shape.border.width'),
    alias('disabled-opacity', 'opacity', 'opacity.disabled'),
  ],
}
