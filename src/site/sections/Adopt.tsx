import { useState } from 'react'
import { useSite } from '../prefs'
import audit from '../data/audit.json'
import { repoFile } from '../routes'
import { Badge, Canonical, CodeBlock, DemoBoundary, Fact, Facts, Segmented } from '../ui/kit'
import { T } from '../ui/text'
import { useNumberInput } from '../demos/use-number-input'


const EXAMPLES = {
  hook: `import { createNumericInput } from '@hayzo/headless/numeric-input'

const field = createNumericInput({ numerals: 'arab', minFractionDigits: 2 })
const [state, setState] = useState(() => field.initial('1250.50'))

<input dir="ltr" inputMode="decimal" value={state.text}
  onChange={(e) => setState(field.input(state, e.target.value).state)}
  onFocus={() => setState(field.focus(state).state)}
  onBlur={() => setState(field.blur(state).state)} />
// state.value is '1250.50' in every numeral system`,
  shadcn: `import { Input } from '@/components/ui/input'
import { parsePhone } from '@hayzo/arabic/phone'

<Input type="tel" dir="ltr" value={text} aria-invalid={!!phone.error}
  onChange={(e) => setText(e.target.value)} />
// const phone = parsePhone(text, { region: 'EG' })`,
  mui: `import { TextField } from '@mui/material'
import { parseNumber, describeNumberError } from '@hayzo/arabic/number'

const typed = parseNumber(text)
<TextField label="المبلغ" value={text} error={!!typed.error}
  helperText={typed.error && describeNumberError(typed.error).message}
  onChange={(e) => setText(e.target.value)} />`,
  antd: `import { Select } from 'antd'
import { matchText, DEFAULT_SEARCH } from '@hayzo/arabic'

<Select showSearch options={customers}
  filterOption={(query, option) =>
    matchText(query, String(option?.label), DEFAULT_SEARCH).match} />`,
} as const
type Example = keyof typeof EXAMPLES

function PlainInput() {
  const { prefs } = useSite()
  const { state, inputProps } = useNumberInput({ numerals: prefs.numerals, minFractionDigits: 2 }, '1250.50')
  return (
    <div>
      <div className="hzs-field"><label htmlFor="adopt-input"><T text={{ ar: 'حقل `<input>` عادي، بلا مكتبة مكوّنات', en: 'A plain `<input>`, with no component library' }} /></label><input id="adopt-input" autoComplete="off" {...inputProps} /></div>
      <Facts live>
        <Fact label={{ ar: 'المخزّن', en: 'Stored' }} strong><Canonical value={state.value} /></Fact>
        <Fact label={{ ar: 'الحالة', en: 'Status' }}><code dir="ltr">{state.error?.code ?? state.status}</code></Fact>
      </Facts>
      <p className="hzs-hint"><T text={{ ar: 'الربط هنا مكتوب داخل الموقع. خطاطيف الحقول الجاهزة ما زالت قيد البناء في `@hayzo/react`.', en: 'The binding here is written inside this site. Ready-made field hooks are still being built in `@hayzo/react`.' }} /></p>
    </div>
  )
}
const SEVERITY = { error: { ar: 'خطأ', en: 'Error' }, warning: { ar: 'تحذير', en: 'Warning' }, info: { ar: 'ملاحظة', en: 'Note' } } as const

/** The recorded run of `scripts/site-audit.mjs` on this repository's own legacy components. */
function AuditReport() {
  const { summary } = audit
  return (
    <>
      <p><T text={{ ar: `هذا تقريرها على مكوّناتنا القديمة نفسها: ${summary.total} نتائج في ${summary.filesScanned} ملفًا فُحصت.`, en: `This is its report on our own legacy components: ${summary.total} findings across ${summary.filesScanned} scanned files.` }} /></p>
      <pre className="hzs-hint" dir="ltr" style={{ overflowX: 'auto' }} tabIndex={0}><code>{audit.command}</code></pre>
      <p className="hzs-stamp">
        <span><T text={{ ar: 'التشغيل: ', en: 'Run: ' }} /><code dir="ltr">{audit.generatedAt.slice(0, 16).replace('T', ' ')} UTC</code></span>
        <span><T text={{ ar: 'الإيداع: ', en: 'Commit: ' }} /><code dir="ltr">{audit.commit}</code></span>
        {audit.dirty ? <Badge tone="warn"><T text={{ ar: 'بتغييرات غير مودعة', en: 'With uncommitted changes' }} /></Badge> : null}
      </p>
      <ul className="hzs-audit">
        {audit.findings.map((f, i) => (
          <li key={i}>
            <Badge tone={f.severity === 'error' ? 'bad' : 'warn'}><T text={SEVERITY[f.severity as keyof typeof SEVERITY]} /></Badge> <T text={f.title} /> <code dir="ltr" className="hzs-hint">{f.ruleId}</code>
            <pre dir="ltr" tabIndex={0}>{f.file}:{f.line}{'\n'}{f.match}</pre>
          </li>
        ))}
      </ul>
      <p><strong><T text={{ ar: 'تقرير نظيف لا يثبت أن التجربة العربية صحيحة.', en: 'A clean report does not prove a correct Arabic experience.' }} /></strong> <T text={{ ar: 'الأداة تقرأ النص المصدري، ولا ترى الشاشة ولا الصياغة ولا قارئ الشاشة.', en: 'The tool reads source text; it does not see the screen, the wording or a screen reader.' }} /> <a href={repoFile('packages/audit/README.md')}><T text={{ ar: 'كل القواعد', en: 'All the rules' }} /></a></p>
    </>
  )
}

