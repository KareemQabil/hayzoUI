// Serves the fixture pages on a free port and remembers every request that would have written something.
import { createServer, type Server } from 'node:http'
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const here = path.dirname(fileURLToPath(import.meta.url))
const TYPES: Record<string, string> = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.ttf': 'font/ttf', '.css': 'text/css; charset=utf-8' }

/** React's own CommonJS files behind a five-line loader: no bundler, and the real thing. */
function react(): string {
  const req = createRequire(import.meta.url)
  const dom = createRequire(req.resolve('react-dom/package.json'))
  const file = (r: NodeJS.Require, pkg: string, name: string): string => readFileSync(path.join(path.dirname(r.resolve(`${pkg}/package.json`)), 'cjs', name), 'utf8')
  const parts: Record<string, string> = {
    react: file(req, 'react', 'react.production.js'),
    scheduler: file(dom, 'scheduler', 'scheduler.production.js'),
    'react-dom': file(req, 'react-dom', 'react-dom.production.js'),
    'react-dom/client': file(req, 'react-dom', 'react-dom-client.production.js'),
  }
  const defs = Object.entries(parts).map(([k, v]) => `defs[${JSON.stringify(k)}] = function (exports, require, module) {${v}\n}`)
  return `(() => { const defs = {}, done = {}; const require = (n) => { if (!done[n]) { const m = done[n] = { exports: {} }; defs[n](m.exports, require, m) } return done[n].exports }\n${defs.join('\n')}\nwindow.React = require('react'); window.ReactDOM = require('react-dom/client') })()`
}

export interface FixtureServer {
  url: string
  /** `METHOD /path` of everything that was not a GET. */
  writes: string[]
  /** Paths that were asked for. */
  gets: string[]
  close(): Promise<void>
}

export async function startFixtures(extra: Record<string, string> = {}): Promise<FixtureServer> {
  const writes: string[] = []
  const gets: string[] = []
  const server: Server = createServer((q, s) => {
    const { pathname } = new URL(q.url ?? '/', 'http://localhost')
    if (q.method !== 'GET') {
      writes.push(`${q.method} ${pathname}`)
      s.writeHead(204).end()
      return
    }
    gets.push(q.url ?? '/')
    try {
      const body = pathname === '/vendor/react.js' ? react() : (extra[pathname] ?? readFileSync(path.join(here, path.basename(pathname))))
      s.writeHead(200, { 'content-type': TYPES[path.extname(pathname)] ?? 'text/plain; charset=utf-8' }).end(body)
    } catch {
      s.writeHead(404).end()
    }
  })
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', r))
  const address = server.address()
  const port = typeof address === 'object' && address ? address.port : 0
  return {
    url: `http://127.0.0.1:${port}`,
    writes,
    gets,
    close: () =>
      new Promise((r) => {
        server.closeAllConnections()
        server.close(() => r())
      }),
  }
}
