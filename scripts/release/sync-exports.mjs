// Writes the published face of each package (publishConfig, files, sideEffects, metadata) into packages/*/package.json
// from scripts/release/packages.mjs. The workspace `exports` stay pointed at src/ and are not touched.
//   node scripts/release/sync-exports.mjs           write
//   node scripts/release/sync-exports.mjs --check   exit 1 when something differs
import fs from 'node:fs'
import path from 'node:path'
import { distStem, PACKAGES, packageDir } from './packages.mjs'

const check = process.argv.includes('--check')
const REPOSITORY = 'https://github.com/KareemQabil/hayzoUI'

// How a recipe resolves, in order:
//   hayzo-no-css  opt-in, for a project that loads `@hayzo/styles/styles.css` itself
//   module        every bundler (Vite, webpack, Rollup, esbuild, Turbopack) → the real stylesheet
//   node          plain Node without a bundler (SSR with externals, Vitest, scripts) → an empty module
//   default       anything else → the real stylesheet
const recipe = (glob) => ({
  'hayzo-no-css': './dist/no-css.js',
  module: `./dist/${glob}`,
  node: './dist/no-css.js',
  default: `./dist/${glob}`,
})

function publishedExports(p) {
  const out = {}
  for (const entry of Object.keys(p.entries)) out[entry] = { types: `./${distStem(entry)}.d.ts`, default: `./${distStem(entry)}.js` }
  if (p.css) {
    out['./styles.css'] = './dist/styles.css'
    out['./recipes/*.css'] = recipe('recipes/*.css')
    out['./components/*.css'] = recipe('components/*.css')
  }
  out['./package.json'] = './package.json'
  return out
}

let stale = 0
for (const p of PACKAGES) {
  if (p.managed === false) continue
  const file = path.join(packageDir(p.name), 'package.json')
  const before = fs.readFileSync(file, 'utf8')
  const json = JSON.parse(before)
  const { name, version, exports, dependencies, peerDependencies, peerDependenciesMeta, optionalDependencies } = json
  const next = {
    name,
    version,
    description: p.description,
    keywords: p.keywords,
    type: 'module',
    license: 'MIT',
    repository: { type: 'git', url: `git+${REPOSITORY}.git`, directory: `packages/${p.name}` },
    homepage: `${REPOSITORY}/tree/main/packages/${p.name}#readme`,
    bugs: `${REPOSITORY}/issues`,
    // CSS is the only side effect. The per-entry size check would show a wrong claim here as a jump.
    sideEffects: p.css || p.name === 'react' ? ['**/*.css'] : false,
    exports,
    files: ['dist', 'NOTICE.md'],
    scripts: { build: `node ../../scripts/release/build.mjs ${p.name}` },
    publishConfig: { access: 'public', provenance: true, exports: publishedExports(p) },
    ...(p.pure ? { engines: { node: '>=20' } } : {}),
    ...(dependencies ? { dependencies } : {}),
    ...(peerDependencies ? { peerDependencies } : {}),
    ...(peerDependenciesMeta ? { peerDependenciesMeta } : {}),
    ...(optionalDependencies ? { optionalDependencies } : {}),
  }
  const after = `${JSON.stringify(next, null, 2)}\n`
  if (after === before) continue
  if (check) {
    console.error(`stale: packages/${p.name}/package.json — run \`node scripts/release/sync-exports.mjs\``)
    stale++
  } else {
    fs.writeFileSync(file, after)
    console.log(`wrote packages/${p.name}/package.json`)
  }
}
if (stale) process.exit(1)
