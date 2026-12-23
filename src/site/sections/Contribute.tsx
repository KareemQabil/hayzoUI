import type { Bi } from '../prefs'
import { issueForm, repoFile, REPO_URL } from '../routes'
import { T } from '../ui/text'

const WAYS: readonly { who: Bi; what: Bi; link: Bi; href: string }[] = [
  { who: { ar: 'تطوير', en: 'Development' }, what: { ar: 'حالة حدّية ناقصة لدالة موجودة: مدخل، ونتيجة متوقعة، واختبار.', en: 'A missing edge case for an existing function: an input, an expected result and a test.' }, link: { ar: 'الإبلاغ عن خلل', en: 'Report a defect' }, href: issueForm('1-defect.yml') },
  { who: { ar: 'لغة وتعريب', en: 'Language and localisation' }, what: { ar: 'صيغة جمع أو رسالة تبدو مترجمة، مع صياغة أفضل وسببها.', en: 'A plural form or a message that reads as translated, with better wording and the reason.' }, link: { ar: 'مساهمة معرفية', en: 'Contribute knowledge' }, href: issueForm('3-knowledge.yml') },
  { who: { ar: 'تصميم', en: 'Design' }, what: { ar: 'مراجعة مكوّن واحد في نظام بصري واحد: ما الخلل، وأين، وما القيمة المقترحة.', en: 'One component reviewed in one visual system: what is wrong, where, and the value you would use.' }, link: { ar: 'اقتراح تحسين', en: 'Propose a change' }, href: issueForm('2-proposal.yml') },
  { who: { ar: 'إمكانية الوصول', en: 'Accessibility' }, what: { ar: 'مكوّن واحد مع قارئ شاشة حقيقي بالعربية: ما نُطق، وما كان ينبغي أن يُنطق.', en: 'One component with a real screen reader in Arabic: what it said and what it should have said.' }, link: { ar: 'الإبلاغ عن خلل', en: 'Report a defect' }, href: issueForm('1-defect.yml') },
  { who: { ar: 'نقاط بيع ومحاسبة', en: 'POS and accounting' }, what: { ar: 'مسار عمل واحد كما يحدث فعلًا، بما فيه ما يتعطل. بلا بيانات عملاء.', en: 'One workflow as it really happens, including what breaks. No customer data.' }, link: { ar: 'مساهمة معرفية', en: 'Contribute knowledge' }, href: issueForm('3-knowledge.yml') },
  { who: { ar: 'كتابة تقنية', en: 'Technical writing' }, what: { ar: 'صفحة واحدة تُتبَع من أولها إلى آخرها، مع إصلاح كل موضع تعثّر.', en: 'One page followed from start to finish, with every stumbling point fixed.' }, link: { ar: 'ملاحظة على التوثيق', en: 'Improve the docs' }, href: issueForm('4-documentation.yml') },
]

export default function Contribute() {
  return (
    <>
      <div className="hzs-band hzs-room" data-ground="0">
        <a href={repoFile('CONTRIBUTING.md')}><T text={{ ar: 'هذا الحيّز لك', en: 'This space is yours' }} /></a>
      </div>
      <dl className="hzs-ways">
        {WAYS.map((w) => <div key={w.who.en}><dt><T text={w.who} /></dt><dd><T text={w.what} /></dd><dd><a href={w.href}><T text={w.link} /></a></dd></div>)}
      </dl>
      <p className="hzs-links">
        <a href={repoFile('CONTRIBUTING.md')}><T text={{ ar: 'دليل المساهمة', en: 'Contributing guide' }} /></a>
        <a href={REPO_URL + '/tree/main/docs/adr'}><T text={{ ar: 'سجل القرارات', en: 'Decision records' }} /></a>
        <a href={repoFile('docs/arabic/BLIND_SPOTS.md')}><T text={{ ar: 'وثيقة المشكلات كاملة', en: 'The full problem catalogue' }} /></a>
        <a href={REPO_URL + '/discussions'}><T text={{ ar: 'النقاشات', en: 'Discussions' }} /></a>
      </p>
    </>
  )
}
