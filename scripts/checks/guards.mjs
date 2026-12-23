// Fast structural checks on the sources (no build, about two seconds). Each has an id; all failures are listed.
//   node scripts/checks/guards.mjs
//
//   direction   a package imports only the packages above it (AGENTS.md table), by name, and declares what it imports
//   cycles      no import cycle between modules, inside or across packages
//   pure        no DOM, timer, clock, random or Node global in the pure packages; no React
//   runtime     no runtime dependency outside @hayzo/*; React is a peer
//   corpus      no shipped module imports from knowledge/
//   entries     every folder with an index.ts is a published entry point or is listed as unpublished with a reason
//   maturity    an `alpha` entry point has a README and at least one test
//   generated   generated files are what their generators write
//   notices     NOTICE.md matches the data each package ships
//   links       every relative link in a Markdown file leads to a file that exists
import { spawnSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import ts from 'typescript'
import { PACKAGES, packageDir, readJson, ROOT, unlistedPackages, walk } from '../release/packages.mjs'
import { noticeProblems, publishingBlockers } from './notices.mjs'

const failures = []
const notes = []
const fail = (id, text) => failures.push(`${id.padEnd(9)} ${text}`)
const rel = (file) => path.relative(ROOT, file).split(path.sep).join('/')

const isTest = (file) => /\.(test|testing)\.tsx?$|[\\/](testing|fixtures|__tests__)[\\/]|fixtures?\.ts$|test-support|vitest\.config|conformance-harness/.test(file)
const modules = new Map() // file → { p, imports: [{ specifier, typeOnly, target }], js }
const byName = new Map(PACKAGES.map((p) => [`@hayzo/${p.name}`, p]))

const existing = (base) => [base, `${base}.ts`, `${base}.tsx`, path.join(base, 'index.ts'), path.join(base, 'index.tsx')].find((f) => fs.existsSync(f) && fs.statSync(f).isFile())
function resolve(file, specifier) {
  if (specifier.startsWith('.')) return existing(path.resolve(path.dirname(file), specifier))
  const [scope, name, ...rest] = specifier.split('/')
  const target = byName.get(`${scope}/${name}`)
  return target ? existing(path.join(packageDir(target.name), 'src', ...rest)) : undefined
}

for (const p of PACKAGES)
  for (const file of walk(path.join(packageDir(p.name), 'src'), (f) => /\.tsx?$/.test(f) && !isTest(f))) {
    const text = fs.readFileSync(file, 'utf8')
    // Types are erased first, so `typeof setTimeout` in a signature is fine and a call is not.
    const { outputText } = ts.transpileModule(text, { fileName: file, compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext, jsx: ts.JsxEmit.ReactJSX, verbatimModuleSyntax: false } })
    const js = ts.createSourceFile(file, outputText, ts.ScriptTarget.ES2022, true, ts.ScriptKind.JS)
    const runtime = new Set(ts.preProcessFile(outputText).importedFiles.map((f) => f.fileName))
    const imports = ts.preProcessFile(text).importedFiles.map(({ fileName }) => ({ specifier: fileName, typeOnly: !runtime.has(fileName), target: resolve(file, fileName) }))
    modules.set(file, { p, imports, js })
  }

