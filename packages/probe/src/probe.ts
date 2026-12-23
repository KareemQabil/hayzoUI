import { launch, Session, type Visit } from './browser.ts'
import { ProbeError } from './errors.ts'
import type { HiddenPart } from './page/lib.ts'
import { probeInputs } from './probes/inputs.ts'
import { probeKeyboard } from './probes/keyboard.ts'
import { probeLayout } from './probes/layout.ts'
import { probeClipping, probeDocument, probeFonts, probeGeometry } from './probes/rendering.ts'
import { probeText } from './probes/text.ts'
import { quote } from './quote.ts'
import { Recorder } from './recorder.ts'
import { isKnownSelector, selector } from './rules.ts'
import type { FieldReport, PageReport, ProbeOptions, ProbeResult, SafetyReport, Viewport } from './types.ts'
import { isDangerousLink, looksDangerous } from './values.ts'
import { VERSION } from './version.ts'

const DEFAULT_VIEWPORTS: readonly Viewport[] = [{ width: 1280, height: 800 }, { width: 390, height: 844 }]

/** What only needs the page to be looked at. */
async function look(visit: Visit, rec: Recorder, wants: (id: string) => boolean): Promise<void> {
  if (wants('HZP-DOC')) await probeDocument(visit, rec, wants)
  if (wants('HZP-LAY')) await probeLayout(visit, rec, wants)
  if (wants('HZP-REN') || wants('HZP-BID')) await probeGeometry(visit, rec, wants)
  if (wants('HZP-REN-006')) await probeFonts(visit, rec)
  if (wants('HZP-NUM')) await probeText(visit, rec, wants)
  if (wants('HZP-REN-001') || wants('HZP-REN-002')) await probeClipping(visit, rec, wants)
}

interface Untried { fields: HiddenPart[]; dialogs: HiddenPart[]; openers: HiddenPart[] }

/** What a person can reach with one press and the probe did not. */
async function untried(visit: Visit): Promise<Untried> {
  const openers: HiddenPart[] = []
  // An input that suggests while typing is a field, and fields are reported on their own.
  for (const d of await visit.lib('disclosures')) if (!d.field) openers.push({ locator: await visit.lib('locator', d.ref), label: d.label })
  return { ...(await visit.lib('hiddenParts')), openers }
}

/** The report must not read as if everything had been tried. */
function noteUntried(rec: Recorder, u: Untried, exploring: boolean): void {
  const names = (list: readonly HiddenPart[], comma: string): string => list.slice(0, 5).map((p) => quote(p.label || p.locator)).join(comma) + (list.length > 5 ? '…' : '')
  if (u.fields.length)
    rec.skip('hidden-fields', `Text fields that are in the page but hidden, so nothing was typed in them: ${u.fields.length} (${names(u.fields, ', ')}). They may belong to a dialog or a later step; try them by hand.`, `حقول نصية موجودة في الصفحة لكنها مخفية، فلم يُكتب فيها شيء: ${u.fields.length} (${names(u.fields, '، ')}). قد تكون في حوار أو خطوة لاحقة، فجرّبها بيدك.`)
  if (u.dialogs.length)
    rec.skip('closed-dialogs', `Dialogs that stayed closed, so their content was not checked: ${u.dialogs.length} (${names(u.dialogs, ', ')}).`, `حوارات بقيت مغلقة، فلم يُفحص ما فيها: ${u.dialogs.length} (${names(u.dialogs, '، ')}).`)
  if (u.openers.length)
    rec.skip('unopened', `Buttons that open a menu or a dialog and were not pressed: ${u.openers.length} (${names(u.openers, ', ')}).${exploring ? '' : ' --explore presses those that do not look like an action.'}`, `أزرار تفتح قائمة أو حوارًا ولم تُضغط: ${u.openers.length} (${names(u.openers, '، ')}).${exploring ? '' : ' والخيار \u200e--explore\u200e يضغط ما لا يوحي اسمه بإجراء.'}`)
}

/** Opens menus and dialogs whose label does not look like an action, and looks again. Marks off what it saw. */
async function explore(visit: Visit, rec: Recorder, wants: (id: string) => boolean, left: Untried): Promise<void> {
  const openers = (await visit.lib('disclosures')).filter((d) => !looksDangerous(d.label))
  for (const d of openers.slice(0, 10)) {
    if (visit.session.left() < 8000) return
    if (!(await visit.lib('focus', d.ref))) continue
    const opener = await visit.lib('locator', d.ref)
    await visit.page.evaluate((r) => ((window as unknown as { __hzp: { refs: HTMLElement[] } }).__hzp.refs[r] as HTMLElement).click(), d.ref)
    await visit.settle(150, 1500)
    if (await visit.returnIfMoved()) continue
    await look(visit, rec, wants)
    // Dialogs were looked at; their fields were not typed in, so those stay on the list.
    const { dialogs } = await visit.lib('hiddenParts')
    left.dialogs = left.dialogs.filter((p) => dialogs.some((x) => x.locator === p.locator))
    left.openers = left.openers.filter((p) => p.locator !== opener)
    await visit.page.keyboard.press('Escape')
    await visit.settle(80, 600)
  }
}

