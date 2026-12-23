// Uploads the packed tarballs to npm, in dependency order. Without --publish it only checks and rehearses.
//   node scripts/release/publish.mjs [--tag alpha]            what would be published, and what still blocks it
//   node scripts/release/publish.mjs --tag alpha --publish    for real; refuses outside the release workflow
import { spawnSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import { publishingBlockers } from '../checks/notices.mjs'
import { PACKAGES, packageDir, readJson, ROOT, unlistedPackages } from './packages.mjs'

const real = process.argv.includes('--publish')
const at = process.argv.indexOf('--tag')
const tag = at > 0 ? process.argv[at + 1] : 'alpha'
const tarballs = path.join(ROOT, 'node_modules/.cache/hayzo-release')

const blockers = []
for (const p of PACKAGES) {
  const { version } = readJson(path.join(packageDir(p.name), 'package.json'))
  if (version === '0.0.0') blockers.push(`@hayzo/${p.name} has no version yet: run \`changeset version\``)
  else if (tag === 'latest' && version.includes('-')) blockers.push(`@hayzo/${p.name}@${version} is a pre-release and cannot take the tag "latest"`)
  if (!fs.existsSync(path.join(packageDir(p.name), 'README.md'))) blockers.push(`packages/${p.name} has no README.md; its npm page would be empty`)
}
for (const name of unlistedPackages()) blockers.push(`packages/${name} is not in scripts/release/packages.mjs: add it, or say there why it is not published`)
const undecided = Map.groupBy(publishingBlockers(), (b) => `${b.package}/${b.table}`)
for (const [table, sources] of undecided) blockers.push(`licence decision needed for ${table}: ${sources.map((s) => `${s.source} (${s.licence})`).join('; ')}`)
if (real && !(process.env.GITHUB_ACTIONS && process.env.ACTIONS_ID_TOKEN_REQUEST_URL)) blockers.push('--publish works only in .github/workflows/release.yml, where npm can record provenance')
if (real && !process.env.NODE_AUTH_TOKEN) blockers.push('NPM_TOKEN is not set on the npm-release environment')

for (const b of blockers) console.log(`BLOCKED ${b}`)
if (real && blockers.length) process.exit(1)

const manifest = readJson(path.join(tarballs, 'manifest.json'))
for (const p of PACKAGES) {
  const file = path.join(tarballs, manifest[`@hayzo/${p.name}`].file)
  if (!real) {
    console.log(`would publish ${path.basename(file)} with tag ${tag}`)
    continue
  }
  // A re-run after a half-finished release skips what is already there: npm versions cannot be replaced.
  const { name, version } = readJson(path.join(packageDir(p.name), 'package.json'))
  if (spawnSync('npm', ['view', `${name}@${version}`, 'version'], { encoding: 'utf8' }).stdout.trim() === version) {
    console.log(`already published ${name}@${version}`)
    continue
  }
  const { status } = spawnSync('npm', ['publish', file, '--tag', tag, '--access', 'public', '--provenance'], { stdio: 'inherit' })
  if (status !== 0) process.exit(status ?? 1)
}
if (!real) console.log(blockers.length ? `\nrehearsal only; ${blockers.length} blockers before a real release` : '\nrehearsal only; nothing blocks a real release')
