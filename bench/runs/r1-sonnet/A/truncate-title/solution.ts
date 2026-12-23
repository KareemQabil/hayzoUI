const ELLIPSIS = '…'

// الحرف هنا هو ما يراه القارئ (grapheme): التشكيل لا يُعدّ وحده ولا يُفصل عن حرفه،
// ولا تنكسر الرموز التعبيرية المركّبة.
const segmenter = new Intl.Segmenter('ar', { granularity: 'grapheme' })

// المسافة غير القاطعة (U+00A0 و U+202F) لا تُعدّ موضع قص.
const BREAKING_SPACE = /^[^\S\u00A0\u202F]/u

// ما لا يحسن أن تأتي «…» بعده: فراغ، فواصل، شرطات، أقواس مفتوحة، تطويل.
const DANGLING_END = /^(?:\s|[،؛,;:.…\-–—_\/\\|(\[{«“‘ـ&+·•])/u

/**
 * يختصر العنوان إلى ما لا يزيد على `max` حرفًا، وعلامة «…» محسوبة منها.
 * يقص عند آخر كلمة كاملة، إلا إذا ضيّع ذلك أكثر من نصف المساحة فيقص داخل الكلمة.
 *
 * ملاحظة: العدّ بالحروف المرئية، لا بـ `String.length`.
 */
export function truncateTitle(title: string, max: number): string {
  // عدد الحروف المرئية لا يتجاوز length أبدًا، فلا حاجة إلى التقطيع هنا.
  if (title.length <= max) return title

  const limit = Math.floor(max)
  // يشمل الصفر والسالب و NaN: لا مكان حتى لعلامة القص.
  if (!(limit >= 1)) return ''

  const chars = Array.from(segmenter.segment(title), (s) => s.segment)
  if (chars.length <= limit) return title

  const room = limit - 1
  let end = room

  // إن وقع القص في وسط كلمة فارجع إلى المسافة التي قبلها.
  if (!BREAKING_SPACE.test(chars[room]!)) {
    let space = room - 1
    while (space >= 0 && !BREAKING_SPACE.test(chars[space]!)) space--
    if (space >= room / 2) end = space
  }

  while (end > 0 && DANGLING_END.test(chars[end - 1]!)) end--

  return chars.slice(0, end).join('') + ELLIPSIS
}
