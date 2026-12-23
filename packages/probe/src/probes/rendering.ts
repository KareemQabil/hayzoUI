import type { Visit } from '../browser.ts'
import type { ClipCandidate, GeometryIssue } from '../page/lib.ts'
import { decodePng, encodePng, inkLoss, markLoss } from '../png.ts'
import { quote } from '../quote.ts'
import type { Recorder } from '../recorder.ts'
import type { Localized } from '../types.ts'

const PROOFS_PER_PAGE = 40
const round = (n: number): number => Math.round(n * 10) / 10

/**
 * Ink cut by a box. Font metrics choose the suspects; pixels decide: the text is drawn alone in black, once as the page
 * clips it and once with the clipping lifted, and only ink that comes back counts.
 */
export async function probeClipping(visit: Visit, rec: Recorder, wants: (id: string) => boolean): Promise<void> {
  const candidates = (await visit.lib('clipCandidates')).filter((c) => wants(c.mode === 'overflow' ? 'HZP-REN-001' : 'HZP-REN-002'))
  candidates.sort((a, b) => b.predicted / b.fontSize - a.predicted / a.fontSize)
  const tried = new Map<string, number>()
  let proofs = 0
  for (const candidate of candidates) {
    const rule = candidate.mode === 'overflow' ? 'HZP-REN-001' : 'HZP-REN-002'
    // The same style on the same kind of element: two are measured, the rest would only repeat them.
    const times = tried.get(candidate.signature) ?? 0
    if (times >= 2 && !rec.seen(visit, rule, candidate.signature)) continue
    if (visit.session.left() < 2000 || proofs >= PROOFS_PER_PAGE) {
      rec.skip(rule, 'More suspects than the limit; the smaller ones were not measured.', 'عدد المشتبه فيه تجاوز الحد، فلم يُقَس الأصغر منه.')
      break
    }
    tried.set(candidate.signature, times + 1)
    proofs++
    await prove(visit, rec, rule, candidate)
  }
}

async function prove(visit: Visit, rec: Recorder, rule: string, candidate: ClipCandidate): Promise<void> {
  const rect = await visit.lib('scrollTo', candidate.ref)
  const c = rect && (await visit.lib('remeasure', candidate))
  if (!rect || !c) return
  const pad = Math.ceil(c.fontSize * 0.8)
  // Around the line that is cut, not the whole block.
  const area = { left: Math.max(rect.left, c.region.left - 40), right: Math.min(rect.right, c.region.right + 40), top: Math.max(rect.top, c.region.top - c.fontSize * 2), bottom: Math.min(Math.max(rect.bottom, c.region.bottom), c.region.bottom + c.fontSize * 2) }
  const clip = visit.clip(area, pad)
  if (!clip) return
  const real = await visit.shot(area, { en: 'On the page', ar: 'على الصفحة' }, pad)
  let clipped
  let lifted
  let moved: boolean
  try {
    await visit.lib('isolate', c, false)
    clipped = decodePng(await visit.capture(clip))
    moved = (await visit.lib('isolate', c, true)).moved
    lifted = decodePng(await visit.capture(clip))
  } finally {
    await visit.lib('restore')
  }
  if (moved) {
    rec.skip(rule, 'One suspect moved when its clipping was lifted, so it could not be compared.', 'عنصر مشتبه فيه تحرّك عند رفع القص عنه، فتعذّرت المقارنة.')
    return
  }
  const scale = lifted.width / clip.width
  const device = (v: number, from: number): number => Math.round((v - from) * scale)
  const loss = inkLoss(clipped, lifted, { x0: device(c.region.left, clip.x), x1: device(c.region.right, clip.x), y0: device(c.region.top, clip.y), y1: device(c.region.bottom, clip.y) })
  const vertical = c.side === 'top' || c.side === 'bottom'
  const depth = (vertical ? loss.rows : loss.columns) / scale
  // Less than one CSS pixel, or a handful of edge pixels, is not something a reader sees.
  if (depth < 1 || loss.lost < 6 * scale * scale) return
  const share = round((100 * loss.lost) / loss.total)
  const side: Record<ClipCandidate['side'], Localized> = {
    top: { en: 'at the top', ar: 'من الأعلى' },
    bottom: { en: 'at the bottom', ar: 'من الأسفل' },
    left: { en: 'on the left', ar: 'من اليسار' },
    right: { en: 'on the right', ar: 'من اليمين' },
  }
  await rec.add(visit, {
    id: rule,
    status: c.hidesMore ? 'likely' : 'proven',
    severity: depth >= Math.max(2, c.fontSize * 0.06) ? 'error' : 'warning',
    ref: c.ref,
    excerpt: c.text,
    group: c.signature,
    did: {
      en: 'Drew the text alone, once as the page clips it and once with the clipping lifted, and compared the pixels.',
      ar: 'رُسم النص وحده مرتين: كما تقصّه الصفحة، ثم بعد رفع القص، وقورنت البكسلات.',
    },
    expected: { en: 'The two pictures are the same.', ar: 'الصورتان متطابقتان.' },
    observed: {
      en: `${round(depth)}px of ${quote(c.text)} is missing ${side[c.side].en} (${share}% of its ink, font-size ${c.fontSize}px, line-height ${c.lineHeight}).${c.hidesMore ? ' The box also hides other content, so the cut may be deliberate.' : ''}`,
      ar: `ينقص من ${quote(c.text)} ${side[c.side].ar} ${round(depth)} بكسل، أي ${share}% من حبره (حجم الخط ${c.fontSize}، وارتفاع السطر ${c.lineHeight}).${c.hidesMore ? ' والصندوق يخفي محتوى آخر أيضًا، فقد يكون القص مقصودًا.' : ''}`,
    },
    measured: { lostPixels: Math.round(loss.lost / scale / scale), depthPx: round(depth), inkSharePercent: share, fontSizePx: c.fontSize, lineHeight: c.lineHeight, clippedBy: await visit.lib('locator', c.clippers.at(-1)!) },
    crops: [real, { label: { en: 'Missing ink, in red', ar: 'الحبر الناقص بالأحمر' }, png: encodePng(markLoss(clipped, lifted)), width: clip.width, height: clip.height }],
  })
}

