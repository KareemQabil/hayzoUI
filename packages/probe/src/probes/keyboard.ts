import type { Visit } from '../browser.ts'
import type { Recorder } from '../recorder.ts'
import type { Localized } from '../types.ts'

const ARROWS: Localized = { en: 'Focused an item in the middle and pressed the left and right arrow keys.', ar: 'رُكّز على عنصر في الوسط وضُغط السهمان الأيسر والأيمن.' }

export async function probeKeyboard(visit: Visit, rec: Recorder, wants: (id: string) => boolean): Promise<void> {
  if (wants('HZP-KBD-001') || wants('HZP-KBD-002')) {
    for (const c of await visit.lib('composites')) {
      if (visit.session.left() < 3000) return
      if (c.role === 'slider') await slider(visit, rec, c.ref, wants)
      else await arrows(visit, rec, c, wants)
      await visit.returnIfMoved().then((moved) => moved && rec.skip('HZP-KBD', 'Arrow keys opened another address; the page was loaded again.', 'مفاتيح الأسهم فتحت عنوانًا آخر، فأُعيد تحميل الصفحة.'))
    }
  }
  if (wants('HZP-KBD-003')) await order(visit, rec)
}

/** Items are sorted by where they are drawn, so the visual left neighbour of `i` is `i - 1`, whatever the DOM says. */
async function arrows(visit: Visit, rec: Recorder, c: { ref: number; role: string; dir: 'rtl' | 'ltr'; items: number[]; selected: number }, wants: (id: string) => boolean): Promise<void> {
  const middle = c.selected > 0 && c.selected < c.items.length - 1 ? c.selected : Math.floor(c.items.length / 2)
  const press = async (key: 'ArrowLeft' | 'ArrowRight'): Promise<number | null> => {
    await visit.lib('focus', c.items[middle]!)
    if ((await visit.lib('activeItem', c.items)) !== middle) return null
    await visit.page.keyboard.press(key)
    await visit.settle(40, 400)
    return visit.lib('activeItem', c.items)
  }
  const left = await press('ArrowLeft')
  const right = await press('ArrowRight')
  // Selecting follows focus in many tab lists; put the first selection back.
  if (c.role === 'tablist' && c.selected >= 0) await visit.page.evaluate((r) => ((window as unknown as { __hzp: { refs: HTMLElement[] } }).__hzp.refs[r] as HTMLElement).click(), c.items[c.selected]!)
  await visit.settle(40, 400)
  if (left === null || right === null) return
  const role: Localized = { en: `role=${c.role}, ${c.items.length} items, direction ${c.dir}`, ar: `عنصر بالدور ${c.role} فيه ${c.items.length} عناصر، واتجاهه ${c.dir}` }
  if (left === middle + 1 && right === middle - 1 && wants('HZP-KBD-001'))
    await rec.add(visit, {
      id: 'HZP-KBD-001', status: 'proven', severity: 'error', ref: c.ref, excerpt: role.en, did: ARROWS,
      expected: { en: 'ArrowLeft goes to the item on the left, ArrowRight to the one on the right.', ar: 'السهم الأيسر ينقل إلى العنصر الأيسر، والأيمن إلى الأيمن.' },
      observed: { en: `ArrowLeft moved right and ArrowRight moved left (${role.en}).`, ar: `السهم الأيسر نقل إلى اليمين والأيمن إلى اليسار (${role.ar}).` },
      measured: { role: c.role, direction: c.dir, from: middle, afterArrowLeft: left, afterArrowRight: right },
    })
  else if (left === middle && right === middle && c.role !== 'toolbar' && wants('HZP-KBD-002'))
    await rec.add(visit, {
      id: 'HZP-KBD-002', status: 'likely', severity: 'warning', ref: c.ref, excerpt: role.en, did: ARROWS,
      expected: { en: 'The arrows move between the items, as the ARIA pattern of this role says.', ar: 'ينقل السهمان بين العناصر كما يصف نمط ARIA لهذا الدور.' },
      observed: { en: `Neither arrow moved (${role.en}).`, ar: `لم ينقل أي من السهمين (${role.ar}).` },
    })
}

