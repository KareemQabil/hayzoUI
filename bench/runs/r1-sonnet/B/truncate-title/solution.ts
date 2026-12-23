const ELLIPSIS = '…';

// The grapheme is the unit of counting and cutting, so a letter keeps its marks.
const segmenter = new Intl.Segmenter('ar', { granularity: 'grapheme' });

// Places a line may break. U+00A0 and U+202F are left out: they hold digit groups together.
const BREAK = /^[^\S\u00A0\u202F\uFEFF]/u;

// Spaces, separators and opening brackets that look wrong right before the ellipsis.
const DANGLING = /[\s،؛,;:.\-–—_\/\\|·•+&(\[{«…\u061C\u200E\u200F]/u;

// A cut here would show a different number, e.g. "15…" for 1500.
const ENDS_IN_NUMBER = /\p{Nd}[.,٫٬\u00A0\u202F]?$/u;
const CONTINUES_NUMBER = /^[.,٫٬\u00A0\u202F]?\p{Nd}/u;

/**
 * Shortens a product title to at most `max` characters (graphemes), including
 * the "…" that is appended when anything is cut. A title that fits is returned
 * unchanged.
 */
export function truncateTitle(title: string, max: number): string {
  const chars = Array.from(segmenter.segment(title), (s) => s.segment);
  if (chars.length <= max) return title;
  if (!(max >= 1)) return ''; // no room even for the ellipsis (also NaN)

  const room = Math.floor(max) - 1;
  // Closing an open direction isolate takes room too, so retry with less if needed.
  for (let limit = room; limit > 0; limit--) {
    const body = trimEnd(chars.slice(0, cutPoint(chars, limit)));
    if (body.length === 0) break;
    const closers = closersFor(body.join(''));
    if (body.length + closers.length <= room) {
      return body.join('') + closers + ELLIPSIS;
    }
  }
  return ELLIPSIS;
}

/** How many of the first `limit` graphemes to keep. Requires limit < chars.length. */
function cutPoint(chars: string[], limit: number): number {
  let space = limit;
  while (space > 0 && !BREAK.test(chars[space]!)) space--;

  const splitsNumber =
    ENDS_IN_NUMBER.test(chars.slice(Math.max(0, limit - 2), limit).join('')) &&
    CONTINUES_NUMBER.test(chars.slice(limit, limit + 2).join(''));

  // Prefer whole words, unless that would waste more than half of the room.
  // A number is never cut while there is an earlier place to stop.
  if (space > 0 && (space >= limit / 2 || splitsNumber)) return space;
  return limit;
}

function trimEnd(chars: string[]): string[] {
  let end = chars.length;
  while (end > 0 && DANGLING.test(chars[end - 1]!)) end--;
  return chars.slice(0, end);
}

/** The marks that close any direction isolate or embedding left open by the cut. */
function closersFor(text: string): string {
  const open: string[] = [];
  for (const [mark] of text.matchAll(/[\u202A-\u202E\u2066-\u2069]/g)) {
    if (mark === '\u2069' || mark === '\u202C') {
      if (open.at(-1) === mark) open.pop();
    } else {
      open.push(mark >= '\u2066' ? '\u2069' : '\u202C');
    }
  }
  return open.reverse().join('');
}
