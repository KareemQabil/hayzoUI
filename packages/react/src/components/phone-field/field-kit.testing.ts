/**
 * Test-only helpers of the contact-fields family: edits the way a browser delivers them (the DOM changes first, then an
 * InputEvent says how), and the checks on a recipe that are the same for the five components.
 */
import { act } from '@testing-library/react'
import { expect } from 'vitest'
import { checkContrast, type ContrastPair } from '@hayzo/styles'
import { safeLineHeight } from '@hayzo/styles/typography'
import type { TokenLayer } from '@hayzo/tokens'
import { resolveWithComponentLayer } from '../../testing'

type Control = HTMLInputElement | HTMLTextAreaElement

const setValue = (el: Control, value: string) => {
  const proto = el instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype
  Object.getOwnPropertyDescriptor(proto, 'value')!.set!.call(el, value)
}

/** One edit: replaces the selection with `text`, as `inputType` would, and tells React about it. */
export function edit(el: Control, text: string, { inputType = 'insertText', data = text, isComposing = false }: { inputType?: string; data?: string | null; isComposing?: boolean } = {}): void {
  const start = el.selectionStart ?? el.value.length
  const end = el.selectionEnd ?? start
  act(() => {
    setValue(el, el.value.slice(0, start) + text + el.value.slice(end))
    el.setSelectionRange(start + text.length, start + text.length)
    el.dispatchEvent(new InputEvent('input', { bubbles: true, inputType, data, isComposing }))
  })
}
/** Types one character at a time at the caret. */
export const type = (el: Control, text: string): void => {
  if (el.ownerDocument.activeElement !== el) act(() => el.focus())
  for (const char of text) edit(el, char)
}
export const pasteText = (el: Control, text: string): void => {
  if (el.ownerDocument.activeElement !== el) act(() => el.focus())
  edit(el, text, { inputType: 'insertFromPaste', data: null })
}
/** Backspace or Delete with a collapsed caret. */
export function erase(el: Control, direction: 'Backward' | 'Forward' = 'Backward'): void {
  const at = el.selectionStart!
  el.setSelectionRange(direction === 'Backward' ? at - 1 : at, direction === 'Backward' ? at : at + 1)
  edit(el, '', { inputType: `deleteContent${direction}`, data: null })
}
export const caretTo = (el: Control, at: number): void => act(() => el.setSelectionRange(at, at))
export const described = (el: Element): string[] => (el.getAttribute('aria-describedby') ?? '').split(' ').filter(Boolean).map((id) => el.ownerDocument.getElementById(id)?.textContent ?? `(missing #${id})`)

/** What the recipe of a field paints on what, for the contrast gate. The lead registers the same list. */
export function fieldPairs(name: string, extra: readonly ContrastPair[] = []): ContrastPair[] {
  const page = ['color.surface.canvas', 'color.surface.raised']
  const k = `component.${name}`
  const text = (foreground: string, backgrounds: string[]): ContrastPair => ({ use: 'text', foreground: `${k}.${foreground}`, backgrounds })
  const ui = (foreground: string): ContrastPair => ({ use: 'ui', foreground: `${k}.${foreground}`, backgrounds: page })
  return [
    text('foreground', [`${k}.background`, `${k}.background-disabled`]),
    ...['label.color', 'help.color', 'error.color'].map((token) => text(token, page)),
    ...['border-color', 'border-color-hover', 'border-color-invalid', 'focus.color'].map(ui),
    ...extra,
  ]
}

/** Every pair passes in every selection, light and dark. Returns how many boundaries are absent by design (Soft). */
export function expectContrast(layer: TokenLayer, pairs: readonly ContrastPair[]): void {
  for (const { variables, selection } of resolveWithComponentLayer(layer)) {
    const report = checkContrast(variables, 'minimum', pairs)
    expect(report.failures, JSON.stringify(selection)).toEqual([])
    expect(report.uncomputable, JSON.stringify(selection)).toEqual([])
    expect(report.checked, JSON.stringify(selection)).toBeGreaterThan(8)
    for (const absent of report.absent) expect([absent.foreground, selection.visual]).toEqual([expect.stringMatching(/\.border-color$/), 'soft'])
  }
}

const FONTS = ['IBM Plex Sans Arabic', 'Noto Naskh Arabic', 'Readex Pro']
/**
 * The recipe never cuts Arabic on the block axis: lines of labels, messages and paragraphs keep the distance the three
 * shipped fonts need, and nothing hides block overflow.
 */
export function expectRoomForArabic(recipe: string, { typedParagraphs = false } = {}): void {
  const heights = [...recipe.matchAll(/line-height:\s*([\d.]+)/g)].map((m) => Number(m[1]))
  expect(heights.length).toBeGreaterThan(2)
  const least = Math.max(...FONTS.map((font) => safeLineHeight(font, { lines: 'multi' })))
  expect(Math.min(...heights)).toBeGreaterThanOrEqual(least)
  if (typedParagraphs) expect(Math.max(...heights)).toBeGreaterThanOrEqual(Math.max(...FONTS.map((font) => safeLineHeight(font, { lines: 'multi', tashkeel: 'sparse' }))))
  expect(recipe).not.toMatch(/overflow:\s*(hidden|clip)|overflow-(y|block):\s*(hidden|clip)|letter-spacing/)
}
