// The public surface of every package as text: docs/api/<package>.txt, read from the built .d.ts files.
//   node scripts/checks/api.mjs            exit 1 when the surface differs from the committed report
//   node scripts/checks/api.mjs --update   write the reports (review the diff: it is the API change)
//
// Each entry point lists every exported name with its full type. A type that an export mentions but the entry point
// does not export is printed too, under "not exported": changing it changes what a consumer sees.
import fs from 'node:fs'
import path from 'node:path'
import ts from 'typescript'
import { distStem, PACKAGES, packageDir, ROOT } from '../release/packages.mjs'

const update = process.argv.includes('--update')
const printer = ts.createPrinter({ removeComments: true, newLine: ts.NewLineKind.LineFeed })

const paths = Object.fromEntries(
  PACKAGES.flatMap((p) => Object.keys(p.entries).map((e) => [`@hayzo/${p.name}${e.slice(1)}`, [path.join(packageDir(p.name), `${distStem(e)}.d.ts`)]])),
)
const files = Object.values(paths).flat()
const missing = files.filter((f) => !fs.existsSync(f))
if (missing.length) {
  console.error(`not built: ${path.relative(ROOT, missing[0])}${missing.length > 1 ? ` and ${missing.length - 1} more` : ''} — run \`node scripts/release/build.mjs\``)
  process.exit(1)
}
const program = ts.createProgram(files, { module: ts.ModuleKind.ESNext, moduleResolution: ts.ModuleResolutionKind.Bundler, target: ts.ScriptTarget.ES2022, lib: ['lib.es2022.d.ts', 'lib.dom.d.ts', 'lib.dom.iterable.d.ts'], jsx: ts.JsxEmit.ReactJSX, strict: true, skipLibCheck: true, noEmit: true, types: ['node'], typeRoots: [path.join(ROOT, 'node_modules/@types')], paths })
const checker = program.getTypeChecker()
const original = (symbol) => (symbol.flags & ts.SymbolFlags.Alias ? checker.getAliasedSymbol(symbol) : symbol)
const KIND = [
  [ts.SymbolFlags.Class, 'class'], [ts.SymbolFlags.Function, 'function'], [ts.SymbolFlags.Interface, 'interface'],
  [ts.SymbolFlags.TypeAlias, 'type'], [ts.SymbolFlags.Enum, 'enum'], [ts.SymbolFlags.Variable, 'const'],
]
const kindOf = (symbol) => KIND.find(([flag]) => symbol.flags & flag)?.[1] ?? 'other'

function printed(symbol, name) {
  const texts = symbol.declarations.map((declaration) => {
    // `const a: T` is a declaration inside a statement; print the statement's text without its neighbours.
    const text = printer.printNode(ts.EmitHint.Unspecified, declaration, declaration.getSourceFile())
    return (ts.isVariableDeclaration(declaration) ? `const ${text}` : text).replace(/^export (default )?/, '').replace(/^declare /, '')
  })
  const own = symbol.getName()
  return texts.map((t) => t.trimEnd()).join('\n') + (own !== name && own !== 'default' ? `\n  (declared as ${own})` : '')
}

/** Types an export mentions that come from our packages. */
function mentioned(symbol) {
  const found = new Set()
  const visit = (node) => {
    if (ts.isIdentifier(node)) {
      const target = checker.getSymbolAtLocation(node)
      if (target) {
        const real = original(target)
        const file = real.declarations?.[0]?.getSourceFile().fileName ?? ''
        const topLevel = real.declarations?.some((d) => ts.isSourceFile(d.parent) || ts.isVariableDeclaration(d))
        if (topLevel && file.startsWith(path.join(ROOT, 'packages')) && !file.includes('/node_modules/')) found.add(real)
      }
    }
    ts.forEachChild(node, visit)
  }
  symbol.declarations.forEach(visit)
  found.delete(symbol)
  return found
}

let stale = 0
for (const p of PACKAGES) {
  const lines = [
    `@hayzo/${p.name} — public API. Generated from the built .d.ts by scripts/checks/api.mjs; do not edit.`,
    'After an intended change: node scripts/release/build.mjs && node scripts/checks/api.mjs --update',
  ]
  let count = 0
  const ownDist = path.join(packageDir(p.name), 'dist')
  for (const [entry, maturity] of Object.entries(p.entries)) {
    const source = program.getSourceFile(path.join(packageDir(p.name), `${distStem(entry)}.d.ts`))
    const module = source && checker.getSymbolAtLocation(source)
    const exported = new Map((module ? checker.getExportsOfModule(module) : []).map((s) => [s.getName(), original(s)]).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)))
    lines.push('', '='.repeat(100), `@hayzo/${p.name}${entry.slice(1)}   [${maturity}]   ${exported.size} exports`, '='.repeat(100))
    const isPublic = new Set(exported.values())
    const hidden = new Set()
    const queue = [...isPublic]
    for (let symbol = queue.pop(); symbol; symbol = queue.pop())
      for (const other of mentioned(symbol)) {
        // Another package's types are in that package's own report.
        if (isPublic.has(other) || hidden.has(other) || !other.declarations[0].getSourceFile().fileName.startsWith(ownDist)) continue
        hidden.add(other)
        queue.push(other)
      }
    for (const [name, symbol] of exported) lines.push('', `[${kindOf(symbol)}] ${name}`, printed(symbol, name))
    const rest = [...hidden].map((s) => [s.getName(), s]).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
    if (rest.length) lines.push('', '-- mentioned above, not exported --')
    for (const [name, symbol] of rest) lines.push('', `[${kindOf(symbol)}] ${name}`, printed(symbol, name))
    count += exported.size
  }
  const report = `${lines.join('\n')}\n`
  const file = path.join(ROOT, `docs/api/${p.name}.txt`)
  const before = fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : ''
  if (before === report) {
    console.log(`ok     @hayzo/${p.name}  ${Object.keys(p.entries).length} entry points, ${count} exports`)
    continue
  }
  if (update) {
    fs.mkdirSync(path.dirname(file), { recursive: true })
    fs.writeFileSync(file, report)
    console.log(`wrote  docs/api/${p.name}.txt  ${count} exports`)
    continue
  }
  stale++
  const names = (text) => new Set(text.split('\n').filter((l) => /^\[(class|function|interface|type|enum|const|other)\] /.test(l)))
  const [a, b] = [names(before), names(report)]
  console.error(`CHANGED @hayzo/${p.name}: the public surface differs from docs/api/${p.name}.txt`)
  for (const line of [...a].filter((l) => !b.has(l)).slice(0, 20)) console.error(`  removed ${line}`)
  for (const line of [...b].filter((l) => !a.has(l)).slice(0, 20)) console.error(`  added   ${line}`)
  const old = new Set(before.split('\n'))
  for (const line of report.split('\n').filter((l) => l.trim() && !old.has(l)).slice(0, 10)) console.error(`  now     ${line.trim().slice(0, 160)}`)
}
if (stale) {
  console.error('\nIf the change is intended, run `node scripts/checks/api.mjs --update`, commit the report, and add a changeset.')
  process.exit(1)
}
