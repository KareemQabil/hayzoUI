import type { Visit } from '../browser.ts'
import type { Recorder } from '../recorder.ts'
import { quote } from '../quote.ts'

export async function probeLayout(visit: Visit, rec: Recorder, wants: (id: string) => boolean): Promise<void> {
  const view = visit.page.viewportSize()!
  const l = await visit.lib('layout')
  if (wants('HZP-LAY-001') && l.culprits.length) {
    const names = await Promise.all(l.culprits.slice(0, 3).map((r) => visit.lib('locator', r)))
    await rec.add(visit, {
      id: 'HZP-LAY-001', status: 'proven', severity: view.width < 600 ? 'error' : 'warning', ref: l.culprits[0]!, excerpt: '', group: `page|${view.width}`,
      did: { en: `Opened the page at ${view.width}px and compared its width with the screen.`, ar: `فُتحت الصفحة بعرض ${view.width} بكسل وقورن عرضها بالشاشة.` },
      expected: { en: 'The page is as wide as the screen.', ar: 'عرض الصفحة هو عرض الشاشة.' },
      observed: { en: `The page is ${l.overflow}px wider. Elements past the edge: ${names.map(quote).join(', ')}.`, ar: `الصفحة أعرض بمقدار ${l.overflow} بكسل. العناصر الخارجة عن الحافة: ${names.map(quote).join('، ')}.` },
      measured: { overflowPx: l.overflow, elements: names },
    })
  }
  if (wants('HZP-LAY-002'))
    for (const c of l.cut.slice(0, 20))
      await rec.add(visit, {
        id: 'HZP-LAY-002', status: 'proven', severity: 'error', ref: c.ref, excerpt: c.text, group: 'cut',
        did: { en: `Opened the page at ${view.width}px and measured its text against the edges that cannot be scrolled past.`, ar: `فُتحت الصفحة بعرض ${view.width} بكسل وقيس النص عند الحافة التي لا يمكن التمرير بعدها.` },
        expected: { en: 'All the text can be reached.', ar: 'يمكن الوصول إلى النص كله.' },
        observed: { en: `${c.hidden}px of ${quote(c.text)} is off the screen.`, ar: `${c.hidden} بكسل من ${quote(c.text)} خارج الشاشة.` },
        measured: { hiddenPx: c.hidden },
      })
}