type Words = { did: Localized; expected: Localized; observed: Localized }

function describe(i: GeometryIssue): Words {
  const q = quote(i.text)
  const m = i.measured as Record<string, string | number>
  const positions: Localized = { en: 'Measured where the browser drew each character.', ar: 'قيس موضع كل محرف كما رسمه المتصفح.' }
  switch (i.rule) {
    case 'HZP-BID-001':
      return {
        did: positions,
        expected: { en: `The groups of ${quote(String(m.number))} run left to right.`, ar: `مجموعات ${quote(String(m.number))} مرتبة من اليسار إلى اليمين.` },
        observed: { en: `The first group is drawn to the right of the next one: the number reads backwards in ${q}.`, ar: `المجموعة الأولى مرسومة على يمين التي تليها، فيُقرأ الرقم معكوسًا في ${q}.` },
      }
    case 'HZP-BID-002':
      return {
        did: positions,
        expected: i.kind === 'plus' ? { en: 'The plus sign touches the first digit, on its left.', ar: 'علامة + ملاصقة لأول رقم من يساره.' } : { en: `${quote(String(m.token))} keeps its symbols on the right.`, ar: `تبقى الرموز على يمين الحرف في ${quote(String(m.token))}.` },
        observed: i.kind === 'plus' ? { en: `The plus sign is drawn after the number in ${q}.`, ar: `علامة + مرسومة بعد الرقم في ${q}.` } : { en: `The symbols are drawn to the left of the letter in ${q}.`, ar: `الرموز مرسومة على يسار الحرف في ${q}.` },
      }
    case 'HZP-BID-003':
      return {
        did: positions,
        expected: i.kind === 'rtl' ? { en: 'The closing mark is at the left end of the last line.', ar: 'العلامة الأخيرة في أقصى يسار السطر الأخير.' } : { en: 'The closing mark is at the right end of the Latin sentence.', ar: 'العلامة الأخيرة في أقصى يمين الجملة اللاتينية.' },
        observed: { en: `The mark ${quote(String(m.mark))} is drawn before the first word of ${q}.`, ar: `العلامة ${quote(String(m.mark))} مرسومة قبل أول كلمة من ${q}.` },
      }
    case 'HZP-BID-004':
      return {
        did: positions,
        expected: { en: 'The first word is at the right edge of its line.', ar: 'الكلمة الأولى عند الحافة اليمنى لسطرها.' },
        observed: {
          en: `The line is laid out left to right, so the parts of ${q} are out of order.${i.kind === 'other-first' ? ' It starts with a Latin word or a number, which is what a first-letter rule trips on.' : ''}`,
          ar: `السطر مرتب من اليسار إلى اليمين، فأجزاء ${q} في غير ترتيبها.${i.kind === 'other-first' ? ' يبدأ النص بكلمة لاتينية أو رقم، وهذا ما تتعثر فيه قاعدة أول حرف.' : ''}`,
        },
      }
    case 'HZP-REN-003':
      return {
        did: { en: 'Measured the word with its letter-spacing and without it.', ar: 'قيس عرض الكلمة مع تباعد الحروف وبدونه.' },
        expected: { en: 'Joined letters touch: no letter-spacing on Arabic.', ar: 'الحروف المتصلة متلاصقة: لا تباعد حروف في العربية.' },
        observed:
          i.kind === 'applied'
            ? { en: `letter-spacing: ${m.letterSpacing} opened ${quote(String(m.word))} from ${m.widthWithout}px to ${m.widthNow}px.`, ar: `القيمة ${m.letterSpacing} وسّعت ${quote(String(m.word))} من ${m.widthWithout} إلى ${m.widthNow} بكسل.` }
            : { en: `letter-spacing: ${m.letterSpacing} is set on ${quote(String(m.word))}. This browser ignores it for joined letters; browsers that apply it break the joints.`, ar: `القيمة ${m.letterSpacing} مضبوطة على ${quote(String(m.word))}. هذا المتصفح يتجاهلها في الحروف المتصلة، والمتصفحات التي تطبّقها تكسر الوصل.` },
      }
    case 'HZP-REN-004':
      return {
        did: { en: 'Compared the drawn width of the letters with the width of the joined word.', ar: 'قورن عرض الحروف كما رُسمت بعرض الكلمة متصلة.' },
        expected: { en: `${q} is drawn as one joined word (${m.joinedWidth}px).`, ar: `تُرسم ${q} كلمة واحدة متصلة (${m.joinedWidth} بكسل).` },
        observed: { en: `${m.letters} separate letters, ${m.drawnWidth}px wide.`, ar: `${m.letters} من الحروف المنفصلة بعرض ${m.drawnWidth} بكسل.` },
      }
    default: {
      const cut = i.kind === 'cut'
      const below = i.kind === 'spills-below'
      const by = cut ? m.hiddenPixels : m.byPixels
      return {
        did: { en: 'Compared the box of the text with the box drawn around it.', ar: 'قورن صندوق النص بالصندوق المرسوم حوله.' },
        expected: { en: 'The text stays inside its control.', ar: 'النص داخل عنصره.' },
        observed: {
          en: `${q} ${cut ? `is cut with no ellipsis, ${by}px hidden` : `runs ${by}px ${below ? 'below' : 'past the side of'} its box`} (box width ${m.boxWidth}px).`,
          ar: `${q} ${cut ? `مقطوع بلا علامة حذف، والمخفي منه ${by} بكسل` : `يخرج ${below ? 'أسفل' : 'جانب'} صندوقه بمقدار ${by} بكسل`} (عرض الصندوق ${m.boxWidth}).`,
        },
      }
    }
  }
}

