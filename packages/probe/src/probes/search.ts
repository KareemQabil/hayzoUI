// Finds out by experiment what a search field filters, then asks for the same item in the spellings people use.
import type { Visit } from '../browser.ts'
import { foldForSearch, stripInvisible } from '../arabic.ts'
import type { FieldInfo } from '../page/lib.ts'
import type { Recorder } from '../recorder.ts'
import type { Localized } from '../types.ts'
import { searchVariants, type SearchVariant } from '../values.ts'
import { enter, empty } from './inputs.ts'
import { quote } from '../quote.ts'

/** Letters that form no word: what a list with a working filter answers with nothing. */
const NONSENSE = 'ظغضثقذ'

const WHAT: Record<SearchVariant['what'], Localized> = {
  hamza: { en: 'without the hamza', ar: 'بلا همزة' },
  yaa: { en: 'with ى and ي swapped', ar: 'بتبديل ى وي' },
  taa: { en: 'with ه for ة', ar: 'بالهاء بدل التاء المربوطة' },
  tashkeel: { en: 'with different tashkeel', ar: 'بتشكيل مختلف' },
  tatweel: { en: 'with tatweel', ar: 'بتطويل' },
  digits: { en: 'in the other digits', ar: 'بالأرقام الأخرى' },
}

async function visibleTexts(visit: Visit): Promise<Map<string, number>> {
  const out = new Map<string, number>()
  for (const b of await visit.lib('blocks')) if (!b.inField && !out.has(b.text)) out.set(b.text, b.ref)
  return out
}

export async function probeSearch(visit: Visit, rec: Recorder, f: FieldInfo, wants: (id: string) => boolean): Promise<string> {
  const ask = async (text: string): Promise<Map<string, number> | null> => {
    if (!(await enter(visit, f.ref, text, 'type'))) return null
    // Debounced filters answer late; remote ones later.
    await visit.page.waitForTimeout(350)
    await visit.settle(120, 2500)
    return visibleTexts(visit)
  }
  if (!(await empty(visit, f.ref))) return 'skipped: could not be focused'
  await visit.page.waitForTimeout(350)
  await visit.settle(120, 2000)
  const all = await visibleTexts(visit)
  const none = await ask(NONSENSE)
  if (!none) return 'skipped: could not be focused'
  const items = [...all.keys()].filter((t) => !none.has(t) && t.length <= 120 && /\p{Script=Arabic}{3}/u.test(t))
  if (!items.length) {
    rec.skip('HZP-SEA', 'A search field filters nothing while typing, so its matching was not tested.', 'حقل بحث لا يصفّي شيئًا أثناء الكتابة، فلم تُختبر مطابقته.')
    return 'skipped: nothing on the page is filtered while typing'
  }

  // One word per kind of spelling, taken from what the page itself shows.
  const chosen = new Map<string, { item: string; word: string; variant: SearchVariant }>()
  for (const item of items) {
    for (const word of item.match(/[\p{L}\p{M}\p{N}]+/gu) ?? []) {
      if (word.length < 3 && !/\p{N}/u.test(word)) continue
      for (const variant of searchVariants(word)) {
        const key = `${variant.rule}|${/[\u064b-\u0652]/.test(word)}|${variant.what === 'yaa' ? word.at(-1) : ''}`
        if (!chosen.has(key) && wants(variant.rule)) chosen.set(key, { item, word, variant })
      }
    }
  }
  const label = f.label || f.placeholder || f.name
  let asked = 0
  // A word stored with its marks first: finding it without them is the case readers meet most.
  const isMarked = (c: { word: string }): number => (/[\u064b-\u0652]/.test(c.word) ? 0 : 1)
  for (const { item, word, variant } of [...chosen.values()].sort((a, b) => isMarked(a) - isMarked(b))) {
    if (visit.session.left() < 4000) {
      rec.skip('HZP-SEA', 'Time limit reached before every spelling was tried.', 'انتهى الوقت قبل تجربة كل الكتابات.')
      break
    }
    // The word exactly as the page writes it must find its item, otherwise there is nothing to compare with.
    const control = await ask(word)
    if (!control?.has(item)) continue
    asked++
    const marked = variant.what === 'tashkeel' && /[\u064b-\u0652]/.test(word)
    const found = await ask(variant.query)
    if (!found || found.has(item)) continue
    // The list may have changed by itself: the control must still work, and the variant still fail.
    if (!(await ask(word))?.has(item) || (await ask(variant.query))?.has(item)) continue
    await rec.add(visit, {
      id: variant.rule, status: 'proven', severity: ['hamza', 'taa', 'yaa', 'digits'].includes(variant.what) || marked ? 'error' : 'warning', ref: f.ref, excerpt: item, group: `${f.ref}|${variant.what}`,
      did: { en: `Searched ${quote(label)} for ${quote(word)}, which found ${quote(item)}. Then searched for ${quote(variant.query)}, the same word ${WHAT[variant.what].en}.`, ar: `بُحث في ${quote(label)} عن ${quote(word)} فظهر ${quote(item)}. ثم بُحث عن ${quote(variant.query)}، وهي الكلمة نفسها ${WHAT[variant.what].ar}.` },
      expected: { en: `${quote(item)} is found both times.`, ar: `يظهر ${quote(item)} في المرتين.` },
      observed: { en: `${quote(item)} disappeared from the list.`, ar: `اختفى ${quote(item)} من القائمة.` },
      measured: { item, query: word, variant: variant.query, itemsBefore: items.length },
      crops: [await visit.crop(f.ref, { en: 'The search with no result', ar: 'البحث بلا نتيجة' }, 160)],
      reproduce: [`Open ${visit.url}.`, `Type ${JSON.stringify(word)} in ${await visit.lib('locator', f.ref)}: the item is listed.`, `Type ${JSON.stringify(variant.query)} instead: it is not.`],
    })
  }

  // A word of one item must not bring an item that has nothing in common with it.
  if (wants('HZP-SEA-007') && visit.session.left() > 4000) {
    const words = items.map((t) => ({ item: t, words: (foldForSearch(t).match(/[\p{L}\p{N}]+/gu) ?? []).filter((w) => w.length > 3) }))
    const pair = words.flatMap((a) => words.filter((b) => b !== a && a.words[0] && !foldForSearch(b.item).includes(a.words[0])).slice(0, 1).map((b) => [a, b] as const))[0]
    const query = pair && (stripInvisible(pair[0].item).match(/[\p{L}\p{M}\p{N}]+/gu) ?? []).find((w) => foldForSearch(w) === pair[0].words[0])
    const found = query ? await ask(query) : null
    if (pair && query && found?.has(pair[0].item) && found.has(pair[1].item))
      await rec.add(visit, {
        id: 'HZP-SEA-007', status: 'likely', severity: 'info', ref: f.ref, excerpt: query, group: `${f.ref}`,
        did: { en: `Searched for ${quote(query)}.`, ar: `بُحث عن ${quote(query)}.` },
        expected: { en: `Only items that contain it, such as ${quote(pair[0].item)}.`, ar: `تظهر العناصر التي فيها الكلمة فقط، مثل ${quote(pair[0].item)}.` },
        observed: { en: `${quote(pair[1].item)} stayed in the list too. It may match by something the page does not show.`, ar: `بقي ${quote(pair[1].item)} في القائمة أيضًا. وقد يكون السبب نصًا لا تعرضه الصفحة.` },
      })
  }
  return asked ? 'probed' : 'skipped: the words on the page did not find their own items'
}
