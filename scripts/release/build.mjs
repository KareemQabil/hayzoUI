// Builds packages to `dist/`: ESM + .d.ts with plain `tsc`, then four small steps tsc does not do.
//   node scripts/release/build.mjs                 every package, in dependency order
//   node scripts/release/build.mjs arabic headless only these (their dependencies must already be built)
//
// After tsc:
//   1. Relative imports get their file name (`./parse` → `./parse.js`, `./money` → `./money/index.js`). Bundlers do not
//      need it; Node ESM does. It is done on the output so the sources keep the extensionless style.
//   2. `'use client'` goes on the modules that use React hooks or context, directly or through a module that does, and on
//      nothing else: contracts, labels and other plain data stay readable from a server component.
//   3. CSS files are copied, and `styles.css` (all recipes in one file) is written.
//   4. Stylesheet imports are dropped from the .d.ts files; they mean nothing there and break strict consumers.
import { spawnSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import ts from 'typescript'
import { PACKAGES, packageDir, pkg, ROOT, walk } from './packages.mjs'

const requested = process.argv.slice(2).filter((a) => !a.startsWith('-'))
requested.forEach(pkg) // rejects unknown names
const queue = PACKAGES.filter((p) => requested.length === 0 || requested.includes(p.name))

/** The specifiers of a module: static imports and exports, `import()`, and `import('…')` types. */
function specifiersOf(source) {
  const found = []
  const visit = (node) => {
    if ((ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) && node.moduleSpecifier) found.push({ node: node.moduleSpecifier, statement: node })
    else if (ts.isCallExpression(node) && node.expression.kind === ts.SyntaxKind.ImportKeyword && node.arguments[0] && ts.isStringLiteral(node.arguments[0])) found.push({ node: node.arguments[0] })
    else if (ts.isImportTypeNode(node) && ts.isLiteralTypeNode(node.argument)) found.push({ node: node.argument.literal })
    ts.forEachChild(node, visit)
  }
  visit(source)
  return found
}

function explicitSpecifier(file, specifier) {
  const target = path.resolve(path.dirname(file), specifier)
  const ext = file.endsWith('.d.ts') ? '.d.ts' : '.js'
  if (/\.tsx?$/.test(specifier)) return explicitSpecifier(file, specifier.replace(/\.tsx?$/, '.js')) // tsc leaves these in .d.ts
  if (fs.existsSync(target) && fs.statSync(target).isFile()) return specifier
  if (specifier.endsWith('.js') && fs.existsSync(target.slice(0, -3) + ext)) return specifier
  if (fs.existsSync(target + ext)) return `${specifier}.js`
  if (fs.existsSync(path.join(target, `index${ext}`))) return `${specifier.replace(/\/$/, '')}/index.js`
  throw new Error(`${path.relative(ROOT, file)}: cannot find the built file for '${specifier}'`)
}

/** Makes relative specifiers explicit and returns what the module imports and re-exports, as written. */
function finish(file) {
  const text = fs.readFileSync(file, 'utf8')
  const source = ts.createSourceFile(file, text, ts.ScriptTarget.ES2022, true, ts.ScriptKind.JS)
  const declaration = file.endsWith('.d.ts')
  const edits = []
  const imports = []
  for (const { node, statement } of specifiersOf(source)) {
    if (declaration && node.text.endsWith('.css')) edits.push([statement.getStart(source), statement.getEnd(), ''])
    else if (node.text.startsWith('.')) {
      const explicit = explicitSpecifier(file, node.text)
      edits.push([node.getStart(source), node.getEnd(), `'${explicit}'`])
      if (!statement || ts.isImportDeclaration(statement)) imports.push(path.resolve(path.dirname(file), explicit))
    } else if (!statement || ts.isImportDeclaration(statement)) imports.push(node.text)
  }
  let next = text
  for (const [start, end, replacement] of edits.sort((x, y) => y[0] - x[0])) next = next.slice(0, start) + replacement + next.slice(end)
  if (next !== text) fs.writeFileSync(file, next)
  return imports
}

/**
 * Client modules: the ones that import React itself (hooks, context, portals), and the ones that import from those.
 * A barrel only re-exports, so it stays neutral and a server component can import a contract through it. A module
 * that merely contains JSX (`react/jsx-runtime`) is neutral too.
 */
function markClientModules(imports) {
  const client = new Set([...imports].filter(([, from]) => from.some((s) => s === 'react' || s === 'react-dom' || s === 'react-dom/client')).map(([file]) => file))
  for (let grew = true; grew; ) {
    grew = false
    for (const [file, from] of imports) {
      if (client.has(file) || !from.some((s) => client.has(s))) continue
      client.add(file)
      grew = true
    }
  }
  for (const file of client) {
    const text = fs.readFileSync(file, 'utf8')
    // On the first line, in front of whatever is there, so every source map line still matches.
    if (!/^\s*(['"])use client\1/.test(text)) fs.writeFileSync(file, `'use client';${text}`)
  }
  return client.size
}

const LAYER_FIRST = 'recipes/layer.css'
function copyCss(name, dist) {
  const src = path.join(packageDir(name), 'src')
  const files = walk(src, (f) => f.endsWith('.css')).map((f) => path.relative(src, f).split(path.sep).join('/'))
  files.sort((a, b) => Number(b === LAYER_FIRST) - Number(a === LAYER_FIRST) || (a < b ? -1 : 1))
  for (const file of files) {
    fs.mkdirSync(path.dirname(path.join(dist, file)), { recursive: true })
    fs.copyFileSync(path.join(src, file), path.join(dist, file))
  }
  const banner = `/* @hayzo/${name} — every recipe in one file. Generated by scripts/release/build.mjs. */\n`
  fs.writeFileSync(path.join(dist, 'styles.css'), banner + files.map((f) => `/* ${f} */\n${fs.readFileSync(path.join(src, f), 'utf8').trim()}\n`).join('\n'))
  fs.writeFileSync(path.join(dist, 'no-css.js'), '// Stands in for a stylesheet where nothing can load one (Node without a bundler).\nexport {}\n')
  return files.length
}

for (const p of queue) {
  const started = Date.now()
  const dir = packageDir(p.name)
  const dist = path.join(dir, 'dist')
  fs.rmSync(dist, { recursive: true, force: true })
  const tsc = spawnSync(process.execPath, [path.join(ROOT, 'node_modules/typescript/bin/tsc'), '-p', path.join(dir, 'tsconfig.build.json'), '--pretty', 'false'], { cwd: ROOT, encoding: 'utf8' })
  if (tsc.status !== 0) {
    console.error(`FAIL @hayzo/${p.name}\n${tsc.stdout}${tsc.stderr}`)
    process.exit(1)
  }
  const outputs = walk(dist, (f) => f.endsWith('.js') || f.endsWith('.d.ts'))
  const imports = new Map(outputs.map((f) => [f, finish(f)]).filter(([f]) => f.endsWith('.js')))
  const client = p.name === 'react' ? markClientModules(imports) : 0
  const css = p.css ? copyCss(p.name, dist) : 0
  const modules = outputs.filter((f) => f.endsWith('.js')).length
  console.log(`ok   @hayzo/${p.name}  ${modules} modules${client ? `, ${client} client` : ''}${css ? `, ${css} stylesheets` : ''}  ${((Date.now() - started) / 1000).toFixed(1)} s`)
}
