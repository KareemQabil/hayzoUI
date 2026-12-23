/**
 * Where the keys are. Pure.
 *
 * The keypad is never mirrored. Numbers are written from left to right in Arabic too, and the phone and calculator
 * people learned put 1 (or 7) at the left; swapping the columns in RTL would move every key an operator's fingers
 * already know. Only the digits drawn on the keys follow the scope. The arrow keys follow the picture: Right goes to
 * the key on the right in both directions.
 */
import { gridKeyAction, keyInputFromEvent } from '@hayzo/headless/keyboard'

export type KeypadLayout = 'phone' | 'calculator'
export type KeypadDigit = '0' | '1' | '2' | '3' | '4' | '5' | '6' | '7' | '8' | '9'
export type KeypadKeyId = KeypadDigit | 'decimal' | 'backspace' | 'clear' | `quick-${number}`

const COLUMNS = 4

const DIGIT_ROWS: Readonly<Record<KeypadLayout, readonly (readonly KeypadDigit[])[]>> = {
  phone: [['1', '2', '3'], ['4', '5', '6'], ['7', '8', '9']],
  calculator: [['7', '8', '9'], ['4', '5', '6'], ['1', '2', '3']],
}

/** Every cell of the grid holds the key that covers it; a key two cells wide or tall appears twice. */
export function keypadMatrix(layout: KeypadLayout, hasDecimal: boolean, quickCount: number): KeypadKeyId[][] {
  const quick: KeypadKeyId[][] = []
  for (let from = 0; from < quickCount; from += COLUMNS) {
    // A short last row is completed with its own last key, so moving down from the missing cells still lands somewhere.
    quick.push(Array.from({ length: COLUMNS }, (_, i): KeypadKeyId => `quick-${Math.min(from + i, quickCount - 1)}`))
  }
  const [a, b, c] = DIGIT_ROWS[layout] as [readonly KeypadDigit[], readonly KeypadDigit[], readonly KeypadDigit[]]
  return [...quick, [...a, 'backspace'], [...b, 'backspace'], [...c, 'clear'], ['0', '0', hasDecimal ? 'decimal' : '0', 'clear']]
}

interface Cell {
  row: number
  col: number
}
export interface KeypadMove {
  key: KeypadKeyId
  cell: Cell
}

/** The key an arrow, Home, End, PageUp or PageDown leads to; null when the event is not a move. */
export function keypadMove(matrix: readonly KeypadKeyId[][], from: KeypadKeyId, at: Cell | null, event: { key: string; shiftKey?: boolean; ctrlKey?: boolean; metaKey?: boolean; altKey?: boolean }): KeypadMove | null {
  const input = keyInputFromEvent(event)
  const row = matrix.findIndex((cells) => cells.includes(from))
  if (row < 0) return null
  // The cell last moved to, while it still belongs to this key: up and down through a wide key keep their column.
  let pos: Cell = at && matrix[at.row]?.[at.col] === from ? at : { row, col: (matrix[row] as KeypadKeyId[]).indexOf(from) }
  for (;;) {
    const next = gridKeyAction(input, { dir: 'ltr', rows: matrix.length, cols: COLUMNS, pos, pageSize: matrix.length })
    if (!next) return null
    const key = (matrix[next.row] as KeypadKeyId[])[next.col] as KeypadKeyId
    const still = next.row === pos.row && next.col === pos.col
    if (key !== from || still) return { key, cell: next }
    pos = next
    if (!input.key.startsWith('Arrow')) return { key, cell: next }
  }
}

/** What a physical key types while the focus is on the keypad: digits of the three systems, both decimal marks. */
export function keypadTyped(key: string, hasDecimal: boolean): KeypadKeyId | null {
  if (key === 'Backspace') return 'backspace'
  if (key === 'Delete') return 'clear'
  if (key === '.' || key === '٫') return hasDecimal ? 'decimal' : null
  const cp = key.length === 1 ? key.charCodeAt(0) : 0
  const digit = cp >= 0x30 && cp <= 0x39 ? cp - 0x30 : cp >= 0x0660 && cp <= 0x0669 ? cp - 0x0660 : cp >= 0x06f0 && cp <= 0x06f9 ? cp - 0x06f0 : -1
  return digit < 0 ? null : (String(digit) as KeypadDigit)
}
