// Opens the page and keeps the promises of the default mode: nothing is written, nothing is submitted, no other site
// is visited. Every promise is enforced at the network layer or in the browser, not by being careful.
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import path from 'node:path'
import type { Browser, BrowserContext, CDPSession, Page } from 'playwright-core'
import { ProbeError } from './errors.ts'
import { installPageLib, type PageLib } from './page/lib.ts'
import type { Crop, Localized, ProbeOptions, Rect, SafetyReport, Viewport } from './types.ts'

const SYSTEM_BROWSERS = [
  '/usr/bin/chromium', '/usr/bin/chromium-browser', '/usr/bin/google-chrome',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  'C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
]

/** Any Chromium Playwright has downloaded, whatever its version. */
function downloaded(): string[] {
  const home = process.env.PLAYWRIGHT_BROWSERS_PATH ?? path.join(process.env.HOME ?? '', '.cache/ms-playwright')
  if (!existsSync(home)) return []
  return readdirSync(home)
    .filter((d) => /^chromium-\d+$/.test(d))
    .sort()
    .reverse()
    .flatMap((d) => ['chrome-linux64/chrome', 'chrome-linux/chrome', 'chrome-win64/chrome.exe', 'chrome-win/chrome.exe'].map((f) => path.join(home, d, f)))
}

/** Default launch first. The sandbox is never switched off here: the page may come from anyone. */
export async function launch(options: ProbeOptions): Promise<Browser> {
  let playwright: typeof import('playwright-core')
  try {
    playwright = await import('playwright-core')
  } catch {
    throw new ProbeError('HZP-E003')
  }
  const wanted = options.executablePath ?? process.env.CHROMIUM
  const paths = wanted ? [wanted] : [undefined, ...[...downloaded(), ...SYSTEM_BROWSERS].filter((p) => existsSync(p))]
  let last = ''
  for (const executablePath of paths) {
    try {
      return await playwright.chromium.launch(executablePath ? { executablePath } : {})
    } catch (e) {
      last = String(e).split('\n')[0] ?? ''
    }
  }
  throw new ProbeError('HZP-E004', last)
}

export class Session {
  readonly context: BrowserContext
  readonly origin: string
  readonly safety: SafetyReport
  readonly deadline: number
  /** While true, the main frame may go to another address of the same origin. */
  private navigating = false
  private inFlight = 0

  private constructor(context: BrowserContext, origin: string, safety: SafetyReport, deadline: number) {
    this.context = context
    this.origin = origin
    this.safety = safety
    this.deadline = deadline
  }

  static async open(browser: Browser, target: URL, options: ProbeOptions, viewport: Viewport, safety: SafetyReport, deadline: number): Promise<Session> {
    let storageState: { cookies: []; origins: [] } | undefined
    if (options.storageState) {
      try {
        storageState = JSON.parse(readFileSync(options.storageState, 'utf8')) as typeof storageState
      } catch {
        throw new ProbeError('HZP-E008')
      }
    }
    const context = await browser.newContext({
      viewport,
      deviceScaleFactor: 2,
      locale: options.locale ?? 'ar-EG',
      reducedMotion: 'reduce',
      acceptDownloads: false,
      serviceWorkers: 'block',
      ...(storageState ? { storageState } : {}),
    })
    const session = new Session(context, target.origin, safety, deadline)
    await session.guard()
    return session
  }

  private async guard(): Promise<void> {
    const { context, safety } = this
    const note = (list: { length: number; push(x: never): number }, x: unknown): void => {
      if (list.length < 200) list.push(x as never)
    }
    await context.route('**/*', async (route) => {
      const request = route.request()
      const method = request.method()
      const url = request.url()
      const top = request.isNavigationRequest() && request.frame().parentFrame() === null
      if (top && (!this.navigating || new URL(url).origin !== this.origin)) {
        note(safety.blockedNavigations, url.slice(0, 300))
        return route.abort('blockedbyclient')
      }
      if (!safety.writesAllowed && !['GET', 'HEAD', 'OPTIONS'].includes(method)) {
        note(safety.blockedRequests, { method, url: url.slice(0, 300) })
        return route.abort('blockedbyclient')
      }
      return route.continue()
    })
    if (!safety.writesAllowed) {
      // Not connected to the server: the page believes the socket is open and hears nothing.
      await context.routeWebSocket(/.*/, () => {
        safety.heldWebSockets++
      })
      await context.exposeBinding('__hzpSubmit', () => {
        safety.blockedSubmits++
      })
      await context.addInitScript(() => {
        const report = (window as unknown as { __hzpSubmit?: () => void }).__hzpSubmit
        const stop = (): void => void report?.()
        addEventListener('submit', (e) => { e.preventDefault(); stop() }, true)
        HTMLFormElement.prototype.submit = stop
      })
    }
    await context.addInitScript(installPageLib)
    context.on('page', (p) => {
      p.on('dialog', (d) => void d.dismiss().catch(() => {}))
      p.on('popup', (popup) => void popup.close().catch(() => {}))
      p.on('request', () => void this.inFlight++)
      p.on('requestfinished', () => void this.inFlight--)
      p.on('requestfailed', () => void this.inFlight--)
    })
  }

  async visit(url: string): Promise<Visit> {
    const page = await this.context.newPage()
    const visit = new Visit(this, page, url)
    await visit.load()
    return visit
  }

  async go(page: Page, url: string): Promise<void> {
    this.navigating = true
    try {
      await page.goto(url, { waitUntil: 'load', timeout: Math.min(30_000, Math.max(1000, this.left())) })
    } catch (e) {
      throw new ProbeError('HZP-E005', `${url}: ${String(e).split('\n')[0]}`)
    } finally {
      this.navigating = false
    }
  }

