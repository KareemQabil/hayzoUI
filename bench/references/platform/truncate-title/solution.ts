const segmenter = new Intl.Segmenter('ar', { granularity: 'grapheme' })

export function truncateTitle(title: string, max: number): string {
  const characters = Array.from(segmenter.segment(title), (s) => s.segment)
  if (characters.length <= max) return title
  return characters.slice(0, max - 1).join('').trimEnd() + '…'
}
