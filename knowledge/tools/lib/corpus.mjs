/**
 * knowledge/tools/lib/corpus.mjs — the one loader of the imported corpus, shared by the validator, the notice
 * generator and the graph builder. Plain Node, no dependencies, read-only.
 */
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

export const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', '..')
export const KNOWLEDGE = path.join(REPO, 'knowledge')
/** Roots that hold corpus records. `reference` is regulatory research that no compiler may read. */
export const RECORD_ROOTS = ['data', 'reference']

export const posix = (p) => p.split(path.sep).join('/')

export function walk(dir, out = []) {
  if (!fs.existsSync(dir)) return out
  const stat = fs.statSync(dir)
  if (stat.isFile()) {
    out.push(dir)
    return out
  }
  for (const entry of fs.readdirSync(dir).sort()) walk(path.join(dir, entry), out)
  return out
}

/**
 * Every corpus record under the given targets (default: all of knowledge/data and knowledge/reference).
 * A record is `{ rel, dataset, bytes, doc, error }` — `rel` and `dataset` are relative to knowledge/, and
 * `error` is set instead of `doc` when the file is not valid JSON.
 */
export function loadRecords(targets = RECORD_ROOTS.map((r) => path.join(KNOWLEDGE, r))) {
  // Directories the manifest marks as `report` hold files of the corpus branch that are not records.
  const reports = readManifest()
    .directories.filter((d) => d.use === 'report')
    .map((d) => `${d.path.replace(/^knowledge\//, '')}/`)
  const records = []
  for (const target of targets) {
    for (const file of walk(target)) {
      if (!file.endsWith('.json')) continue
      const rel = posix(path.relative(KNOWLEDGE, file))
      if (reports.some((prefix) => rel.startsWith(prefix))) continue
      const bytes = fs.readFileSync(file)
      const record = { rel, dataset: path.posix.dirname(rel), bytes: bytes.length, doc: null, error: null }
      try {
        record.doc = JSON.parse(bytes.toString('utf8'))
      } catch (error) {
        record.error = error.message
      }
      records.push(record)
    }
  }
  return records
}

export function readManifest() {
  return JSON.parse(fs.readFileSync(path.join(KNOWLEDGE, 'MANIFEST.json'), 'utf8'))
}

/**
 * Calls `visit(source, pointer, level)` for every licensed thing a record names. Levels:
 *   file     an entry of provenance.sources
 *   nested   a source cited inside the record (field provenance, claims, external files)
 *   subject  a licensed work the record describes rather than cites (`data.system` of a token reference)
 */
export function eachSource(doc, visit) {
  // A malformed entry (not an object, or without a licence string) is the schema's to report, not ours to visit.
  const sources = Array.isArray(doc.provenance?.sources) ? doc.provenance.sources : []
  for (const [i, source] of sources.entries()) {
    if (source !== null && typeof source === 'object' && typeof source.license === 'string') visit(source, `/provenance/sources/${i}`, 'file')
  }
  const seen = (value, pointer) => {
    if (Array.isArray(value)) value.forEach((item, i) => seen(item, `${pointer}/${i}`))
    else if (value && typeof value === 'object') {
      if (typeof value.license === 'string' && typeof value.name === 'string' && typeof value.url === 'string') {
        visit(value, pointer, pointer.includes('/sources/') || 'retrievedAt' in value ? 'nested' : 'subject')
      }
      for (const [key, child] of Object.entries(value)) seen(child, `${pointer}/${key}`)
    }
  }
  seen(doc.data, '/data')
}

/** Writes a generated text file only when its content changed. Returns true when it wrote. */
export function writeIfChanged(file, text) {
  if (fs.existsSync(file) && fs.readFileSync(file, 'utf8') === text) return false
  fs.mkdirSync(path.dirname(file), { recursive: true })
  fs.writeFileSync(file, text)
  return true
}
