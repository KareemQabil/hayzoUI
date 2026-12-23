import { detectReorderedDigitGroups } from '@hayzo/arabic/bidi'
import { formatPhone } from '@hayzo/arabic/phone'
import { STATUS, type ModuleStatus } from '../data/status'
import { useSite, type Bi } from '../prefs'
import { repoFile } from '../routes'
import { Badge } from '../ui/kit'
import { T, Verbatim } from '../ui/text'

const NO_DATA: Bi = { ar: 'لا بيانات', en: 'No data' }

/** One number from the recorded run, or the words "no data". Never a guess and never a zero standing in for one. */
export function Count({ value }: { value: number | null | undefined }) {
  const { n } = useSite()
  return typeof value === 'number' ? <span className="hzs-num">{n(value)}</span> : <span className="hzs-hint"><T text={NO_DATA} /></span>
}

export function StatusStamp() {
  const { t } = useSite()
  const when = STATUS.generatedAt
  return (
    <p className="hzs-stamp">
      <span><T text={{ ar: 'آخر تشغيل مسجّل: ', en: 'Last recorded run: ' }} />{when ? <time dateTime={when}><code dir="ltr">{when.slice(0, 16).replace('T', ' ') + ' UTC'}</code></time> : t(NO_DATA)}</span>
      <span><T text={{ ar: 'الإيداع: ', en: 'Commit: ' }} />{STATUS.commit ? <code dir="ltr">{STATUS.commit}</code> : t(NO_DATA)}</span>
      {STATUS.dirty === null ? null : <Badge tone={STATUS.dirty ? 'warn' : 'good'}><T text={STATUS.dirty ? { ar: 'في الشجرة تغييرات غير مودعة', en: 'Uncommitted changes in the tree' } : { ar: 'شجرة نظيفة', en: 'Clean tree' }} /></Badge>}
    </p>
  )
}

interface Row { key: string; passed: number | null; failed: number | null; broken: number | null }
function byPackage(modules: readonly ModuleStatus[]): Row[] {
  const rows = new Map<string, Row>()
  const add = (a: number | null, b: number | null) => (a === null || b === null ? null : a + b)
  for (const m of modules) {
    const row = rows.get(m.package) ?? { key: m.package, passed: 0, failed: 0, broken: 0 }
    rows.set(m.package, { key: m.package, passed: add(row.passed, m.passed), failed: add(row.failed, m.failed), broken: add(row.broken, m.brokenFiles) })
  }
  return [...rows.values()]
}

export function StatusTable({ rows, caption }: { rows: readonly Row[]; caption: Bi }) {
  const { t } = useSite()
  if (rows.length === 0) return <p className="hzs-empty"><T text={NO_DATA} /></p>
  return (
    <div className="hzs-tablewrap" tabIndex={0} role="region" aria-label={t(caption)}>
      <table className="hzs-table">
        <caption className="hzs-sr"><T text={caption} /></caption>
        <thead><tr><th scope="col"><T text={{ ar: 'الحزمة', en: 'Package' }} /></th><th scope="col" data-numeric=""><T text={{ ar: 'نجح', en: 'Passed' }} /></th><th scope="col" data-numeric=""><T text={{ ar: 'فشل', en: 'Failed' }} /></th><th scope="col" data-numeric=""><T text={{ ar: 'ملفات لم تُحمَّل', en: 'Files that did not load' }} /></th></tr></thead>
        <tbody>{rows.map((r) => <tr key={r.key}><th scope="row"><code dir="ltr">{r.key}</code></th><td data-numeric=""><Count value={r.passed} /></td><td data-numeric="" data-wrong={(r.failed ?? 0) > 0 || undefined}><Count value={r.failed} /></td><td data-numeric="" data-wrong={(r.broken ?? 0) > 0 || undefined}><Count value={r.broken} /></td></tr>)}</tbody>
      </table>
    </div>
  )
}

