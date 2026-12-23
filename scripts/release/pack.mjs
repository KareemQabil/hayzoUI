// Packs every built package into a tarball exactly as it would be published (`pnpm pack` applies publishConfig and
// replaces `workspace:*`). Nothing is uploaded.
//   node scripts/release/pack.mjs [--out <dir>]      default: node_modules/.cache/hayzo-release/ (ignored by git)
import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import { PACKAGES, packageDir, readJson, ROOT, unlistedPackages } from './packages.mjs'

const at = process.argv.indexOf('--out')
const out = path.resolve(at > 0 ? process.argv[at + 1] : path.join(ROOT, 'node_modules/.cache/hayzo-release'))
fs.rmSync(out, { recursive: true, force: true })
fs.mkdirSync(out, { recursive: true })

const manifest = {}
for (const p of PACKAGES) {
  const dir = packageDir(p.name)
  if (!fs.existsSync(path.join(dir, 'dist/index.js'))) throw new Error(`@hayzo/${p.name} is not built — run \`node scripts/release/build.mjs\``)
  execFileSync('pnpm', ['pack', '--pack-destination', out], { cwd: dir, stdio: ['ignore', 'ignore', 'inherit'] })
  const file = `hayzo-${p.name}-${readJson(path.join(dir, 'package.json')).version}.tgz`
  const { size } = fs.statSync(path.join(out, file))
  const listing = execFileSync('tar', ['-tzf', path.join(out, file)], { encoding: 'utf8' }).trim().split('\n')
  const leaked = listing.filter((f) => /\.test\.|\/(testing|fixtures|__tests__)\/|-fixtures\.|\/knowledge\/|\.tsbuildinfo$/.test(f))
  if (leaked.length) throw new Error(`@hayzo/${p.name} would publish files it must not:\n  ${leaked.join('\n  ')}`)
  manifest[`@hayzo/${p.name}`] = { file, bytes: size, files: listing.length }
  console.log(`${file.padEnd(36)} ${(size / 1024).toFixed(0).padStart(5)} KB  ${listing.length} files`)
}
fs.writeFileSync(path.join(out, 'manifest.json'), `${JSON.stringify(manifest, null, 2)}\n`)
for (const name of unlistedPackages()) console.log(`note: packages/${name} is not in scripts/release/packages.mjs, so it was not built or packed`)
