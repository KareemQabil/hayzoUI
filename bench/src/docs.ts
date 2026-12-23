/**
 * Writes PROMPTS.md and the lists inside FAIRNESS.md from the code, so that they cannot disagree with it.
 *   node bench/src/docs.ts           write
 *   node bench/src/docs.ts --check   fail when a file is out of date
 */
import fs from 'node:fs'
import path from 'node:path'
import { REJECTED } from '../tasks/rejected.ts'
import { TASKS } from '../tasks/index.ts'
import { BENCH, standing, STANDARDS } from './fairness.ts'
import { CONDITIONS, hashOf, promptFor, REPEATS } from './prompts.ts'
import { visible } from './text.ts'

const cell = (text: string): string => visible(text).replace(/\|/g, '\\|')

export function counts(): { core: number; edge: number; unscored: number } {
  const all = TASKS.flatMap((task) => task.cases.map((item) => ({ item, place: standing(task, item) })))
  const scored = (cls: string): number => all.filter((c) => c.place.scored && c.item.cls === cls).length
  return { core: scored('core'), edge: scored('edge'), unscored: all.filter((c) => !c.place.scored).length }
}

export function fairnessLists(): string {
  const { core, edge, unscored } = counts()
  const favours = { hayzo: 'hayzo', others: 'الحلول الأخرى', nobody: 'لا أحد' }
  return [
    `الحالات المحسوبة: **${core + edge}** (${core} أساسية، ${edge} طرفية). المعروضة بلا حساب: **${unscored}**. المستبعدة: **${REJECTED.length}**.`,
    '',
    '### ما يُحسب، لكل مهمة',
    '',
    '| المهمة | أساسية | طرفية | بلا حساب |',
    '|---|---|---|---|',
    ...TASKS.map((task) => {
      const places = task.cases.map((item) => ({ cls: item.cls, scored: standing(task, item).scored }))
      return `| ${task.title.ar} \`${task.id}\` | ${places.filter((p) => p.scored && p.cls === 'core').length} | ${places.filter((p) => p.scored && p.cls === 'edge').length} | ${places.filter((p) => !p.scored).length} |`
    }),
    '',
    '### ما يُعرض ولا يُحسب',
    '',
    '| الحالة | المدخل | السبب في الكود |',
    '|---|---|---|',
    ...TASKS.flatMap((task) =>
      task.cases.flatMap((item) => {
        const place = standing(task, item)
        return place.scored ? [] : [`| ${item.id} | \`${cell(JSON.stringify(item.args ?? item.steps)).slice(0, 160)}\` | ${cell(place.reason)} |`]
      }),
    ),
    '',
    '### ما استُبعد ولماذا',
    '',
    '| الرقم | المهمة | الحالة | السبب | استبعادها في صالح |',
    '|---|---|---|---|---|',
    ...REJECTED.map((r) => `| ${r.id} | \`${r.task}\` | ${cell(r.what)} | ${cell(r.why)} | ${favours[r.favours]} |`),
    '',
    '### المراجع التي يجوز الاستناد إليها',
    '',
    ...Object.entries(STANDARDS).map(([id, s]) => `- \`${id}\`: [${s.title}](${s.url})`),
  ].join('\n')
}

const START = '<!-- generated: bench/src/docs.ts -->'
const END = '<!-- /generated -->'

export function fairnessDocument(current: string): string {
  const [before, rest] = current.split(START)
  const after = rest?.split(END)[1]
  if (before === undefined || after === undefined) throw new Error('FAIRNESS.md has lost its markers')
  return `${before}${START}\n\n${fairnessLists()}\n\n${END}${after}`
}

