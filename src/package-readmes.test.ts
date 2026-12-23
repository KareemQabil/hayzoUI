// Every ```ts example in these package READMEs that is followed by a ```text block is run, and what it prints is
// compared with that block.
import fs from 'node:fs'
import path from 'node:path'
import { formatWithOptions } from 'node:util'
import ts from 'typescript'
import { expect, test } from 'vitest'

const modules = import.meta.glob(['../packages/{arabic,headless,tokens}/src/index.ts', '../packages/{arabic,headless,tokens}/src/*/index.ts'])
const root = path.resolve(import.meta.dirname, '..')

async function run(code: string) {
  const js = ts.transpileModule(code, { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext } }).outputText
  const imports: Record<string, unknown> = {}
  for (const [, name, entry] of js.matchAll(/from ['"]@hayzo\/(\w+)(?:\/([\w-]+))?['"]/g)) {
    const file = `../packages/${name}/src/${entry ? `${entry}/` : ''}index.ts`
    imports[`@hayzo/${name}${entry ? `/${entry}` : ''}`] = await modules[file]!()
  }
  const printed: string[] = []
  const body = js.replace(/import (\{[^}]*\}) from (['"][^'"]+['"]);?/g, (_, names: string, from: string) => `const ${names.replace(/ as /g, ': ')} = imports[${from}];`).replace(/^export \{\};?$/m, '')
  await new Function('imports', 'console', `return (async () => {${body}\n})()`)(imports, { log: (...args: unknown[]) => printed.push(formatWithOptions({}, ...args)) })
  return printed.join('\n')
}

for (const [i, name] of ['arabic', 'headless', 'tokens'].entries())
  test(`RDM-0${i + 4} the examples in the ${name} README print what the README shows`, async () => {
    const readme = fs.readFileSync(path.join(root, 'packages', name, 'README.md'), 'utf8')
    const examples = [...readme.matchAll(/```ts\n([\s\S]*?)```\s*```text\n([\s\S]*?)```/g)]
    expect(examples.length).toBeGreaterThan(0)
    const clean = (text: string) => text.replace(/\u00a0|\u202f/g, ' ').trim()
    for (const [, code, output] of examples) expect(clean(await run(code as string))).toBe(clean(output as string))
  })