// ── links ───────────────────────────────────────────────────────────────────────────────────────────────────────────
// Code blocks and spans are not links; docs/history is kept as it was written.
const markdown = spawnSync('git', ['ls-files', '-co', '--exclude-standard', '*.md'], { cwd: ROOT, encoding: 'utf8' }).stdout.trim().split('\n')
for (const file of markdown.filter((f) => !f.startsWith('docs/history/') && fs.existsSync(path.join(ROOT, f)))) {
  const text = fs.readFileSync(path.join(ROOT, file), 'utf8').replace(/^```[\s\S]*?^```/gm, '').replace(/`[^`\n]*`(?!\])/g, '')
  for (const [, inline, attribute] of text.matchAll(/\]\(([^)\s]+)\)|(?:src|srcset|href)="([^"]+)"/g)) {
    const target = decodeURI((inline ?? attribute).split('#')[0])
    if (!target || /^[a-z]+:/i.test(target)) continue
    const at = target.startsWith('/') ? path.join(ROOT, target) : path.resolve(ROOT, path.dirname(file), target)
    if (!fs.existsSync(at)) fail('links', `${file}: ${target}`)
  }
}

// ── direction, runtime, corpus ──────────────────────────────────────────────────────────────────────────────────────
for (const [file, { p, imports }] of modules)
  for (const { specifier, target } of imports) {
    if (/\.css$/.test(specifier) && specifier.startsWith('@hayzo/styles/')) {
      if (!target) fail('direction', `${rel(file)} imports ${specifier}, which does not exist`)
      continue
    }
    if (specifier.startsWith('.')) {
      if (!target) fail('direction', `${rel(file)} imports '${specifier}', which does not exist`)
      else if (!target.startsWith(packageDir(p.name) + path.sep)) fail(rel(target).startsWith('knowledge/') ? 'corpus' : 'direction', `${rel(file)} leaves its package with '${specifier}'; use the package name`)
      continue
    }
    const [scope, name] = specifier.split('/')
    if (scope === '@hayzo') {
      if (name !== p.name && !p.mayImport.includes(name)) fail('direction', `${rel(file)} imports ${specifier}; @hayzo/${p.name} may import ${p.mayImport.map((n) => `@hayzo/${n}`).join(', ') || 'nothing'}`)
      const { dependencies = {} } = readJson(path.join(packageDir(p.name), 'package.json'))
      if (name !== p.name && !dependencies[`@hayzo/${name}`]) fail('direction', `${rel(file)} imports ${specifier}, but packages/${p.name}/package.json does not depend on it`)
    } else if (p.name === 'react' && /^react(-dom)?(\/|$)/.test(specifier)) continue
    else if (p.node && (specifier.startsWith('node:') || specifier === 'typescript')) continue
    else if (p.peers?.includes(specifier)) continue
    else fail(p.pure ? 'pure' : 'runtime', `${rel(file)} imports '${specifier}'`)
  }
for (const p of PACKAGES) {
  const json = readJson(path.join(packageDir(p.name), 'package.json'))
  for (const dep of [...Object.keys(json.dependencies ?? {}), ...Object.keys(json.optionalDependencies ?? {})]) if (!byName.has(dep)) fail('runtime', `packages/${p.name}/package.json has a runtime dependency on ${dep} (ADR 0003)`)
}

// ── cycles (run-time imports only: a type-only cycle is erased) ─────────────────────────────────────────────────────
const state = new Map()
const trail = []
function visit(file) {
  state.set(file, 'open')
  trail.push(file)
  for (const { target, typeOnly } of modules.get(file).imports) {
    if (typeOnly || !target || !modules.has(target)) continue
    if (state.get(target) === 'open') fail('cycles', [...trail.slice(trail.indexOf(target)), target].map(rel).join(' → '))
    else if (!state.has(target)) visit(target)
  }
  trail.pop()
  state.set(file, 'done')
}
for (const file of modules.keys()) if (!state.has(file)) visit(file)

// ── pure ────────────────────────────────────────────────────────────────────────────────────────────────────────────
const FORBIDDEN = new Set(['window', 'document', 'navigator', 'location', 'localStorage', 'sessionStorage', 'self', 'globalThis', 'setTimeout', 'setInterval', 'setImmediate', 'clearTimeout', 'clearInterval', 'queueMicrotask', 'requestAnimationFrame', 'requestIdleCallback', 'performance', 'fetch', 'XMLHttpRequest', 'process', 'Buffer', 'HTMLElement', 'getComputedStyle'])
for (const [file, { p, js }] of modules) {
  if (!p.pure) continue
  // A local or a parameter called `document` is not the global. Any binding of the name in the file exempts it.
  const bound = new Set()
  const bindings = (node) => {
    if ((ts.isVariableDeclaration(node) || ts.isParameter(node) || ts.isBindingElement(node) || ts.isFunctionDeclaration(node) || ts.isImportSpecifier(node)) && node.name && ts.isIdentifier(node.name)) bound.add(node.name.text)
    ts.forEachChild(node, bindings)
  }
  bindings(js)
  const report = (node, what) => fail('pure', `${rel(file)} uses ${what}: \`${node.parent.getText(js).split('\n')[0].slice(0, 80)}\``)
  const look = (node) => {
    if (ts.isIdentifier(node) && FORBIDDEN.has(node.text) && !bound.has(node.text)) {
      const { parent } = node
      const isName = (ts.isPropertyAccessExpression(parent) && parent.name === node) || ((ts.isPropertyAssignment(parent) || ts.isMethodDeclaration(parent) || ts.isPropertyDeclaration(parent)) && parent.name === node)
      if (!isName) report(node, node.text)
    }
    if (ts.isPropertyAccessExpression(node) && ts.isIdentifier(node.expression)) {
      const name = `${node.expression.text}.${node.name.text}`
      if (name === 'Date.now' || name === 'Math.random') report(node, name)
    }
    if (ts.isNewExpression(node) && node.expression.getText(js) === 'Date' && !node.arguments?.length) report(node, 'the current time')
    ts.forEachChild(node, look)
  }
  look(js)
}

