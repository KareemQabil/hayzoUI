/** A message as it is read aloud once it is complete: words without markup, a code block by its name. Pure. */
import { truncate } from '@hayzo/arabic/text'
import { inlineNodes, plainInline } from './inline'
import type { ChatLabels } from './labels'
import type { MessageBlock } from './message-model'

/** Letters read out. A long answer is announced by its beginning; the rest is there to be read. */
const SPOKEN_LIMIT = 400

const words = (source: string): string => plainInline(inlineNodes(source)).replace(/\s+/g, ' ').trim()

export function spokenText(blocks: readonly MessageBlock[], labels: Pick<ChatLabels, 'code' | 'table'>): string {
  const parts = blocks.map((block) => {
    switch (block.kind) {
      case 'code':
        return labels.code
      case 'rule':
        return ''
      case 'table':
        return `${labels.table}: ${(block.rows?.[0] ?? []).map((cell) => words(cell.text)).join('، ')}`
      case 'list':
        return (block.items ?? []).map((item) => words(item.text.split(/\n\s*(?:```|~~~)/)[0]!)).join('\n')
      case 'heading':
        return words(block.source.replace(/^#+[ \t]*/, ''))
      case 'quote':
        return words(block.source.replace(/^[ \t]*(?:>[ \t]?)+/gm, ''))
      default:
        return words(block.source)
    }
  })
  return truncate(parts.filter(Boolean).join('\n'), SPOKEN_LIMIT, { boundary: 'word' })
}
