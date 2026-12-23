/** What condition C installs: the packages as a user would get them. No tests and no fixtures: some hold our cases. */
import { createHash } from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import { REPO } from './fairness.ts'

const PACKAGES = ['arabic', 'headless', 'react', 'styles', 'tokens']
const LEFT_OUT = /(^|\/)(node_modules|fixtures|testing)(\/|$)|\.test\.tsx?$|(^|\/)[\w-]*(fixtures|harness)\.ts$|tsconfig[\w.]*\.json$/

const filesUnder = (root: string): string[] =>
  (fs.readdirSync(root, { recursive: true }) as string[]).map((file) => file.split(path.sep).join('/')).filter((file) => fs.statSync(path.join(root, file)).isFile())

/** The files of the working tree that would ship, as `[source, path under node_modules]`. */
export function shippedFiles(): [string, string][] {
  return PACKAGES.flatMap((name) => {
    const root = path.join(REPO, 'packages', name)
    return filesUnder(root).filter((file) => !LEFT_OUT.test(file)).map((file): [string, string] => [path.join(root, file), `@hayzo/${name}/${file}`])
  })
}

/** Copies the packages once per run. The tree keeps moving; the run is scored with what its agents saw. */
export function freeze(modules: string): string {
  for (const [from, to] of shippedFiles()) {
    const target = path.join(modules, to)
    fs.mkdirSync(path.dirname(target), { recursive: true })
    fs.copyFileSync(from, target)
  }
  return hashModules(modules)
}

/** One hash over the names and contents of every file under a node_modules folder. */
export function hashModules(modules: string): string {
  const hash = createHash('sha256')
  for (const file of filesUnder(modules).sort()) hash.update(`${file}\0`).update(fs.readFileSync(path.join(modules, file))).update('\0')
  return hash.digest('hex')
}