export async function probeGeometry(visit: Visit, rec: Recorder, wants: (id: string) => boolean): Promise<void> {
  for (const issue of await visit.lib('geometry')) {
    if (!wants(issue.rule)) continue
    const block = await visit.lib('locator', issue.ref)
    // Rows of a list differ only in their positions; the text without digits tells real differences apart.
    const shape = block.replace(/:nth-of-type\(\d+\)/g, '')
    await rec.add(visit, { id: issue.rule, status: issue.status, severity: issue.severity, ref: issue.ref, excerpt: issue.text, measured: issue.measured, group: `${shape}|${issue.kind}|${issue.status}`, ...describe(issue) })
  }
}

/** Compares the declared fonts with the ones the browser really used. Exported for tests. */
export function judgeFonts(stack: readonly string[], web: Readonly<Record<string, string>>, all: readonly { family: string; custom: boolean; glyphs: number }[], spaces = 0): 'ok' | 'fallback' | 'partial' | 'not-loaded' {
  const declared = stack.filter((f) => web[f] !== undefined)
  if (!declared.length) return 'ok'
  if (declared.every((f) => web[f] === 'error')) return 'not-loaded'
  const named = (u: { family: string; custom: boolean }): boolean => u.custom || stack.some((s) => s.toLowerCase() === u.family.toLowerCase())
  // The Latin font of a stack still draws the spaces between Arabic words.
  const used = all.filter((u) => !(named(u) && u.glyphs <= spaces && all.some((o) => !named(o))))
  const good = used.filter(named)
  if (good.length === used.length) return 'ok'
  return good.length ? 'partial' : 'fallback'
}

