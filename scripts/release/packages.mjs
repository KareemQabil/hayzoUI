// What each package publishes. The one place that says which entry points exist outside this repository and how
// mature each one is; `sync-exports.mjs` writes it into packages/*/package.json and the checks enforce it.
//
// maturity  alpha         unit-verified, with documented limits (the folder has a README and tests; checked)
//           experimental  works in our tests, shape still moving, or not documented on its own yet
// Nothing is beta or stable: that needs a browser matrix and a manual assistive-technology pass (AGENTS.md).
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..')

const all = (maturity, ...names) => Object.fromEntries(names.map((n) => [`./${n}`, maturity]))

/** In dependency order: a package only depends on the ones above it. */
export const PACKAGES = [
  {
    name: 'arabic',
    pure: true,
    mayImport: [],
    description: 'Arabic language and data logic: digits, numbers, money, phones, IBAN, dates, plurals, search and mixed-direction text. No dependencies, no DOM.',
    keywords: ['arabic', 'i18n', 'rtl', 'bidi', 'numbers', 'money', 'hijri', 'phone', 'iban', 'plural'],
    entries: {
      '.': 'alpha',
      ...all('alpha', 'bidi', 'date', 'iban', 'list', 'messages', 'money', 'names', 'number', 'phone', 'plural', 'security', 'shaping', 'text'),
      ...all('experimental', 'escpos', 'extract', 'identity', 'quantity'),
    },
    /** Folders that have an index.ts but are not published, with the reason. */
    unpublished: {},
  },
  {
    name: 'headless',
    pure: true,
    mayImport: ['arabic'],
    description: 'Framework-free behaviour engines: collection, selection, keyboard, typeahead, listbox, combobox, menu, calendar, table, form and more.',
    keywords: ['headless', 'a11y', 'keyboard', 'rtl', 'arabic', 'combobox', 'table', 'form'],
    entries: {
      '.': 'alpha',
      ...all('alpha', 'calendar', 'collection', 'combobox', 'disclosure', 'form', 'keyboard', 'listbox', 'menu', 'numeric-input', 'otp', 'pagination', 'range', 'selection', 'stepper', 'table', 'toast', 'tree', 'typeahead', 'virtual'),
      ...all('experimental', 'fit', 'trace'),
    },
    unpublished: {},
  },
  {
    name: 'tokens',
    pure: true,
    mayImport: [],
    description: 'Design token engine: layers, resolution, validation, provenance, CSS variables and colour contrast.',
    keywords: ['design-tokens', 'theming', 'css-variables', 'contrast'],
    entries: { '.': 'alpha', ...all('alpha', 'color'), ...all('experimental', 'foundations', 'integration') },
    unpublished: { './engine': 'the same exports as the package root' },
  },
  {
    name: 'styles',
    pure: false,
    mayImport: ['tokens'],
    description: 'The hayzoUI style catalogue: token layers, visual systems, brands, contexts, Arabic typography, and the CSS recipes.',
    keywords: ['css', 'design-tokens', 'arabic', 'typography', 'rtl'],
    css: true,
    entries: { '.': 'experimental', ...all('alpha', 'typography') },
    unpublished: {},
  },
  {
    name: 'experience',
    pure: true,
    mayImport: ['arabic'],
    description: 'Experience grammar: describe a task as data, compose it into a layout, check it and explain it.',
    keywords: ['ux', 'composition', 'grammar', 'arabic'],
    entries: { '.': 'experimental', ...all('experimental', 'check', 'explain', 'grammar', 'hierarchy', 'rules', 'task', 'tasks') },
    unpublished: {},
  },
  {
    name: 'react',
    pure: false,
    mayImport: ['arabic', 'headless', 'tokens', 'styles', 'experience'],
    description: 'React components and hooks where Arabic is the default: numbers, money, dates, right-to-left keyboard and mixed text.',
    keywords: ['react', 'react-component', 'arabic', 'rtl', 'a11y', 'components'],
    entries: { '.': 'experimental', './experience': 'experimental' },
    unpublished: {
      './components': 'the same exports as the package root',
      './internal': 'for authors of components inside this package',
      './testing': 'the component gates; imports vitest and jsdom',
    },
  },
  {
    // Owned by the audit work: it carries its own package.json and build config. The pipeline builds and packs it as is.
    name: 'audit',
    pure: false,
    mayImport: ['arabic'],
    node: true,
    managed: false,
    entries: { '.': 'alpha' },
    unpublished: {},
  },
  {
    // Carries its own package.json and build config, like audit.
    name: 'probe',
    pure: false,
    mayImport: [],
    node: true,
    // An optional peer: the browser driver stays the project's own choice of version.
    peers: ['playwright-core'],
    managed: false,
    entries: { '.': 'alpha' },
    unpublished: {},
  },
]

export const pkg = (name) => {
  const found = PACKAGES.find((p) => p.name === name)
  if (!found) throw new Error(`unknown package "${name}". Known: ${PACKAGES.map((p) => p.name).join(', ')}`)
  return found
}
export const packageDir = (name) => path.join(ROOT, 'packages', name)
export const readJson = (file) => JSON.parse(fs.readFileSync(file, 'utf8'))

/** Every file under `dir` (absolute paths, sorted), skipping node_modules. */
export function walk(dir, keep = () => true) {
  if (!fs.existsSync(dir)) return []
  return fs
    .readdirSync(dir, { withFileTypes: true })
    .sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0))
    .flatMap((e) => {
      const full = path.join(dir, e.name)
      if (e.isDirectory()) return e.name === 'node_modules' ? [] : walk(full, keep)
      return keep(full) ? [full] : []
    })
}

/** Packages that exist in packages/ but are not described above. Being unlisted is reported, never silent. */
export const unlistedPackages = () =>
  fs
    .readdirSync(path.join(ROOT, 'packages'))
    .filter((d) => fs.existsSync(path.join(packageDir(d), 'package.json')) && !PACKAGES.some((p) => p.name === d))

/** `./number` → `dist/number/index`, without an extension. */
export const distStem = (entry) => (entry === '.' ? 'dist/index' : `dist/${entry.slice(2)}/index`)
