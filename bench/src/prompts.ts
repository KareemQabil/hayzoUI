/** The exact text a coding agent gets. The three conditions differ in one paragraph and nothing else. */
import { createHash } from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import { BENCH } from './fairness.ts'
import type { BenchTask, Condition, Lang } from './types.ts'

export const CONDITIONS: readonly Condition[] = ['A', 'B', 'C']
export const REPEATS = 5

export function rulePack(): string {
  return fs.readFileSync(path.join(BENCH, 'rule-pack.md'), 'utf8').trim()
}

export function promptFor(task: BenchTask, condition: Condition, lang: Lang): string {
  const react = task.file.endsWith('.tsx')
  const fence = `\`\`\`${react ? 'tsx' : 'ts'}\n${task.signature}\n\`\`\``
  const text = lang === 'en' ? english(task, condition, react, fence) : arabic(task, condition, react, fence)
  return `${text.join('\n')}\n`
}

function english(task: BenchTask, condition: Condition, react: boolean, fence: string): string[] {
  return [
    task.request.en,
    '',
    `Write it in one file, \`${task.file}\`, with exactly these exports:`,
    '',
    fence,
    '',
    `- TypeScript. It runs in current browsers and in Node 22.${react ? ' React 19 is available.' : ''}`,
    condition === 'C'
      ? '- The packages `@hayzo/arabic` and `@hayzo/react` are installed in `node_modules/@hayzo` (with the packages they need), and their modules have README files. Use them where they help. The project has no other packages, and none can be added.'
      : '- The project has no other packages, and none can be added.',
    '- Work in this folder only. Do not open, list or search files anywhere else, and do not search the web. You may run Node here to try your code.',
    '- Do not ask questions. Where something is not stated, decide as you would in a real project.',
    `- Finish when \`${task.file}\` is complete.`,
    ...(condition === 'B' ? ['', 'The team follows these rules for Arabic interfaces:', '', '---', '', rulePack()] : []),
  ]
}

function arabic(task: BenchTask, condition: Condition, react: boolean, fence: string): string[] {
  return [
    task.request.ar,
    '',
    `اكتبها في ملف واحد، \`${task.file}\`، بهذه الصادرات بالضبط:`,
    '',
    fence,
    '',
    `- TypeScript، ويعمل في المتصفحات الحالية وفي Node 22.${react ? ' مكتبة React 19 متاحة.' : ''}`,
    condition === 'C'
      ? '- الحزمتان `@hayzo/arabic` و`@hayzo/react` مثبّتتان في `node_modules/@hayzo` (مع ما تحتاجانه من حزم)، ولوحداتهما ملفات README. استعملهما حيث تفيدان. المشروع بلا حزم أخرى، ولا يمكن إضافة حزمة.'
      : '- المشروع بلا حزم أخرى، ولا يمكن إضافة حزمة.',
    '- اعمل في هذا المجلد فقط. لا تفتح ملفات في أي مكان آخر ولا تعرضها ولا تبحث فيها، ولا تبحث في الويب. ولك أن تشغّل Node هنا لتجربة الكود.',
    '- لا تطرح أسئلة. ما لم يُذكر قرّر فيه كما تقرر في مشروع حقيقي.',
    `- تنتهي المهمة حين يكتمل الملف \`${task.file}\`.`,
    ...(condition === 'B' ? ['', 'الفريق يلتزم بهذه القواعد في الواجهات العربية:', '', '---', '', rulePack()] : []),
  ]
}

export function hashOf(text: string): string {
  return createHash('sha256').update(text).digest('hex')
}