  busy(): boolean {
    return this.inFlight > 0
  }

  left(): number {
    return this.deadline - Date.now()
  }

  async close(): Promise<void> {
    await this.context.close()
  }
}

type Method = { [K in keyof PageLib]: PageLib[K] extends (...a: never[]) => unknown ? K : never }[keyof PageLib]

/** One page at one size. */
export class Visit {
  readonly session: Session
  readonly page: Page
  readonly url: string
  cdp!: CDPSession

  constructor(session: Session, page: Page, url: string) {
    this.session = session
    this.page = page
    this.url = url
  }

  async load(): Promise<void> {
    await this.session.go(this.page, this.url)
    this.cdp = await this.page.context().newCDPSession(this.page)
    await this.page.evaluate(() => document.fonts.ready.then(() => undefined))
    await this.settle(300, 5000)
    // Bring in what appears on scroll, again while the page keeps growing, then return to the top.
    let size = 0
    for (let pass = 0; pass < 3; pass++) {
      await this.scrollThrough()
      await this.settle(250, 4000)
      const now = await this.page.evaluate(() => document.getElementsByTagName('*').length)
      if (now === size) break
      size = now
    }
  }

  private async scrollThrough(): Promise<void> {
    await this.page.evaluate(async () => {
      const step = innerHeight * 0.8
      for (let y = 0, i = 0; y < document.documentElement.scrollHeight && i < 40; y += step, i++) {
        scrollTo({ top: y, behavior: 'instant' })
        await new Promise((r) => setTimeout(r, 40))
      }
      scrollTo({ top: 0, behavior: 'instant' })
    })
  }

  /** Waits until neither the document nor the network has moved for a moment. */
  async settle(ms = 80, max = 1500): Promise<void> {
    const end = Date.now() + max
    do await this.lib('quiet', ms, Math.max(ms, end - Date.now()))
    while (this.session.busy() && Date.now() < end)
  }

  lib<K extends Method>(method: K, ...args: Parameters<PageLib[K]>): Promise<Awaited<ReturnType<PageLib[K]>>> {
    return this.page.evaluate(
      ([m, a]) => ((window as unknown as { __hzp: Record<string, (...x: unknown[]) => unknown> }).__hzp[m as string] as (...x: unknown[]) => unknown)(...(a as unknown[])),
      [method, args] as const,
    ) as Promise<Awaited<ReturnType<PageLib[K]>>>
  }

  /** The page left for another route while it was being used. */
  async returnIfMoved(): Promise<boolean> {
    if (this.page.url().split('#')[0] === this.url.split('#')[0] && new URL(this.page.url()).hash === new URL(this.url).hash) return false
    await this.load()
    return true
  }

  /** One key with its real keydown, keypress, beforeinput and input events: what an Arabic layout sends. */
  async key(char: string): Promise<void> {
    const digit = /[0-9\u0660-\u0669\u06f0-\u06f9]/.test(char) ? `Digit${char.charCodeAt(0) & 0xf}` : ''
    const code = digit || (/[a-z]/i.test(char) ? `Key${char.toUpperCase()}` : char === ' ' ? 'Space' : '')
    const event = { key: char, code, text: char, unmodifiedText: char }
    await this.cdp.send('Input.dispatchKeyEvent', { type: 'keyDown', ...event })
    await this.cdp.send('Input.dispatchKeyEvent', { type: 'keyUp', key: char, code })
  }

  async type(text: string): Promise<void> {
    for (const ch of text) await this.key(ch)
  }

  /** A paste event the page can handle; if it does not, the text goes in the way the browser inserts it. */
  async paste(ref: number, text: string): Promise<void> {
    if (await this.lib('firePaste', ref, text)) await this.cdp.send('Input.insertText', { text })
  }

  /** The element with a margin around it, as the page shows it now. */
  async crop(ref: number, label: Localized, pad = 16): Promise<Crop | null> {
    if (!(await this.lib('scrollTo', ref))) return null
    const rect = await this.lib('contentRect', ref)
    return this.shot(rect, label, pad)
  }

  async shot(rect: Rect, label: Localized, pad = 16): Promise<Crop | null> {
    const clip = this.clip(rect, pad)
    if (!clip) return null
    const png = await this.capture(clip).catch(() => null)
    return png && { label, png, width: Math.round(clip.width), height: Math.round(clip.height) }
  }

  /**
   * What is on the screen now, at two device pixels per CSS pixel. Not `page.screenshot`: in a right-to-left page that is
   * wider than the screen, its `clip` counts from the wrong corner and the picture shows another part of the page.
   */
  async capture(clip: { x: number; y: number; width: number; height: number }): Promise<Buffer> {
    const o = await this.lib('origin')
    const { data } = await this.cdp.send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false, clip: { x: clip.x + o.x, y: clip.y + o.y, width: clip.width, height: clip.height, scale: 2 } })
    return Buffer.from(data, 'base64')
  }

  clip(rect: Rect, pad: number): { x: number; y: number; width: number; height: number } | null {
    const view = this.page.viewportSize()!
    // What does not fit is dropped at the left: Arabic lines start from the right.
    const x = Math.max(0, Math.floor(rect.left - pad), Math.floor(Math.min(rect.right + pad, view.width) - 900))
    const y = Math.max(0, Math.floor(rect.top - pad))
    const width = Math.min(view.width - x, Math.ceil(rect.right + pad) - x, 900)
    const height = Math.min(view.height - y, Math.ceil(rect.bottom + pad) - y, 420)
    return width < 2 || height < 2 ? null : { x, y, width, height }
  }
}
