import { writeFileSync } from 'node:fs'
import path from 'node:path'
import { ProbeError } from './errors.ts'
import { probe } from './probe.ts'
import { formatHtml } from './report/html.ts'
import { formatJson } from './report/json.ts'
import { formatText } from './report/text.ts'
import { RULES } from './rules.ts'
import type { Lang, ProbeOptions, Viewport } from './types.ts'
import { VERSION } from './version.ts'

const HELP = {
  en: `hayzo-probe <url> [options]

  --lang ar|en           Language of the report. Default ar.
  --html <file>          One HTML file with pictures, ready to send.
  --json <file|->        Everything as data, with a fix brief per finding. "-" prints it instead of the report.
  --only <id[,id]>       Only these rules or areas: HZP-INP-001, INP, REN.
  --pages <n>            Follow links of the same origin, up to n pages. Default 1.
  --viewport <WxH[,…]>   Sizes to open the page at. Default 1280x800,390x844. Fields are tried at the first one.
  --time <seconds>       Time limit of the whole run. Default 120.
  --fail-on <level>      proven (default), likely, any, never: what makes the exit code 1.
  --storage-state <file> Playwright storage state, for a page behind a login. Read only.
  --browser <path>       Chromium to use.
  --explore              Also open menus and dialogs whose label does not look like an action.
  --allow-writes         Let non-GET requests, WebSockets and submits through. Only on a disposable environment.
  --list-rules           Print the rules.
  --help, --version

Exit codes: 0 nothing at that level, 1 findings, 2 wrong usage, 3 the page or the browser could not be opened.
`,
  ar: `الاستخدام: ‎hayzo-probe <url> [options]‎

  ‎--lang ar|en‎            لغة التقرير. الافتراضي ar.
  ‎--html <file>‎           ملف HTML واحد فيه الصور، جاهز للإرسال.
  ‎--json <file|->‎         النتائج كلها بيانات، ومع كل نتيجة بيانات إصلاحها. والعلامة - تطبعها بدل التقرير.
  ‎--only <id[,id]>‎        هذه القواعد أو المجالات فقط: HZP-INP-001 أو INP أو REN.
  ‎--pages <n>‎             تتبّع روابط الموقع نفسه حتى n صفحة. الافتراضي 1.
  ‎--viewport <WxH[,…]>‎    مقاسات فتح الصفحة. الافتراضي 1280x800,390x844. وتُجرَّب الحقول في الأول.
  ‎--time <seconds>‎        الحد الزمني للتشغيل كله. الافتراضي 120.
  ‎--fail-on <level>‎       ما يجعل رمز الخروج 1:‏ proven (الافتراضي) أو likely أو any أو never.
  ‎--storage-state <file>‎  ملف حالة دخول من Playwright لصفحة تحتاج دخولًا. للقراءة فقط.
  ‎--browser <path>‎        مسار Chromium.
  ‎--explore‎               افتح أيضًا القوائم والحوارات التي لا يوحي اسمها بإجراء.
  ‎--allow-writes‎          اسمح بالطلبات غير GET وبالإرسال. لبيئة يمكن التخلص منها فقط.
  ‎--list-rules‎            اطبع القواعد.
  ‎--help‎ و‎--version‎

رموز الخروج: 0 لا نتائج بهذا المستوى، 1 توجد نتائج، 2 استخدام خاطئ، 3 تعذّر فتح الصفحة أو المتصفح.
`,
} as const

export interface CliIo {
  stdout: (s: string) => void
  stderr: (s: string) => void
  isTTY: boolean
  env: Record<string, string | undefined>
}

const processIo: CliIo = { stdout: (s) => void process.stdout.write(s), stderr: (s) => void process.stderr.write(s), isTTY: process.stdout.isTTY === true, env: process.env }

type FailOn = 'proven' | 'likely' | 'any' | 'never'

interface Parsed {
  url: string | null
  lang: Lang
  html: string | null
  json: string | null
  failOn: FailOn
  mode: 'run' | 'help' | 'version' | 'rules'
  options: ProbeOptions
}