/** A project's own blocks with one gap. Our piece slides into it and nothing else moves. */
function Slot() {
  return (
    <div className="hzs-slotin" aria-hidden="true">
      {Array.from({ length: 13 }, (_, i) => (i === 9 ? <b key={i}><code dir="ltr">parseNumber()</code></b> : <i key={i} />))}
    </div>
  )
}

export default function Adopt() {
  const { t } = useSite()
  const [example, setExample] = useState<Example>('hook')
  return (
    <>
      <div className="hzs-band" data-ground="1"><Slot /></div>
      <div className="hzs-adopt">
        <DemoBoundary name="@hayzo/headless/numeric-input"><PlainInput /></DemoBoundary>
        <div>
          <Segmented showLabel label={{ ar: 'المشروع يستخدم', en: 'The project uses' }} value={example} onChange={setExample} options={[{ value: 'hook', label: t({ ar: 'حقلًا عاديًا', en: 'Plain input' }) }, { value: 'shadcn', label: <bdi>shadcn/ui</bdi> }, { value: 'mui', label: <bdi>MUI</bdi> }, { value: 'antd', label: <bdi>Ant Design</bdi> }]} />
          <CodeBlock code={EXAMPLES[example]} label={example === 'hook' ? { ar: 'مختصر ما يعمل في الحقل المجاور، دون ضبط المؤشر واللصق', en: 'The field beside this in short, without caret and paste handling' } : { ar: 'مثال مكتوب، غير مثبّت ولا مُختبَر مع هذه المكتبة', en: 'A written example, not installed or tested with this library' }} />
        </div>
      </div>
      <div className="hzs-pair">
        <section aria-labelledby="audit-title">
          <h3 id="audit-title"><T text={{ ar: 'فحص مشروع قائم', en: 'Auditing an existing project' }} /></h3>
          <p><T text={{ ar: 'أداة سطر أوامر تقرأ الكود وتشير إلى مواضع الخلل: `parseFloat` على مدخل مستخدم، و`letter-spacing` على نص عربي، ومجموعات أرقام تنقلب.', en: 'A command-line tool that reads the code and points at the defects: `parseFloat` on user input, `letter-spacing` on Arabic text, digit groups that reverse.' }} /></p>
          <AuditReport />
        </section>
        <section aria-labelledby="routes-title">
          <h3 id="routes-title"><T text={{ ar: 'طريقتا التوزيع', en: 'Two ways to get it' }} /></h3>
          <dl className="hzs-routes">
            <div><dt><bdi>npm</bdi> <Badge><T text={{ ar: 'مخطَّط، غير متاح', en: 'Planned, not available' }} /></Badge></dt><dd><T text={{ ar: 'حزم بإصدارات، لمن يريد التحديث بأمر واحد.', en: 'Versioned packages, for teams that want to update with one command.' }} /></dd></div>
            <div><dt><bdi>Registry</bdi> <Badge><T text={{ ar: 'مخطَّط، غير متاح', en: 'Planned, not available' }} /></Badge></dt><dd><T text={{ ar: 'الملفات نفسها تُنسخ إلى المشروع وتصبح ملكًا له، بصيغة يفهمها `shadcn`.', en: 'The same files copied into the project to own, in a format `shadcn` understands.' }} /></dd></div>
          </dl>
        </section>
      </div>
    </>
  )
}
