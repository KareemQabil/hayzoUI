/** The causes a blind evaluation found behind values that were `certain` and wrong. Every message here was written for this file. */
import { describe, expect, test } from 'vitest'
import { extractFields } from './index'

const catalogue = ['تيشيرت', 'جبنة', 'رز', 'برجر', 'بيتزا', 'ايفون 13', 'سماعة', 'كرسي', 'Galaxy A54']
const places = ['القاهرة', 'الجيزة', 'الإسكندرية', 'فيصل', 'المعادي', 'طنطا', 'المنصورة', 'الرياض', 'جدة', 'الدمام', 'مدينة نصر']
const schema = { name: 'name', phone: 'phone', money: 'money', place: { kind: 'place', places }, street: 'street', items: { kind: 'items', catalogue } } as const
const read = (message: string, region: 'EG' | 'SA' = 'EG') => extractFields(message, schema, { region })
const nameOf = (m: string) => read(m).fields.name
const phoneOf = (m: string, region: 'EG' | 'SA' = 'EG') => read(m, region).fields.phone
const moneyOf = (m: string) => read(m).fields.money
const itemsOf = (m: string) => read(m).fields.items?.map((i) => [i.value.name, i.value.quantity?.decimal ?? i.value.quantityStatus, i.confidence])

function mulberry32(seed: number): () => number {
  let a = seed
  return () => {
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

describe('names that fold to an ordinary word', () => {
  test('EXT-23 a labelled name whose spelling tells it from «على», «هنا», «ولا» or «إلا» is read and certain', () => {
    for (const name of ['علي حسن', 'علي', 'هناء فتحي', 'ولاء سمير', 'آلاء حسن', 'علياء محمود', 'إمام حسن', 'محمد علي', 'منى سعيد']) {
      const f = nameOf(`الاسم: ${name}`)
      expect([f?.text, f?.confidence]).toEqual([name, 'certain'])
    }
    expect(nameOf('الاوردر باسم علي محمود')?.text).toBe('علي محمود')
    expect(nameOf('انا علي حسن عايز 2 برجر')?.text).toBe('علي حسن')
  })

  test('EXT-24 a name written exactly like the word is read, never as certain', () => {
    for (const name of ['على حسن', 'هنا محمد', 'صباح محمد', 'باسم يوسف', 'خلف العتيبي']) {
      const f = nameOf(`الاسم: ${name}`)
      expect([f?.text, f?.confidence]).toEqual([name, 'likely'])
    }
  })

  test('EXT-25 the ordinary words stay words', () => {
    for (const m of ['انا على الطريق', 'انا علي الطريق', 'صباح الخير', 'صباح النور انا هنا من بدري', 'انا خلف العمارة', 'عليا 450 جنيه']) expect([m, nameOf(m)]).toEqual([m, undefined])
    expect(nameOf('الاسم على الأوردر: سارة محمد')?.text).toBe('سارة محمد')
  })

  test('EXT-26 a titled name, a denied label or a label for somebody else is never certain', () => {
    for (const m of ['كلموا مدام سارة محمود', 'الأستاذ خالد حسن هيستلم', 'الاسم بتاع اخويا، مدام منى سعيد', 'مش اسمي محمد علي', 'اسم صاحب المحل محمد علي', 'اسم المرسل محمد علي']) expect([m, nameOf(m)?.confidence]).not.toEqual([m, 'certain'])
  })
})

describe('whose money', () => {
  test('EXT-27 an amount is certain only when the message says that it is owed', () => {
    for (const m of ['الاجمالي 450 جنيه', 'المبلغ المطلوب 450 جنيه', 'الحساب كله 450 جنيه', 'مجموع الفاتورة 450 جنيه', '450 جنيه الاجمالي', 'الاجمالي شامل التوصيل 450 جنيه', 'total 450 egp']) {
      const f = moneyOf(m)
      expect([m, f?.value.minor, f?.confidence]).toEqual([m, 45000, 'certain'])
    }
    expect(moneyOf('عايز 2 برجر، 450 جنيه')).toMatchObject({ confidence: 'likely', reason: { code: 'amount-unlabelled' } })
  })

  test('EXT-28 refunds, balances, deposits, transfers, item prices, conditions and earlier orders are not certain', () => {
    const others = ['رجعولي 250 جنيه', 'المبلغ 300 جنيه رجعوه', 'اجمالي المرتجع 300 جنيه', 'رصيدي عندكم 120 جنيه', 'معايا كوبون 50 جنيه', '300 جنيه عربون', 'حولت على الحساب 500 جنيه', 'المبلغ 500 جنيه اتحول امبارح', 'ب 100 جنيه جبنة', 'سعر التيشيرت 200 جنيه', 'الاجمالي من غير الشحن 320 جنيه', 'الطلب اللي فات كان اجمالي 300 جنيه', 'لو الاجمالي 500 جنيه الشحن مجاني؟', 'الاجمالي؟ 300 جنيه دفعتهم', 'الحد الادنى للطلب 200 جنيه', 'اجمالي الخصم 50 جنيه', 'اجمالي التوصيل 60 جنيه']
    for (const m of others) expect([m, moneyOf(m)?.confidence]).not.toEqual([m, 'certain'])
    // An order total next to a refund is still the total.
    expect(moneyOf('الإجمالي: 900 جنيه، رجعولي 100 جنيه')).toMatchObject({ confidence: 'certain', value: { minor: 90000 } })
  })
})

describe('whose phone', () => {
  test('EXT-29 the sender’s own label, a form label, a name before it or a line of its own keep a phone certain', () => {
    for (const m of ['01000000101', 'رقمي 01000000101', 'رقمي الواتس 01000000101', 'موبايل: 01000000101', 'الموبايل:\n01000000101', 'واتساب 01000000101', 'كلموني على 01000000101', 'سارة محمد\nطنطا\n01000000101', 'الاسم سارة محمد، ت 01000000101', 'معاك سارة محمد 01000000101', 'رقمي 01000000101 عندكم برجر؟', 'حولت العربون فودافون كاش\nالاسم: سارة محمد\nالموبايل: 01000000101']) expect([m, phoneOf(m)?.confidence]).toEqual([m, 'certain'])
  })

  test('EXT-30 a phone of the shop, an ad, a wallet or another person, and one nobody claims, is not certain', () => {
    for (const m of ['الرقم بتاعكم 01000000101 مش بيرد', 'رقمكم 01000000101 صح؟', 'شفت الاعلان وفيه 01000000101', 'الصفحة كاتبة موبايل: 01000000101', 'ده اعلان المطعم: للتواصل 01000000101', 'اتصل على 01000000101', 'اتصلت على 01000000101 محدش رد', 'رقم تليفون والدتي 01000000101', 'موبايل 01000000101 ده رقم المندوب', 'مش رقمي 01000000101', 'رقمكم 01000000101\nموبايل: 01000000101', 'عايز 2 برجر 01000000101']) expect([m, phoneOf(m)?.confidence]).toEqual([m, 'likely'])
    for (const m of ['حولت 200 جنيه من 01000000101', 'المحفظة 01000000101']) expect([m, phoneOf(m)?.confidence]).toEqual([m, 'unsure'])
    expect(phoneOf('عايز 2 برجر 01000000101')?.reason.code).toBe('owner-unstated')
    expect(phoneOf('جوال المندوب 0500000216', 'SA')?.reason.code).toBe('someone-else')
  })

  test('EXT-31 two numbers are never certain, and the sender’s own is the one returned', () => {
    const f = phoneOf('رقمكم 01200000202 صح؟ انا رقمي 01000000101')
    expect([f?.value.e164, f?.confidence, f?.conflicts.length]).toEqual(['+201000000101', 'likely', 1])
    expect(phoneOf('01000000101 او 01200000202')?.confidence).toBe('unsure')
    expect(phoneOf('رقمي 01000000101 رقمي 010000001')?.confidence).toBe('likely')
  })
})

describe('streets and places', () => {
  test('EXT-32 a street keeps a word that is also a served place, or offers both readings', () => {
    const street = (m: string) => read(m).fields.street
    expect(street('٥ شارع الملك فيصل، الجيزة')).toMatchObject({ text: 'الملك فيصل', confidence: 'certain' })
    expect(street('شارع جامعة القاهرة')?.text).toBe('جامعة القاهرة')
    expect(street('شارع محمد علي')?.text).toBe('محمد علي')
    expect(street('العنوان شارع النصر المعادي')).toMatchObject({ text: 'النصر', confidence: 'certain' })
    for (const [m, value, other] of [['شارع احمد فيصل', 'احمد فيصل', 'احمد'], ['شارع الورود القاهرة', 'الورود', 'الورود القاهرة'], ['العنوان شارع الملك فيصل الجيزة', 'الملك فيصل', 'الملك فيصل الجيزة']] as const) {
      const f = street(m)
      expect([f?.text, f?.confidence, f?.alternatives.map((a) => a.text)]).toEqual([value, 'likely', [other]])
    }
    expect(street('شارع ايه بالظبط؟')).toBeUndefined()
  })

  test('EXT-33 a place that is ruled out anywhere in its clause is not certain, and the one chosen instead wins', () => {
    for (const m of ['مش عايز التوصيل يكون في القاهرة', 'متبعتوش الاوردر على القاهرة', 'ما ابي التوصيل على الدمام', 'كنت ساكن في القاهرة', 'مش في القاهرة ولا الجيزة', 'القاهرة مش هينفع']) expect([m, read(m).fields.place?.confidence]).toEqual([m, 'unsure'])
    for (const m of ['متبعتوش الاوردر على القاهرة ابعتوه الجيزة', 'كنت ساكن في القاهرة ونقلت الجيزة', 'القاهرة مش هينفع خلوها الجيزة', 'التوصيل الجيزة مش القاهرة']) expect([m, read(m).fields.place?.value]).toEqual([m, 'الجيزة'])
  })

  test('EXT-34 a place in a question is reported as asked, and an address given beside it is read', () => {
    for (const [m, region] of [['بتوصلوا القاهرة؟', 'EG'], ['هو انتوا بتوصلوا لحد المعادي', 'EG'], ['هل فيه توصيل للمنصورة؟', 'EG'], ['توصلون الدمام؟', 'SA']] as const) {
      const r = read(m, region)
      expect([m, r.fields.place, r.rejected.map((x) => x.code)]).toEqual([m, undefined, ['asked']])
    }
    expect(read('بتشحنوا طنطا؟ انا ساكن في المنصورة').fields.place).toMatchObject({ value: 'المنصورة', confidence: 'certain' })
  })

  test('EXT-35 a delivery word, an address line or a line of its own keeps a place certain; «في», a branch or a relative does not', () => {
    for (const m of ['العنوان القاهرة', 'ساكن في المعادي', 'المحافظة: طنطا', 'القاهرة', '٥ شارع النصر، طنطا']) expect([m, read(m).fields.place?.confidence]).toEqual([m, 'certain'])
    for (const m of ['فرعكم اللي في المعادي', 'اخويا في القاهرة', 'انا من طنطا', 'عنوان المحل ٥ شارع النصر طنطا', 'الشحن من القاهرة', 'لو التوصيل القاهرة ببلاش هاخد 2 بيتزا']) expect([m, read(m).fields.place?.confidence]).toEqual([m, 'likely'])
  })
})

describe('«عدد»', () => {
  test('EXT-36 the number after «عدد» is the quantity, whatever model, size or price stands near', () => {
    expect(itemsOf('ايفون 13 عدد 2')).toEqual([['ايفون 13', '2', 'certain']])
    expect(itemsOf('Galaxy A54 عدد 2')).toEqual([['Galaxy A54', '2', 'certain']])
    for (const m of ['سماعة 305 عدد 2', '305 سماعة عدد 2', 'سماعة موديل 305 عدد 2', 'سماعة 305\nالعدد: 2', 'سماعة ب 900 جنيه عدد 2']) expect([m, itemsOf(m)?.[0]?.[1]]).toEqual([m, '2'])
    expect(itemsOf('تيشيرت 44 عدد 3، كرسي 12 عدد 1')?.map((i) => i[1])).toEqual(['3', '1'])
    const both = read('2 كيلو رز عدد 3').fields.items?.[0]
    expect([both?.value.quantity?.decimal, both?.confidence, both?.conflicts.map((c) => c.value.quantity?.unit)]).toEqual(['3', 'likely', ['kg']])
  })

  test('EXT-37 ordinary quantities are read as before', () => {
    expect(itemsOf('عايز 2 برجر و3 بيتزا')).toEqual([['برجر', '2', 'certain'], ['بيتزا', '3', 'certain']])
    expect(itemsOf('2 برجر عدد 1 بيتزا')).toEqual([['برجر', '2', 'certain'], ['بيتزا', '1', 'certain']])
    expect(itemsOf('عدد 2 برجر عدد 3 بيتزا')).toEqual([['برجر', '2', 'certain'], ['بيتزا', '3', 'certain']])
    expect(itemsOf('برجر 2')).toEqual([['برجر', '2', 'certain']])
    expect(itemsOf('2 ايفون 13')).toEqual([['ايفون 13', '2', 'certain']])
    expect(itemsOf('سماعة 15')).toEqual([['سماعة', '15', 'likely']])
  })
})

test('EXT-38 (property, seed 20261223) 800 mixed messages: nothing said of another owner, another amount or another place is certain', () => {
  const random = mulberry32(20261223)
  const one = <T,>(list: readonly T[]): T => list[Math.floor(random() * list.length)] as T
  const phone = ['01000000101', '٠١٠٠٠٠٠٠١٠١', '۰۱۰۰۰۰۰۰۱۰۱', '010 0000 0101']
  const greet = ['', 'السلام عليكم، ', 'مساء الخير\n', 'لو سمحت، ']
  const tail = ['', ' شكرا', '\nعايز 2 برجر', '، عايز بيتزا']
  for (let i = 0; i < 800; i++) {
    const phones = `${one(['رقمكم', 'الرقم بتاعكم', 'رقم المندوب', 'رقم الإعلان', 'موبايل المحل', 'حولت على محفظة', 'اتصلت على', 'رقم اخويا'])} ${one(phone)}`
    const amounts = `${one(['رجعولي', 'رصيدي', 'حولت', 'دفعت عربون', 'كوبون', 'بـ', 'سعر البيتزا', 'اقل من'])} ${one(['300', '٣٠٠', '۳۰۰'])} ${one(['جنيه', 'جُنيه', 'جنيـه'])}`
    const spot = `${one(['بتوصلوا', 'مش عايز التوصيل في', 'فرعكم في', 'متبعتوش على', 'اخويا في'])} ${one(['القاهرة', 'طنطا', 'المعادي'])}${one(['', '؟'])}`
    const message = `${one(greet)}${[phones, amounts, spot].sort(() => random() - 0.5).join(one(['\n', '، ']))}${one(tail)}`
    const { fields } = read(message)
    expect([message, fields.phone?.confidence === 'certain', fields.money?.confidence === 'certain', fields.place?.confidence === 'certain']).toEqual([message, false, false, false])
  }
})