export function promptsDocument(): string {
  const out = [
    '<div dir="rtl" lang="ar">',
    '',
    '# نصوص الطلبات',
    '',
    'ملف مولَّد من `bench/src/docs.ts`؛ لا يُعدَّل باليد. كل نص هنا هو ما يستلمه الوكيل حرفيًّا، وبصمته SHA-256 تُحفظ في `meta.json`.',
    '',
    '## كيف يُشغَّل القياس',
    '',
    '```bash',
    '# 1. run folders here, and one workspace per task outside the repository',
    'node bench/src/layout.ts init opus56-ar-r1 --model claude-opus-5-6 --lang ar',
    '# 2. one fresh agent per workspace: its working folder is the workspace, its only message is PROMPT.md',
    '# 3. bring the solutions back, then score',
    'node bench/src/layout.ts collect opus56-ar-r1',
    'node bench/src/run.ts opus56-ar-r1',
    '# after all repeats',
    'node bench/src/run.ts --all',
    '```',
    '',
    '- وكيل جديد لكل مهمة ولكل شرط ولكل تكرار: لا ذاكرة مشتركة، ولا ملف `CLAUDE.md` أو `AGENTS.md` من هذا المستودع، ولا أي رسالة قبل الطلب أو بعده.',
    '- لا يُقال للوكيل إن هذا قياس، ولا أن هناك حالات مخفية، ولا تُصحَّح إجابته. ما يكتبه أول مرة هو ما يُقاس.',
    '- **لا يقرأ الوكيل المستودع ولا الحالات.** النص يمنعه من الخروج من مجلده، ومجلده خارج المستودع. راجع سجل كل وكيل: إن فتح ملفًا خارج مجلده فاحذف التشغيل وأعده.',
    '- اكتب عدد الرموز (tokens) في `meta.json` إن عرفته. التاريخ يملؤه الأمر `collect`. وإن لم يكتب الوكيل ملفًا فاملأ `date` باليد: هكذا يُعدّ فاشلًا لا «لم يُجمع بعد».',
    '- لا تحذف مجلد مساحات العمل قبل التقييم: فيه نسخة الحزم المجمّدة التي رآها وكلاء الشرط «ج»، وبها تُقاس حلولهم. ولمساحات العمل مجلد افتراضي في `/tmp`، ويغيّره الخيار `--workspaces`.',
    '- لا تحذف تشغيلًا لأن نتيجته لم تعجبك. ما يُستبعد يُكتب سببه.',
    '',
    `## عدد التكرارات: ${REPEATS} لكل شرط`,
    '',
    `الوكيل لا يكتب الحل نفسه مرتين، فتشغيل واحد لا يقول شيئًا. الرقم ${REPEATS} هو أصغر عدد يجعل اتفاق كل الأزواج على اتجاه واحد أندر من 5% بالمصادفة (½ مرفوعة للقوة ${REPEATS} تساوي ${(100 / 2 ** REPEATS).toFixed(1)}%، باختبار من طرف واحد). المجموع ${TASKS.length} مهام × 3 شروط × ${REPEATS} = ${TASKS.length * 3 * REPEATS} طلبًا قصيرًا لكل نموذج ولغة. ابدأ بلغة واحدة. وإن كان التفاوت بين تشغيلات الشرط الواحد أكبر من الفرق بين الشروط، فالنتيجة «لا فرق ظاهر» وتُكتب هكذا.`,
    '',
    'ثبّت عدد التكرارات قبل أن ترى أي نتيجة.',
    '',
    '</div>',
    '',
  ]
  for (const task of TASKS) {
    out.push(`## \`${task.id}\``, '')
    for (const condition of CONDITIONS) {
      for (const lang of ['ar', 'en'] as const) {
        const prompt = promptFor(task, condition, lang)
        out.push(`### \`${task.id}\` · ${condition} · ${lang}`, '', `\`sha256 ${hashOf(prompt)}\``, '')
        // The rule pack is one file; repeating it 20 times here would hide the prompts.
        const shown = condition === 'B' ? `${prompt.slice(0, prompt.indexOf('\n---\n'))}\n---\n\n[… bench/rule-pack.md, word for word …]\n` : prompt
        out.push('````text', shown.trimEnd(), '````', '')
      }
    }
  }
  return `${out.join('\n').trimEnd()}\n`
}

if (process.argv[1] === import.meta.filename) {
  const fairness = path.join(BENCH, 'FAIRNESS.md')
  const files = [
    { file: fairness, text: fairnessDocument(fs.readFileSync(fairness, 'utf8')) },
    { file: path.join(BENCH, 'PROMPTS.md'), text: promptsDocument() },
  ]
  for (const { file, text } of files) {
    const stale = !fs.existsSync(file) || fs.readFileSync(file, 'utf8') !== text
    if (process.argv.includes('--check')) {
      if (stale) {
        console.error(`${path.basename(file)} is out of date: node bench/src/docs.ts`)
        process.exitCode = 1
      }
    } else if (stale) fs.writeFileSync(file, text)
  }
}
