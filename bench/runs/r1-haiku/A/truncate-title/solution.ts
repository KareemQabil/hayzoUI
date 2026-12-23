const ELLIPSIS = '…';

type SegmenterCtor = new (
  locales?: string,
  options?: { granularity: 'grapheme' },
) => { segment(input: string): Iterable<{ segment: string }> };

const Segmenter = (Intl as unknown as { Segmenter?: SegmenterCtor }).Segmenter;
const graphemes = Segmenter ? new Segmenter(undefined, { granularity: 'grapheme' }) : undefined;

/**
 * Splits text into user-perceived characters (grapheme clusters), so that an
 * Arabic letter is never separated from its harakat and an emoji is never cut
 * in half. Falls back to code points where Intl.Segmenter is unavailable.
 */
function toCharacters(text: string): string[] {
  if (graphemes) {
    return Array.from(graphemes.segment(text), (part) => part.segment);
  }
  return Array.from(text);
}

/**
 * Shortens a product title to at most `max` characters. The ellipsis "…" counts
 * toward the limit and is appended only when something was cut. A title that
 * already fits is returned unchanged.
 */
export function truncateTitle(title: string, max: number): string {
  // NaN and negative limits leave no room for anything; fractions round down.
  const limit = Number.isNaN(max) ? 0 : Math.max(0, Math.floor(max));
  const chars = toCharacters(title);

  if (chars.length <= limit) {
    return title;
  }
  if (limit === 0) {
    return '';
  }

  // Keep limit - 1 characters so the ellipsis fits in the budget, and drop
  // trailing whitespace so the cut does not read as "word …".
  const kept = chars.slice(0, limit - 1).join('').trimEnd();
  return kept + ELLIPSIS;
}