async function slider(visit: Visit, rec: Recorder, ref: number, wants: (id: string) => boolean): Promise<void> {
  if (!wants('HZP-KBD-001') || !(await visit.lib('focus', ref))) return
  const read = async (): Promise<{ now: number; x: number }> => {
    const r = await visit.lib('rect', ref)
    return { now: await visit.lib('numeric', ref, 'aria-valuenow'), x: r ? (r.left + r.right) / 2 : 0 }
  }
  const before = await read()
  await visit.page.keyboard.press('ArrowLeft')
  await visit.settle(60, 500)
  let after = await read()
  let pressed: 'ArrowLeft' | 'ArrowRight' = 'ArrowLeft'
  if (after.now === before.now) {
    // Already at that end.
    pressed = 'ArrowRight'
    await visit.page.keyboard.press(pressed)
    await visit.settle(60, 500)
    after = await read()
  }
  await visit.page.keyboard.press(pressed === 'ArrowLeft' ? 'ArrowRight' : 'ArrowLeft')
  const moved = after.x - before.x
  // Without a visible move of the handle there is nothing to compare the key with.
  if (Math.abs(moved) < 0.5 || moved > 0 === (pressed === 'ArrowRight')) return
  await rec.add(visit, {
    id: 'HZP-KBD-001', status: 'proven', severity: 'error', ref, excerpt: 'role=slider',
    did: { en: `Focused the slider and pressed ${pressed}.`, ar: `رُكّز على المنزلق وضُغط ${pressed}.` },
    expected: { en: 'The handle moves the way the arrow points.', ar: 'يتحرك المقبض في اتجاه السهم.' },
    observed: { en: `The handle moved ${Math.abs(Math.round(moved * 10) / 10)}px the other way (value ${before.now} → ${after.now}).`, ar: `تحرّك المقبض ${Math.abs(Math.round(moved * 10) / 10)} بكسل في الاتجاه المعاكس (القيمة من ${before.now} إلى ${after.now}).` },
    measured: { pressed, valueBefore: before.now, valueAfter: after.now, movedPx: moved },
  })
}

const TAB_LIMIT = 60

async function order(visit: Visit, rec: Recorder): Promise<void> {
  await visit.page.evaluate(() => {
    ;(document.activeElement as HTMLElement | null)?.blur()
    getSelection()?.removeAllRanges()
  })
  type Stop = NonNullable<Awaited<ReturnType<typeof visit.lib<'tabStop'>>>>
  const rows = new Map<number, { with: number; against: number; first: Stop }>()
  let last: Stop | null = null
  const seen = new Set<number>()
  for (let i = 0; i < TAB_LIMIT && visit.session.left() > 2000; i++) {
    await visit.page.keyboard.press('Tab')
    const stop = await visit.lib('tabStop')
    if (!stop) {
      if (last) break
      continue
    }
    if (seen.has(stop.ref)) break
    seen.add(stop.ref)
    if (last && last.row === stop.row && stop.row >= 0) {
      const sameLine = Math.min(last.rect.bottom, stop.rect.bottom) - Math.max(last.rect.top, stop.rect.top) > 0.5 * Math.min(last.rect.bottom - last.rect.top, stop.rect.bottom - stop.rect.top)
      const wentLeft = stop.rect.right <= last.rect.left + 1
      const wentRight = stop.rect.left >= last.rect.right - 1
      if (sameLine && (wentLeft || wentRight)) {
        const row = rows.get(stop.row) ?? { with: 0, against: 0, first: last }
        if (wentLeft === (stop.dir === 'rtl')) row.with++
        else row.against++
        rows.set(stop.row, row)
      }
    }
    last = stop
  }
  for (const [ref, row] of rows) {
    if (row.against === 0 || row.with > 0) continue
    await rec.add(visit, {
      id: 'HZP-KBD-003', status: 'proven', severity: 'warning', ref, excerpt: '',
      did: { en: 'Pressed Tab through the page and noted where each stop is drawn.', ar: 'مُرّ على الصفحة بمفتاح Tab وسُجّل موضع كل محطة.' },
      expected: { en: `In a row whose direction is ${row.first.dir}, Tab moves ${row.first.dir === 'rtl' ? 'leftwards' : 'rightwards'}.`, ar: `في صف اتجاهه ${row.first.dir} ينتقل Tab نحو ${row.first.dir === 'rtl' ? 'اليسار' : 'اليمين'}.` },
      observed: { en: `Every step inside this row (${row.against}) went the other way.`, ar: `كل الخطوات داخل هذا الصف (${row.against}) كانت في الاتجاه المعاكس.` },
      measured: { direction: row.first.dir, stepsAgainst: row.against },
    })
  }
}
