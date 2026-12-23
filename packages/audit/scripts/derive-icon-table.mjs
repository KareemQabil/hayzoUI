#!/usr/bin/env node
// Derives the small table of direction-carrying icon names that @hayzo/audit embeds.
// Plain Node, no dependencies, deterministic output.
//
//   HAYZO_KB=/path/to/hayzo-kb/data node packages/audit/scripts/derive-icon-table.mjs
//
// Reads  <corpus>/icons/core-set.json  (authored, needs-review)
// Writes packages/audit/src/generated/directional-icons.ts
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const CORPUS_COMMIT = 'b833d48'
const here = path.dirname(fileURLToPath(import.meta.url))
const corpus = process.env.HAYZO_KB ?? path.resolve(here, '../../../knowledge/data')
const sourceFile = path.join(corpus, 'icons', 'core-set.json')
if (!fs.existsSync(sourceFile)) {
  console.error(`derive-icon-table: ${sourceFile} not found. Set HAYZO_KB to the corpus data directory.`)
  process.exit(2)
}
const record = JSON.parse(fs.readFileSync(sourceFile, 'utf8'))
const confidence = record.provenance.confidence
const concepts = record.data.content.concepts

// Only mirror rules whose icons carry an explicit horizontal direction. Rules such as "document-with-text" or
// "chat-bubbles" are also `auto` in the corpus but would flag every file and message icon; they are left out.
const RULES = [
  'back-forward-navigation',
  'first-last-page',
  'diagonal-arrows',
  'corner-arrows',
  'backspace-delete-backward',
  'undo-redo',
  'reply-forward-mail',
  'send',
  'login-logout-exit',
  'import-export-move',
  'text-indent',
  'sidebar-panel',
  'breadcrumb-tree-connectors',
  'absolute-direction-arrows',
]
// Concepts inside those rules that are not arrows; left out to keep the report quiet.
const SKIP_CONCEPTS = new Set(['timeline', 'webhook', 'picture-in-picture', 'column-insert'])
// corpus set id → key in the generated table
const SETS = { lucide: 'lucide', heroicons: 'heroicons', 'material-symbols': 'material', tabler: 'tabler', phosphor: 'phosphor' }

const pascal = (name) =>
  name
    .split(/[-_]+/)
    .filter(Boolean)
    .map((w) => w[0].toUpperCase() + w.slice(1))
    .join('')

const table = {}
for (const key of Object.values(SETS)) table[key] = {}
let used = 0
for (const c of concepts) {
  if (!RULES.includes(c.mirrorRule)) continue
  if (c.mirror !== 'auto' && c.mirror !== 'never') continue
  if (SKIP_CONCEPTS.has(c.id)) continue
  used++
  for (const [set, key] of Object.entries(SETS)) {
    const icon = c.sources?.[set]
    if (!icon) continue
    const name = pascal(icon)
    ;(table[key][name] ??= []).push(`${c.id}:${c.mirror}`)
  }
}

let out = ''
out += '// GENERATED FILE — do not edit by hand.\n'
out += '// Generator: packages/audit/scripts/derive-icon-table.mjs\n'
out += `// Source:    data/icons/core-set.json (hayzo-kb corpus commit ${CORPUS_COMMIT})\n`
out += `// Corpus confidence for this file: ${confidence}. Every verdict below is unreviewed research, not a verified fact.\n`
out += `// Concepts: ${used}. Mirror rules: ${RULES.length}. Icon names are converted to PascalCase component names.\n`
out += '//\n'
out += '// Value: `concept:verdict` pairs. The same upstream icon can serve two concepts with opposite verdicts\n'
out += '// (lucide chevron-left is both "chevron-start" → auto and "chevron-left" → never), which is why the audit\n'
out += '// reports these icons for review instead of claiming they must be mirrored.\n\n'
out += `export const ICON_TABLE_CONFIDENCE = '${confidence}' as const\n`
out += `export const ICON_TABLE_CORPUS_COMMIT = '${CORPUS_COMMIT}' as const\n\n`
out += 'export const DIRECTIONAL_ICONS: Readonly<Record<string, Readonly<Record<string, readonly string[]>>>> = {\n'
for (const key of Object.keys(table).sort()) {
  out += `  ${key}: {\n`
  for (const name of Object.keys(table[key]).sort()) {
    const pairs = [...new Set(table[key][name])].sort()
    out += `    ${/^[A-Za-z_$][\w$]*$/.test(name) ? name : JSON.stringify(name)}: [${pairs.map((p) => `'${p}'`).join(', ')}],\n`
  }
  out += '  },\n'
}
out += '}\n'

const target = path.resolve(here, '../src/generated/directional-icons.ts')
fs.mkdirSync(path.dirname(target), { recursive: true })
fs.writeFileSync(target, out)
console.log(`derive-icon-table: wrote ${path.relative(process.cwd(), target)} (concepts: ${used})`)
