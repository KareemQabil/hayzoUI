// HTML, Vue, Svelte and Astro files: tags and attributes in the template, embedded <style> and <script> blocks.
import type { FileContext } from '../context.ts'
import { analyzeCss } from '../css/analyze.ts'
import { checkElement } from '../elements.ts'
import { JsRules } from '../js/rules.ts'
import { hasArabicLetters } from '../text.ts'
import { scanTags } from './scan.ts'

export type ScriptAnalyzer = (source: string, fileName: string, baseOffset: number) => void

const NON_JS_SCRIPT = /json|template|importmap|x-shader|text\/html|text\/plain/

export function analyzeMarkup(ctx: FileContext, text: string, analyzeScript: ScriptAnalyzer): void {
  let templateStart = 0
  // Astro front matter is TypeScript.
  if (ctx.file.endsWith('.astro')) {
    const fm = /^---\r?\n([\s\S]*?)\r?\n---/.exec(text)
    if (fm) {
      const start = fm[0].indexOf(fm[1] as string)
      analyzeScript(fm[1] as string, 'frontmatter.ts', start)
      templateStart = fm[0].length
    }
  }
  const body = templateStart === 0 ? text : ' '.repeat(templateStart) + text.slice(templateStart)
  const scan = scanTags(body, { html: true })
  for (const el of scan.elements) {
    checkElement(ctx, el, { kind: 'html', icons: null, inDirectionBranch: false })
  }
  for (const block of scan.blocks) {
    const source = text.slice(block.start, block.end)
    if (source.trim() === '') continue
    if (block.kind === 'style') {
      if (block.lang === 'sass' || block.lang === 'stylus' || block.lang === 'styl') continue
      analyzeCss(ctx, source, { baseOffset: block.start, lineComments: block.lang === 'scss' || block.lang === 'less' })
    } else {
      if (NON_JS_SCRIPT.test(block.lang)) continue
      const ts = /ts|typescript/.test(block.lang)
      analyzeScript(source, ts ? 'embedded.ts' : 'embedded.js', block.start)
    }
  }

  // {{ count }} items (Vue) and {count} items (Svelte, Astro) in template text
  const inAnyBlock = (pos: number): boolean => scan.blocks.some((b) => pos >= b.start && pos < b.end)
  const interpolation = /\{\{?\s*([A-Za-z_$][\w$.]*)\s*\}\}?(\s+[A-Za-z\u0600-\u06FF]{2,})/g
  let im: RegExpExecArray | null
  const countRules = new JsRules(ctx)
  while ((im = interpolation.exec(body))) {
    let k = im.index
    while (k > 0 && /\s/.test(body[k - 1] as string)) k--
    if (body[k - 1] === '=' || inAnyBlock(im.index)) continue
    countRules.onJsxCountNoun(im[1] as string, im.index + im[0].indexOf(im[1] as string), im[2] as string)
  }

  // Text between tags: spaced numbers and mixed digits in Arabic copy.
  if (hasArabicLetters(text)) {
    const rules = new JsRules(ctx)
    const inBlock = (pos: number): boolean => scan.blocks.some((b) => pos >= b.start && pos < b.end)
    const textRe = />([^<>]*[\u0621-\u064A][^<>]*)</g
    let m: RegExpExecArray | null
    while ((m = textRe.exec(body))) {
      const start = m.index + 1
      if (!inBlock(start)) rules.onString(m[1] as string, start, 'jsx-text')
    }
  }
}