function parse(argv: readonly string[]): Parsed {
  const out: Parsed = { url: null, lang: 'ar', html: null, json: null, failOn: 'proven', mode: 'run', options: {} }
  const o = out.options
  // The language is read first, so that an error about another option is already in it.
  if (argv[argv.indexOf('--lang') + 1] === 'en' && argv.includes('--lang')) out.lang = 'en'
  for (let i = 0; i < argv.length; i++) {
    const [flag = '', inline] = argv[i]!.startsWith('--') ? (argv[i]!.split(/=(.*)/s) as [string, string?]) : [argv[i]!]
    const bad = (): never => {
      throw new ProbeError('HZP-E006', argv[i])
    }
    const value = (): string => inline ?? (argv[i + 1] !== undefined && (argv[i + 1] === '-' || !argv[i + 1]!.startsWith('--')) ? argv[++i]! : bad())
    const number = (): number => {
      const n = Number(value())
      return Number.isFinite(n) && n > 0 ? n : bad()
    }
    switch (flag) {
      case '--help': case '-h': out.mode = 'help'; break
      case '--version': out.mode = 'version'; break
      case '--list-rules': out.mode = 'rules'; break
      case '--lang': { const v = value(); out.lang = v === 'ar' || v === 'en' ? v : bad(); break }
      case '--html': out.html = value(); break
      case '--json': out.json = value(); break
      case '--only': o.only = value().split(',').filter(Boolean); break
      case '--pages': o.maxPages = Math.floor(number()); break
      case '--time': o.timeLimitMs = number() * 1000; break
      case '--fail-on': { const v = value(); out.failOn = v === 'proven' || v === 'likely' || v === 'any' || v === 'never' ? v : bad(); break }
      case '--storage-state': o.storageState = value(); break
      case '--browser': o.executablePath = value(); break
      case '--explore': o.explore = true; break
      case '--allow-writes': o.allowWrites = true; break
      case '--viewport':
        o.viewports = value().split(',').map((v): Viewport => {
          const m = /^(\d{2,5})[x×](\d{2,5})$/.exec(v)
          return m ? { width: Number(m[1]), height: Number(m[2]) } : bad()
        })
        break
      default:
        if (flag.startsWith('-') || out.url !== null) bad()
        out.url = flag
    }
  }
  return out
}

export async function main(argv: readonly string[], io: CliIo = processIo): Promise<number> {
  let lang: Lang = argv.includes('en') ? 'en' : 'ar'
  try {
    const args = parse(argv)
    lang = args.lang
    if (args.mode === 'help') return io.stdout(HELP[lang]), 0
    if (args.mode === 'version') return io.stdout(`${VERSION}\n`), 0
    if (args.mode === 'rules') return io.stdout(RULES.map((r) => `${r.id}  ${r.title[lang]}\n`).join('')), 0
    if (args.url === null) throw new ProbeError('HZP-E001')
    const result = await probe(args.url, { ...args.options, ...(io.isTTY && args.json !== '-' ? { onProgress: (l) => io.stderr(`… ${l}\n`) } : {}) })
    if (args.html) writeFileSync(path.resolve(args.html), formatHtml(result, lang))
    if (args.json && args.json !== '-') writeFileSync(path.resolve(args.json), formatJson(result))
    io.stdout(args.json === '-' ? formatJson(result) : formatText(result, { lang, color: io.isTTY && !io.env.NO_COLOR, hint: !args.html }))
    const s = result.summary
    const failing = { proven: s.proven, likely: s.proven + s.likely, any: result.findings.length, never: 0 }[args.failOn]
    return failing > 0 ? 1 : 0
  } catch (e) {
    if (!(e instanceof ProbeError)) throw e
    io.stderr(`hayzo-probe: ${e.text(lang)}\n`)
    return ['HZP-E003', 'HZP-E004', 'HZP-E005'].includes(e.code) ? 3 : 2
  }
}
