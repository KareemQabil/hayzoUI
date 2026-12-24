import type { Bi } from '../prefs'
import { T } from '../ui/text'

const CASES: readonly { when: Bi; then: Bi }[] = [
  { when: { ar: 'خُصم المبلغ من البطاقة وضاع رد البنك', en: 'The card is charged and the bank’s answer is lost' }, then: { ar: 'لا زر لخصم ثانٍ. يُسأل البنك عن العملية نفسها أولًا، حتى لو أُعيد تحميل الصفحة.', en: 'There is no button for a second charge. The bank is asked about the same payment first, even after a reload.' } },
  { when: { ar: 'انقطع الاتصال', en: 'The connection drops' }, then: { ar: 'يستمر البيع النقدي، وتُرسل العمليات وحدها حين يعود، ولا تُسجَّل واحدة مرتين.', en: 'Cash sales go on. They are sent by themselves later, and none is stored twice.' } },
  { when: { ar: 'العميل مسجّل باسم Mohamed Abdallah', en: 'The customer is stored as Mohamed Abdallah' }, then: { ar: 'يُعثر عليه بكتابة «محمد عبدالله»، ويظهر تنبيه قبل تسجيله مرة ثانية.', en: 'Typing «محمد عبدالله» finds them, and a warning comes before they are stored again.' } },
  { when: { ar: 'لوحة المفاتيح عربية، فيكتب الماسح الرمز بأرقام مشرقية', en: 'The keyboard is Arabic, so the scanner types the code in Arabic-Indic digits' }, then: { ar: 'يُضاف الصنف نفسه.', en: 'The same item is added.' } },
]

export default function PointOfSale() {
  return (
    <>
      <dl className="hzs-ways">
        {CASES.map((c) => <div key={c.when.en}><dt><T text={c.when} /></dt><dd><T text={c.then} /></dd></div>)}
      </dl>
      <p className="hzs-links"><a className="hzs-btn" data-kind="solid" href="#/site/pos"><T text={{ ar: 'افتح نقطة البيع', en: 'Open the point of sale' }} /></a></p>
    </>
  )
}
