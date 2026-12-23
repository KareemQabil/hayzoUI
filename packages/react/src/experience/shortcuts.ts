/**
 * Accelerators as real keys. A layout tree says what a shortcut is for (`confirm`) or which numbered slot it has; this
 * file is the keymap that turns it into keys, and the listener.
 *
 *   - No default uses Ctrl+Shift or Alt+Shift: Windows switches the typing direction and the keyboard language with
 *     them, so an Arabic operator presses them all day.
 *   - A letter is matched by what the key types when it types Latin, and by its position otherwise: Ctrl+K works with
 *     an Arabic layout, where that key types «ن».
 *   - Ctrl also accepts Command.
 */
import { useEffect, useRef, type RefObject } from 'react'
import type { Accelerator, ShortcutIntent } from '@hayzo/experience'
import { blockingLayerCount } from '../behavior/overlay/layers'

/** Keys of each intent, as `Ctrl+Enter`. Override any of them with the `shortcuts` prop; `null` turns one off. */
export const EXPERIENCE_SHORTCUTS: Readonly<Record<ShortcutIntent, string>> = {
  confirm: 'Ctrl+Enter',
  cancel: 'Alt+Backspace',
  search: 'Ctrl+K',
  new: 'Alt+N',
  save: 'Ctrl+S',
  delete: 'Alt+Delete',
  print: 'Ctrl+P',
  hold: 'F8',
  assign: 'F4',
  adjust: 'F7',
  export: 'Ctrl+E',
  refresh: 'Alt+R',
  open: 'Ctrl+O',
  help: 'F1',
}

/** Keys of the numbered slots, first slot first. A slot beyond the list has no key. */
export const EXPERIENCE_POSITION_KEYS: readonly string[] = ['F2', 'F9', 'F10', 'Shift+F2', 'Shift+F4', 'Shift+F7', 'Shift+F8', 'Shift+F9']

export type ExperienceShortcuts = Partial<Record<ShortcutIntent, string | null>>

export function shortcutOf(accelerator: Accelerator | null, overrides: ExperienceShortcuts = {}): string | null {
  if (accelerator === null) return null
  if (accelerator.kind === 'position') return EXPERIENCE_POSITION_KEYS[accelerator.index - 1] ?? null
  const own = overrides[accelerator.intent]
  return own === undefined ? EXPERIENCE_SHORTCUTS[accelerator.intent] : own
}

/** `Ctrl+Enter` as `aria-keyshortcuts` writes it. */
export const ariaShortcut = (shortcut: string): string => shortcut.replace(/^Ctrl\+/, 'Control+')

type KeyEvent = Pick<KeyboardEvent, 'key' | 'code' | 'ctrlKey' | 'metaKey' | 'altKey' | 'shiftKey'>

export function matchesShortcut(shortcut: string, event: KeyEvent): boolean {
  const parts = shortcut.split('+')
  const key = parts.pop() ?? ''
  if ((event.ctrlKey || event.metaKey) !== parts.includes('Ctrl') || event.altKey !== parts.includes('Alt') || event.shiftKey !== parts.includes('Shift')) return false
  if (/^[a-z]$/i.test(key)) {
    const typed = /^[a-z]$/i.test(event.key) ? event.key : event.code.replace(/^Key/, '')
    return typed.toUpperCase() === key.toUpperCase()
  }
  return event.key === key || (/^\d$/.test(key) && event.code === `Digit${key}`)
}

const EDITABLE = 'input, textarea, select, [contenteditable=""], [contenteditable="true"]'
/** Keys that write or edit in the field they are pressed in. Option+Backspace deletes a word on a Mac, Ctrl+Backspace on Windows. */
function belongsToField(shortcut: string, target: Element): boolean {
  const field = target.closest<HTMLElement>(EDITABLE)
  if (!field) return false
  if (/Backspace$|^Ctrl\+Delete$/.test(shortcut)) return ('value' in field ? String(field.value) : (field.textContent ?? '')) !== ''
  return !/Ctrl\+|Alt\+|^(?:Shift\+)?F\d/.test(shortcut)
}
/** Experiences on the page. With exactly one, its shortcuts also work while nothing has focus. */
const mounted = new Set<object>()

/**
 * Runs `run(id)` when a shortcut is pressed inside `root`, or while nothing has focus and this is the only experience
 * on the page. Never while an overlay is open: a question that waits for an answer must not be paid over. A tooltip
 * asks nothing, and is on screen exactly when the button with the shortcut has the focus, so it does not count.
 */
export function useExperienceShortcuts(root: RefObject<HTMLElement | null>, bindings: ReadonlyMap<string, string>, run: (id: string) => void): void {
  const latest = useRef({ bindings, run })
  useEffect(() => void (latest.current = { bindings, run }))
  useEffect(() => {
    const token = {}
    mounted.add(token)
    const onKeyDown = (event: KeyboardEvent) => {
      const target = event.target as Element | null
      if (event.isComposing || blockingLayerCount() > 0 || !target) return
      if (!(root.current?.contains(target) ?? false) && !(target === document.body && mounted.size === 1)) return
      for (const [shortcut, id] of latest.current.bindings) {
        if (!matchesShortcut(shortcut, event)) continue
        if (belongsToField(shortcut, target)) return
        // Ours even when the action is unavailable: Ctrl+P must not open the browser's print dialog now and then.
        event.preventDefault()
        event.stopPropagation()
        if (!event.repeat) latest.current.run(id)
        return
      }
    }
    // Capture: the exact combination belongs to the task before the focused field sees it.
    document.addEventListener('keydown', onKeyDown, true)
    return () => {
      mounted.delete(token)
      document.removeEventListener('keydown', onKeyDown, true)
    }
  }, [root])
}