async function links(visit: Visit, origin: string): Promise<string[]> {
  const found = await visit.page.evaluate(() => [...document.querySelectorAll('a[href]')].map((a) => [(a as HTMLAnchorElement).href, a.textContent ?? '', a.hasAttribute('download')] as const))
  const out: string[] = []
  for (const [href, label, download] of found) {
    if (download || !URL.canParse(href)) continue
    const u = new URL(href)
    if (u.origin === origin && !isDangerousLink(u.pathname + u.search + u.hash, label)) out.push(u.href)
  }
  return out
}

/**
 * Opens a running page in Chromium and reports what an Arabic-speaking person would find broken.
 *
 * ```ts
 * const { findings } = await probe('http://localhost:3000')
 * ```
 */
export async function probe(url: string, options: ProbeOptions = {}): Promise<ProbeResult> {
  if (!URL.canParse(url) || !/^https?:$/.test(new URL(url).protocol)) throw new ProbeError('HZP-E002', url)
  for (const o of options.only ?? []) if (!isKnownSelector(o)) throw new ProbeError('HZP-E007', o)
  const target = new URL(url)
  const wants = selector(options.only)
  const started = Date.now()
  const deadline = started + (options.timeLimitMs ?? 120_000)
  const safety: SafetyReport = { writesAllowed: options.allowWrites === true, exploring: options.explore === true, blockedRequests: [], blockedNavigations: [], blockedSubmits: 0, heldWebSockets: 0 }
  const rec = new Recorder()
  const pages: PageReport[] = []
  const browser = await launch(options)
  const say = options.onProgress ?? (() => {})
  try {
    const queue = [target.href]
    const maxPages = Math.max(1, options.maxPages ?? 1)
    const viewports = options.viewports?.length ? options.viewports : DEFAULT_VIEWPORTS
    for (let p = 0; p < queue.length && p < maxPages; p++) {
      const address = queue[p]!
      for (const [i, viewport] of viewports.entries()) {
        if (deadline - Date.now() < 5000) {
          rec.skip(`${address} ${viewport.width}px`, 'Time limit reached.', 'انتهى الوقت المحدد.')
          continue
        }
        say(`${address} ${viewport.width}×${viewport.height}`)
        const session = await Session.open(browser, target, options, viewport, safety, deadline)
        try {
          const visit = await session.visit(address)
          const title = await visit.page.title()
          const blocks = await visit.lib('blocks')
          const marked = await visit.lib('ignoredParts')
          if (marked) rec.skip('data-probe-ignore', `Parts the page marks as deliberate: ${marked}.`, `أجزاء تعلّمها الصفحة بأنها مقصودة: ${marked}.`)
          if (i === 0 && maxPages > 1) for (const l of await links(visit, target.origin)) if (!queue.includes(l)) queue.push(l)
          await look(visit, rec, wants)
          let fields: FieldReport[] = []
          if (i === 0) {
            if (wants('HZP-KBD')) await probeKeyboard(visit, rec, wants)
            if (wants('HZP-INP') || wants('HZP-SEA') || wants('HZP-NUM-001')) fields = await probeInputs(visit, rec, wants)
          }
          const left = await untried(visit)
          if (options.explore) await explore(visit, rec, wants, left)
          if (i === 0) noteUntried(rec, left, options.explore === true)
          pages.push({ url: address, viewport: `${viewport.width}×${viewport.height}`, title, arabicBlocks: blocks.filter((b) => /\p{Script=Arabic}/u.test(b.text)).length, fields })
        } catch (e) {
          // The first page has to open; a linked page that does not is only noted.
          if (p === 0 && i === 0 && e instanceof ProbeError) throw e
          rec.skip(`${address} ${viewport.width}px`, `Stopped: ${String(e).split('\n')[0]}`, `توقف الفحص: ${String(e).split('\n')[0]}`)
        } finally {
          await session.close()
        }
      }
    }
    if (queue.length > maxPages && maxPages > 1) rec.skip('pages', `${queue.length - maxPages} more same-origin links were not opened (--pages).`, `لم تُفتح ${queue.length - maxPages} من روابط الموقع نفسه (‎--pages‎).`)
    const findings = rec.sorted()
    const count = (f: (x: (typeof findings)[number]) => boolean): number => findings.filter(f).length
    return {
      tool: { name: '@hayzo/probe', version: VERSION },
      browser: `Chromium ${browser.version()}`,
      startedAt: new Date(started).toISOString(),
      durationMs: Date.now() - started,
      target: target.href,
      pages,
      findings,
      skipped: rec.skipped,
      safety,
      summary: {
        proven: count((f) => f.status === 'proven'),
        likely: count((f) => f.status === 'likely'),
        needsAPerson: count((f) => f.status === 'needs-a-person'),
        error: count((f) => f.severity === 'error'),
        warning: count((f) => f.severity === 'warning'),
        info: count((f) => f.severity === 'info'),
      },
    }
  } finally {
    await browser.close()
  }
}