const PHONE = '+201012345678'
function Chain() {
  const { prefs } = useSite()
  const typed = 'هاتف ٠١٠ ١٢٣٤ ٥٦٧٨'
  const found = detectReorderedDigitGroups(typed)[0]
  const shown = formatPhone(PHONE, { style: 'national', numerals: 'arab' })
  const steps: { name: Bi; body: React.ReactNode }[] = [
    { name: { ar: 'المشكلة', en: 'Problem' }, body: <><T text={{ ar: 'رقم هاتف بأرقام عربية مشرقية تظهر مجموعاته بترتيب معكوس، والمخزّن سليم.', en: 'A phone number in Arabic-Indic digits appears with its groups reversed, while the stored value is correct.' }} /><span className="hzs-line" dir="rtl" data-verbatim="" data-probe-ignore="" lang="ar">{typed}</span></> },
    { name: { ar: 'الدليل', en: 'Evidence' }, body: <T text={{ ar: 'خوارزمية يونيكود للاتجاه (`UAX #9`): المسافة العادية بين مجموعتين من هذه الأرقام تأخذ اتجاه اليمين. أما `U+00A0` و`U+202F` فتصلان بينهما.', en: 'The Unicode bidirectional algorithm (`UAX #9`): an ordinary space between two runs of these digits resolves right-to-left. `U+00A0` and `U+202F` join them.' }} /> },
    { name: { ar: 'القاعدة', en: 'Rule' }, body: <T text={{ ar: '`R-BIDI-003`: لا تُفصل مجموعات الأرقام العربية المشرقية بمسافة عادية.', en: '`R-BIDI-003`: never separate Arabic-Indic digit groups with an ordinary space.' }} /> },
    { name: { ar: 'العقد', en: 'Contract' }, body: <T text={{ ar: 'دوال العرض تفصل بـ`U+00A0` أو `U+202F`. والإدخال يقبل المسافة العادية أيضًا.', en: 'Display functions group with `U+00A0` or `U+202F`. Input accepts the ordinary space as well.' }} /> },
    { name: { ar: 'الحالات', en: 'Cases' }, body: <><T text={{ ar: 'المشكلة `D11` في المعرض أعلاه، ومعها كاشف يعمل الآن: ', en: 'Problem `D11` in the gallery above, with a detector running now: ' }} />{found ? <bdi data-verbatim="">{found.message[prefs.language]}</bdi> : null} <a href="#/site/blind-spots/D11"><T text={{ ar: 'فتح الحالات', en: 'Open the cases' }} /></a></> },
    { name: { ar: 'التنفيذ', en: 'Implementation' }, body: <><code dir="ltr">formatPhone()</code><span className="hzs-line" dir="rtl" lang="ar" data-verbatim="">هاتف {shown}</span><Verbatim text={shown} dir="ltr" /> <a href={repoFile('packages/arabic/src/phone/README.md')}><T text={{ ar: 'المصدر', en: 'Source' }} /></a></> },
  ]
  return <ol className="hzs-chain">{steps.map((s) => <li key={s.name.en}><h4><T text={s.name} /></h4><div>{s.body}</div></li>)}</ol>
}

const NOT_VERIFIED: readonly Bi[] = [
  { ar: 'لم يُجرَّب مكوّن واحد مع قارئ شاشة حقيقي بالعربية.', en: 'No component has been tried with a real screen reader in Arabic.' },
  { ar: 'لم تُجرَّب الحقول على هاتف حقيقي أو لوحة مفاتيح عربية فعلية.', en: 'No field has been tried on a real phone or a physical Arabic keyboard.' },
  { ar: 'المناطق غير مصر والسعودية تُبلَّغ بوصفها غير مدعومة.', en: 'Regions other than Egypt and Saudi Arabia are reported as unsupported.' },
  { ar: 'جزء من الصياغة العربية ينتظر مراجعة لغوي، وهو موسوم بذلك في موضعه.', en: 'Some of the Arabic wording awaits a specialist’s review, and is marked where it appears.' },
  { ar: 'لا شيء هنا تجاوز مرحلة ألفا، ولا شيء منه مشورة قانونية أو ضريبية.', en: 'Nothing here is beyond alpha, and none of it is legal or tax advice.' },
]

export default function Evidence() {
  return (
    <>
      <h3><T text={{ ar: 'مثال واحد من أوله إلى آخره', en: 'One example, end to end' }} /></h3>
      <Chain />
      <div className="hzs-pair">
        <section aria-labelledby="status-title">
          <h3 id="status-title"><T text={{ ar: 'اختبارات الوحدات بحسب الحزمة', en: 'Unit tests by package' }} /></h3>
          <StatusStamp />
          <StatusTable rows={byPackage(STATUS.modules)} caption={{ ar: 'نتائج الاختبارات بحسب الحزمة', en: 'Test results by package' }} />
          <p className="hzs-more"><a href="#/site/evidence/status"><T text={{ ar: 'النتائج بحسب الوحدة', en: 'Results by module' }} /></a></p>
        </section>
        <section aria-labelledby="not-title">
          <h3 id="not-title"><T text={{ ar: 'ما لم يُتحقَّق منه', en: 'What has not been verified' }} /></h3>
          <ul className="hzs-plain">{NOT_VERIFIED.map((x) => <li key={x.en}><T text={x} /></li>)}</ul>
        </section>
      </div>
    </>
  )
}

export function StatusPage() {
  return (
    <>
      <h1><T text={{ ar: 'نتائج الاختبارات بحسب الوحدة', en: 'Test results by module' }} /></h1>
      <StatusStamp />
      <StatusTable rows={STATUS.modules.map((m) => ({ key: m.package + (m.module ? '/' + m.module : ''), passed: m.passed, failed: m.failed, broken: m.brokenFiles }))} caption={{ ar: 'نتائج الاختبارات بحسب الوحدة', en: 'Test results by module' }} />
      {STATUS.failures.length ? (
        <>
          <h2><T text={{ ar: 'ما فشل في هذا التشغيل', en: 'What failed in this run' }} /></h2>
          <ul className="hzs-plain">{STATUS.failures.map((f, i) => <li key={i}><code dir="ltr">{f.file}</code> <span dir="ltr" lang="en" data-verbatim="">{f.title}</span></li>)}</ul>
        </>
      ) : null}
    </>
  )
}