// ── entries, maturity ───────────────────────────────────────────────────────────────────────────────────────────────
for (const p of PACKAGES) {
  const src = path.join(packageDir(p.name), 'src')
  for (const { name } of fs.readdirSync(src, { withFileTypes: true }).filter((e) => e.isDirectory())) {
    const has = ['index.ts', 'index.tsx'].some((f) => fs.existsSync(path.join(src, name, f)))
    if (has && p.managed !== false && !(`./${name}` in p.entries) && !(`./${name}` in p.unpublished)) fail('entries', `packages/${p.name}/src/${name} has an index.ts but scripts/release/packages.mjs does not say whether it is published`)
  }
  for (const [entry, maturity] of Object.entries(p.entries)) {
    if (!existing(path.join(src, entry))) fail('entries', `@hayzo/${p.name}${entry.slice(1)} is listed but packages/${p.name}/src/${entry.slice(2)}/index.ts does not exist`)
    else if (maturity === 'alpha' && entry !== '.') {
      const dir = path.join(src, entry)
      if (!fs.existsSync(path.join(dir, 'README.md'))) fail('maturity', `@hayzo/${p.name}${entry.slice(1)} is alpha without a README.md`)
      if (!walk(dir, (f) => /\.test\.tsx?$/.test(f)).length) fail('maturity', `@hayzo/${p.name}${entry.slice(1)} is alpha without a test`)
    }
  }
}
for (const name of unlistedPackages()) notes.push(`packages/${name} is not listed in scripts/release/packages.mjs: it is not built, checked or published`)

// ── generated ───────────────────────────────────────────────────────────────────────────────────────────────────────
const node = (...args) => spawnSync(process.execPath, args, { cwd: ROOT, encoding: 'utf8' })
const compilers = ['calendar', 'currencies', 'fonts', 'iban', 'phone', 'styles-foundation'].map((n) => [`knowledge/compile/${n}.mjs`, '--check'])
for (const args of [['scripts/gen.mjs', '--check'], ['scripts/release/sync-exports.mjs', '--check'], ['knowledge/tools/notice.mjs', '--check'], ...compilers]) {
  const { status, stderr, stdout } = node(...args)
  if (status !== 0) fail('generated', `${args[0]}: ${(stderr || stdout).trim().split('\n').join('; ')}`)
}
notes.push('bidi-data.ts and shaping-data.ts are not re-generated here: their compiler reads the Unicode Character Database, which is not in the repository')

// ── notices ─────────────────────────────────────────────────────────────────────────────────────────────────────────
for (const { warning, text } of noticeProblems()) if (warning) notes.push(text)
else fail('notices', text)
const blockers = publishingBlockers()
if (blockers.length) notes.push(`${blockers.length} data sources need the owner's decision before publishing (\`node scripts/checks/notices.mjs --blockers\`)`)

for (const note of notes) console.log(`note      ${note}`)
for (const failure of failures) console.error(`FAIL ${failure}`)
console.log(failures.length ? `\n${failures.length} problems in ${modules.size} modules` : `ok        ${modules.size} modules, no problems`)
process.exit(failures.length ? 1 : 0)