export async function probeFonts(visit: Visit, rec: Recorder): Promise<void> {
  const samples = await visit.lib('fonts')
  if (!samples.length) return
  const { cdp } = visit
  await cdp.send('DOM.enable')
  await cdp.send('CSS.enable')
  await cdp.send('DOM.getDocument', { depth: 0 })
  for (const s of samples) {
    const { result } = await cdp.send('Runtime.evaluate', { expression: `window.__hzp.refs[${s.ref}]` })
    if (!result.objectId) continue
    const { nodeId } = await cdp.send('DOM.requestNode', { objectId: result.objectId })
    const { fonts } = await cdp.send('CSS.getPlatformFontsForNode', { nodeId })
    const used = fonts.map((f) => ({ family: f.familyName, custom: f.isCustomFont, glyphs: f.glyphCount }))
    const verdict = judgeFonts(s.stack, s.web, used, s.spaces)
    if (verdict === 'ok') continue
    const names = used.map((u) => u.family).join(', ')
    const first = s.stack.find((f) => s.web[f] !== undefined)!
    if (verdict === 'not-loaded') {
      rec.skip('HZP-REN-006', `The font ${first} did not load in this run, so the fonts were not judged.`, `لم يُحمَّل الخط ${first} في هذا التشغيل، فلم يُحكم على الخطوط.`)
      continue
    }
    await rec.add(visit, {
      id: 'HZP-REN-006',
      status: 'proven',
      severity: verdict === 'partial' ? 'error' : 'warning',
      ref: s.ref,
      excerpt: s.text,
      group: `${s.stack.join()}|${verdict}`,
      did: { en: 'Asked the browser which font drew each Arabic letter.', ar: 'سُئل المتصفح أي خط رسم كل حرف عربي.' },
      expected: { en: `The Arabic letters come from ${quote(first)} or from another font named in the stack.`, ar: `الحروف العربية من ${quote(first)} أو من خط آخر مذكور في القائمة.` },
      observed:
        verdict === 'partial'
          ? { en: `Letters of one text come from different fonts: ${quote(names)}.`, ar: `حروف النص الواحد من خطوط مختلفة: ${quote(names)}.` }
          : { en: `The browser drew them with ${quote(names)}, which the page never names; another device will choose another font.`, ar: `رسمها المتصفح بالخط ${quote(names)} الذي لا تذكره الصفحة، وسيختار جهاز آخر خطًا آخر.` },
      measured: { stack: s.stack, used },
    })
  }
}

export async function probeDocument(visit: Visit, rec: Recorder, wants: (id: string) => boolean): Promise<void> {
  const d = await visit.lib('document')
  if (d.arabic === 0) {
    rec.skip('page', 'No Arabic text is visible on this page.', 'لا يظهر نص عربي في هذه الصفحة.')
    return
  }
  const mostly = d.words.ar > d.words.other
  if (wants('HZP-DOC-001') && d.wrongDir.length && d.wrongDir.length >= d.arabic / 2 && mostly)
    await rec.add(visit, {
      id: 'HZP-DOC-001', status: 'proven', severity: 'error', ref: d.wrongDir[0]!, excerpt: '', group: 'page',
      did: { en: 'Read the computed direction of every visible Arabic text.', ar: 'قُرئ الاتجاه المحسوب لكل نص عربي ظاهر.' },
      expected: { en: 'direction: rtl', ar: 'الاتجاه من اليمين إلى اليسار (rtl).' },
      observed: { en: `${d.wrongDir.length} of ${d.arabic} Arabic texts are laid out left to right; <html> computes to ${d.dir}.`, ar: `من ${d.arabic} نصًا عربيًا، ${d.wrongDir.length} مرتبة من اليسار إلى اليمين، واتجاه ‎<html>‎ المحسوب ‎${d.dir}‎.` },
      measured: { arabicTexts: d.arabic, leftToRight: d.wrongDir.length, htmlDirection: d.dir },
    })
  if (wants('HZP-DOC-002') && d.wrongLang.length && d.wrongLang.length >= d.arabic / 2)
    await rec.add(visit, {
      id: 'HZP-DOC-002', status: 'proven', severity: 'warning', ref: d.wrongLang[0]!, excerpt: '', group: 'page',
      did: { en: 'Read the language in force for every visible Arabic text.', ar: 'قُرئت اللغة السارية على كل نص عربي ظاهر.' },
      expected: { en: 'lang="ar" (or another language written in Arabic script).', ar: 'القيمة ‎lang="ar"‎ أو لغة أخرى تُكتب بالحرف العربي.' },
      observed: { en: `${d.wrongLang.length} of ${d.arabic} Arabic texts are under lang=${JSON.stringify(d.lang)}.`, ar: `من ${d.arabic} نصًا عربيًا، ${d.wrongLang.length} تحت ‎lang=${JSON.stringify(d.lang)}‎.` },
      measured: { arabicTexts: d.arabic, withoutArabicLang: d.wrongLang.length, htmlLang: d.lang },
    })
}
