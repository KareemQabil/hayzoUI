// File discovery: respects .gitignore (nested files, negation, anchoring, `**`), always skips dependency and
// build-output directories, and never follows symbolic links.
import fs from 'node:fs'
import path from 'node:path'
import { toPosix } from './text.ts'

export type FileKind = 'css' | 'js' | 'markup'

export interface SourceFile {
  readonly abs: string
  /** Relative to the audit root, forward slashes. */
  readonly rel: string
  readonly ext: string
  readonly kind: FileKind
}

const KIND_BY_EXT: Readonly<Record<string, FileKind>> = {
  '.css': 'css', '.scss': 'css', '.less': 'css', '.pcss': 'css', '.postcss': 'css',
  '.js': 'js', '.jsx': 'js', '.mjs': 'js', '.cjs': 'js', '.ts': 'js', '.tsx': 'js', '.mts': 'js', '.cts': 'js',
  '.html': 'markup', '.htm': 'markup', '.vue': 'markup', '.svelte': 'markup', '.astro': 'markup',
}
/** Recognised but not analysed; reported under `skipped`. */
const UNSUPPORTED_EXT: Readonly<Record<string, string>> = {
  '.sass': 'indented Sass syntax is not supported',
  '.styl': 'Stylus is not supported',
}

const ALWAYS_SKIP_DIRS = new Set([
  'node_modules', '.git', '.hg', '.svn', 'dist', 'build', 'out', '.next', '.nuxt', '.svelte-kit', '.output', 'coverage',
  '.turbo', '.cache', '.vercel', '.netlify', '.parcel-cache', 'storybook-static', 'bower_components', '.yarn',
  '.pnpm-store', '.vite', '.angular', '.expo', '.idea', '.vscode',
])
const SKIP_FILE = /\.min\.(?:js|css)$|\.d\.(?:ts|mts|cts)$|\.bundle\.js$|(?:^|\/)(?:pnpm-lock|package-lock|yarn\.lock)/
const TEST_FILE = /(?:^|\/)(?:__tests__|__mocks__|__fixtures__|__snapshots__)\/|\.(?:test|spec|stories|story|cy|e2e)\.[cm]?[jt]sx?$/

export function kindOf(file: string): FileKind | null {
  return KIND_BY_EXT[path.extname(file).toLowerCase()] ?? null
}

// ───────────────────────────── globs ─────────────────────────────

function globBody(glob: string): string {
  let re = ''
  for (let i = 0; i < glob.length; i++) {
    const c = glob[i] as string
    if (c === '*') {
      if (glob[i + 1] === '*') {
        if (glob[i + 2] === '/') {
          re += '(?:.*/)?'
          i += 2
        } else {
          re += '.*'
          i += 1
        }
      } else re += '[^/]*'
    } else if (c === '?') re += '[^/]'
    else if (c === '[') {
      const close = glob.indexOf(']', i + 1)
      if (close === -1) re += '\\['
      else {
        // `[!a-c]` is the glob spelling of a negated class.
        re += '[' + glob.slice(i + 1, close).replace(/\\/g, '\\\\').replace(/^!/, '^') + ']'
        i = close
      }
    } else if (c === '{') {
      const close = glob.indexOf('}', i + 1)
      if (close === -1) re += '\\{'
      else {
        re += '(?:' + glob.slice(i + 1, close).split(',').map((p) => globBody(p)).join('|') + ')'
        i = close
      }
    } else re += c.replace(/[.+^$()|\\]/g, '\\$&')
  }
  return re
}

/** A config/CLI glob. A pattern without `/` matches at any depth; a directory pattern matches everything inside. */
export function globToRegExp(glob: string): RegExp {
  let g = toPosix(glob.trim()).replace(/^\.\//, '')
  const anchored = g.includes('/')
  if (g.startsWith('/')) g = g.slice(1)
  if (g.endsWith('/')) g += '**'
  return new RegExp('^' + (anchored ? '' : '(?:.*/)?') + globBody(g) + '(?:/.*)?$')
}

// ───────────────────────────── .gitignore ─────────────────────────────

interface IgnoreRule {
  readonly re: RegExp
  readonly negate: boolean
  readonly dirOnly: boolean
  /** Absolute directory the pattern is relative to. */
  readonly base: string
}

export function parseGitignore(content: string, base: string): IgnoreRule[] {
  const rules: IgnoreRule[] = []
  for (const rawLine of content.split(/\r?\n/)) {
    let line = rawLine.replace(/(?<!\\)\s+$/, '')
    if (line === '' || line.startsWith('#')) continue
    let negate = false
    if (line.startsWith('!')) {
      negate = true
      line = line.slice(1)
    }
    if (line.startsWith('\\')) line = line.slice(1)
    let dirOnly = false
    if (line.endsWith('/')) {
      dirOnly = true
      line = line.slice(0, -1)
    }
    if (line === '') continue
    const anchored = line.includes('/')
    if (line.startsWith('/')) line = line.slice(1)
    rules.push({ re: new RegExp('^' + (anchored ? '' : '(?:.*/)?') + globBody(line) + '$'), negate, dirOnly, base })
  }
  return rules
}

function isIgnored(abs: string, isDir: boolean, rules: readonly IgnoreRule[]): boolean {
  let ignored = false
  for (const r of rules) {
    if (r.dirOnly && !isDir) continue
    const rel = toPosix(path.relative(r.base, abs))
    if (rel.startsWith('..')) continue
    if (r.re.test(rel)) ignored = !r.negate
  }
  return ignored
}

function readIgnoreFile(dir: string): IgnoreRule[] {
  try {
    return parseGitignore(fs.readFileSync(path.join(dir, '.gitignore'), 'utf8'), dir)
  } catch {
    return []
  }
}

/** .gitignore files of the directories above `root`, up to the repository root. */
function inheritedRules(root: string): IgnoreRule[] {
  const chain: string[] = []
  let dir = root
  for (let i = 0; i < 25; i++) {
    const parent = path.dirname(dir)
    if (fs.existsSync(path.join(dir, '.git'))) break
    if (parent === dir) return []
    dir = parent
    chain.unshift(dir)
  }
  if (!fs.existsSync(path.join(dir, '.git'))) return []
  return chain.flatMap((d) => readIgnoreFile(d))
}

// ───────────────────────────── walk ─────────────────────────────

export interface CollectOptions {
  readonly root: string
  readonly paths: readonly string[]
  readonly include: readonly RegExp[]
  readonly exclude: readonly RegExp[]
  readonly includeTests: boolean
}

export interface Collected {
  readonly files: SourceFile[]
  readonly skipped: { file: string; reason: string }[]
  /** Paths that do not exist. */
  readonly missing: string[]
}

export function collectFiles(options: CollectOptions): Collected {
  const { root } = options
  const files: SourceFile[] = []
  const skipped: { file: string; reason: string }[] = []
  const missing: string[] = []
  const seen = new Set<string>()
  const rootRules = [...inheritedRules(root)]

  const consider = (abs: string, explicit: boolean): void => {
    if (seen.has(abs)) return
    const rel = toPosix(path.relative(root, abs))
    const ext = path.extname(abs).toLowerCase()
    const kind = KIND_BY_EXT[ext]
    if (!kind) {
      const why = UNSUPPORTED_EXT[ext]
      if (why) skipped.push({ file: rel, reason: why })
      return
    }
    if (!explicit) {
      if (SKIP_FILE.test(rel)) return
      if (!options.includeTests && TEST_FILE.test(rel)) return
      if (options.include.length && !options.include.some((re) => re.test(rel))) return
      if (options.exclude.some((re) => re.test(rel))) return
    }
    seen.add(abs)
    files.push({ abs, rel, ext, kind })
  }

  const walk = (dir: string, rules: readonly IgnoreRule[]): void => {
    const own = readIgnoreFile(dir)
    const active = own.length ? [...rules, ...own] : rules
    let entries: fs.Dirent[]
    try {
      entries = fs.readdirSync(dir, { withFileTypes: true })
    } catch {
      return
    }
    entries.sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0))
    for (const e of entries) {
      if (e.isSymbolicLink()) continue
      const abs = path.join(dir, e.name)
      if (e.isDirectory()) {
        if (ALWAYS_SKIP_DIRS.has(e.name)) continue
        if (isIgnored(abs, true, active)) continue
        const rel = toPosix(path.relative(root, abs))
        if (options.exclude.some((re) => re.test(rel))) continue
        walk(abs, active)
      } else if (e.isFile()) {
        if (KIND_BY_EXT[path.extname(e.name).toLowerCase()] === undefined && UNSUPPORTED_EXT[path.extname(e.name).toLowerCase()] === undefined) continue
        if (isIgnored(abs, false, active)) continue
        consider(abs, false)
      }
    }
  }

  for (const p of options.paths) {
    const abs = path.resolve(root, p)
    let stat: fs.Stats
    try {
      stat = fs.statSync(abs)
    } catch {
      missing.push(p)
      continue
    }
    if (stat.isDirectory()) {
      // Ignore files between the root and this directory still apply.
      const between: IgnoreRule[] = []
      const relParts = toPosix(path.relative(root, abs)).split('/').filter((s) => s && s !== '.')
      if (!relParts.includes('..')) {
        let dir = root
        for (const part of relParts) {
          between.push(...readIgnoreFile(dir))
          dir = path.join(dir, part)
        }
      }
      walk(abs, [...rootRules, ...between])
    } else consider(abs, true)
  }
  files.sort((a, b) => (a.rel < b.rel ? -1 : a.rel > b.rel ? 1 : 0))
  return { files, skipped, missing }
}
