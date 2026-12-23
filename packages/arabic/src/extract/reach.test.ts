/** How far a cue reaches: amounts for each person, comparisons, announcements, doubts, floors, landmarks and numbers that count nothing. All messages are made up. */
import { describe, expect, test } from 'vitest'
import { extractFields } from './index'

const PLACES = ['طنطا', 'المنصورة', 'المعادي', 'النرجس']
const GOODS = ['برجر', 'بيتزا', 'عصير', 'رز', 'كنافة', 'بسبوسة', 'كابل', 'فستان', 'قميص', 'كرسي', 'مكيف', 'كاوتش', 'تنظيف', 'مناقيش']
const SCHEMA = {
  name: 'name', phone: 'phone', money: 'money', date: 'date', street: 'street', building: 'building', floor: 'floor', apartment: 'apartment', landmark: 'landmark',
  place: { kind: 'place', places: PLACES }, items: { kind: 'items', catalogue: GOODS },
} as const
const read = (text: string) => extractFields(text, SCHEMA, { region: 'EG', today: '2026-12-23' })
const items = (text: string): string[] => (read(text).fields.items ?? []).map((i) => `${i.value.name} ${i.value.quantity?.decimal ?? '-'} ${i.confidence}`)
const levels = (text: string): string[] => (read(text).fields.items ?? []).map((i) => i.confidence)
type Single = Exclude<keyof typeof SCHEMA, 'items'>
const field = (text: string, key: Single): [string, string] | null => {
  const f = read(text).fields[key]
  return f ? [f.text, f.confidence] : null
}

const random = (seed: number) => () => {
  seed = (seed + 0x6d2b79f5) | 0
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296
}

describe('said once of a whole list', () => {
  test('EXT-53 property (seed 53, 1500 cases): a share, a comparison, an announcement or a closing doubt leaves no item of the list certain, whatever joins it', () => {
    const next = random(53)
    const pick = <T,>(list: readonly T[]): T => list[Math.floor(next() * list.length)] as T
    const frames: ReadonlyArray<(o: string) => string> = [
      (o) => `عايز لكل واحد ${o}`, (o) => `عايز ${o} لكل طفل`, (o) => `محتاج اكل للفريق، كل شخص ياخد ${o}`, (o) => `نبي للشخص ${o}`, (o) => `محتاج 20 بوكس، البوكس فيه ${o}`,
      (o) => `عايز زي اللي اخدوه جيراني، ${o}`, (o) => `عايز ${o} زي اللي عملتوهم لاختي`, (o) => `ابي مثل طلب خالتي ${o}`,
      (o) => `عايز ${o} وهبعتلك الطلب كامل بعدين`, (o) => `عايز ${o}، بس هأكد عليكم بكرة`, (o) => `بارسل لكم الطلب لاحقا، ${o}`,
      (o) => `عايز ${o} غالبا`, (o) => `عايز ${o}، مش متأكد`, (o) => `عايز ${o} على ما اظن`, (o) => `غالبا هاخد ${o}`, (o) => `عايز ${o}، ممكن العدد يتغير`, (o) => `لسه هقرر بين ${o}`,
      (o) => `عايز ${o} على حسب عدد الضيوف`, (o) => `ممكن اكون محتاج ${o}`, (o) => `جهزوا ${o} بس متبعتوش غير لما اكلمكم`,
    ]
    let bare = 0
    for (let i = 0; i < 1500; i++) {
      const order = [...new Set([pick(GOODS), pick(GOODS), pick(GOODS)])].map((g) => `${pick(['2', '٣', '4', 'تلاتة', '٥'])} ${g}`).join(pick([' و', '، ', ' و ']))
      bare += levels(`عايز ${order}`).filter((c) => c === 'certain').length
      const text = pick(frames)(order)
      expect({ text, certain: levels(text).filter((c) => c === 'certain') }).toEqual({ text, certain: [] })
    }
    expect(bare).toBeGreaterThan(3000)
  }, 60_000)

  test('EXT-54 an amount for each person is shown as it was written, not multiplied, and is unsure; a price for each and «for all of them» are not shares', () => {
    const f = read('عايز لكل واحد 2 برجر، و3 عصير، احنا 8').fields.items ?? []
    expect(f.map((i) => [i.value.quantity?.decimal, i.confidence, i.reason.code])).toEqual([['2', 'unsure', 'for-each'], ['3', 'unsure', 'for-each']])
    for (const text of ['عايز 2 برجر، كل واحد ب 50 جنيه', 'عايز 2 برجر لكل الاولاد', 'عايز 2 برجر، بصوا كل حاجة سخنة', 'كل سنة وانتم طيبين، عايز 2 برجر']) expect([text, items(text)]).toEqual([text, ['برجر 2 certain']])
  })

  test('EXT-55 a likeness to a picture, an agreement or each other compares nobody’s order, and sending the address later says nothing of the goods', () => {
    for (const text of ['عايز 2 قميص زي الصورة', 'عايز 2 قميص زي ما اتفقنا', 'عايز 2 قميص زي بعض', 'عايز 2 قميص وهبعتلك العنوان بعدين', 'عايز 2 قميص وهبعت حد يستلم', 'عايز 2 قميص وهكلمك لما اوصل', 'عايزة 2 قميص لاختي']) expect([text, items(text)]).toEqual([text, ['قميص 2 certain']])
  })

  test('EXT-56 a doubt in the middle of a list stays with its item, and a doubt about something else leaves the goods alone', () => {
    expect(items('عايز 3 بيتزا، 2 برجر تقريبا، 4 عصير')).toEqual(['بيتزا 3 certain', 'برجر 2 likely', 'عصير 4 certain'])
    expect(items('عايز 3 بيتزا و2 برجر ممكن و4 عصير')).toEqual(['بيتزا 3 certain', 'برجر 2 likely', 'عصير 4 certain'])
    expect(items('عايز 3 بيتزا ويمكن 2 برجر')).toEqual(['بيتزا 3 certain', 'برجر 2 likely'])
    expect(items('عايز 3 بيتزا و2 برجر، غالبا هكون في البيت الساعة 5')).toEqual(['بيتزا 3 certain', 'برجر 2 certain'])
    expect(items('عايز 3 بيتزا و2 برجر والتوصيل غالبا بكرة')).toEqual(['بيتزا 3 certain', 'برجر 2 certain'])
    expect(items('ممكن 3 بيتزا و2 برجر')).toEqual(['بيتزا 3 certain', 'برجر 2 certain'])
    expect(items('3 بيتزا\n2 برجر\nمش متأكد من العدد')).toEqual(['بيتزا 3 likely', 'برجر 2 likely'])
  })

  test('EXT-57 a wish carries into the next clause of a list and not into a clause with a verb of its own', () => {
    expect(items('عايز 2 برجر مشوي، 3 بيتزا مارجريتا، 4 عصير مانجو')).toEqual(['برجر 2 certain', 'بيتزا 3 certain', 'عصير 4 certain'])
    expect(items('عايز 2 برجر، احنا بنحب 3 بيتزا')).toEqual(['برجر 2 certain', 'بيتزا 3 likely'])
  })
})

describe('whose floor, which street', () => {
  test('EXT-58 a floor or a flat told of a lift, a neighbour, the driver or the shop is unsure, and the one to deliver to is preferred', () => {
    for (const text of ['الاسانسير واقف في الدور التالت', 'جاري في الدور الخامس بيشتكي من الريحة، عايز 2 برجر', 'المحل عندكم في الدور التاني', 'الدور التالت عندنا بيترمم', 'حصل حريق في الدور 4', 'سيبوه عند الجيران في الدور 2']) expect([text, field(text, 'floor')?.[1]]).toEqual([text, 'unsure'])
    for (const [text, floor] of [['الاسانسير عطلان من الدور 3 والتوصيل للدور 7 شقة 12', '7'], ['المندوب طلع الدور 5 ومالقانيش، انا في الدور 6', '6'], ['الدور الاول محل واحنا الدور التالت', 'التالت'], ['العنوان 5 شارع النصر الدور التالت، لو مردتش سيبوه مع البواب في الدور الارضي', 'التالت']] as const) expect([text, field(text, 'floor')]).toEqual([text, [floor, 'likely']])
    for (const text of ['العنوان: عمارة 7 الدور 2 شقة 4 والاسانسير مش شغال', '5 شارع النصر الدور 2 شقة 4، عندي استفسار', 'الدور 2 شقة 4 فوق الصيدلية', 'ساكن في الدور 2 شقة 4', 'منى سعيد 01000000101 الدور 2 شقة 4']) expect([text, field(text, 'floor')?.[1], field(text, 'apartment')?.[1]]).toEqual([text, 'certain', 'certain'])
  })

  test('EXT-59 «ورا» and its kind reach over the noun after them, and the street belongs to the landmark', () => {
    for (const text of ['ورا بنزينة شارع البحر عمارة 5', 'قصاد مدرسة النور شارع البحر عمارة 5', 'جنب جامع النور شارع 9 عمارة 5', 'بعد كوبري شارع البحر عمارة 5', 'قدام مسجد عمارة 5 شارع البحر']) expect([text, field(text, 'street')?.[1], field(text, 'building')?.[1]]).toEqual([text, 'likely', 'likely'])
    expect(field('ورا بنزينة شارع البحر', 'landmark')).toEqual(['بنزينة شارع البحر', 'likely'])
    // The writer's own building before the landmark, and after a comma, is theirs.
    expect(field('عمارة 5 قصاد مدرسة شارع البحر', 'building')).toEqual(['5', 'certain'])
    expect(field('ساكن ورا مستشفى شارع البحر، عمارة 7', 'building')).toEqual(['7', 'certain'])
    expect(field('المجموع قبل الخصم 500 جنيه', 'landmark')).toBeNull()
  })

  test('EXT-60 a street stops before what describes the building, and a word that could be either is not certain', () => {
    for (const text of ['شارع النور البيت الاصفر', 'شارع النور العمارة البيضا', 'شارع النور المدخل الخلفي', 'شارع النور البوابة الحديد']) expect([text, field(text, 'street')]).toEqual([text, ['النور', 'certain']])
    expect(field('شارع النور البيضا', 'street')).toEqual(['النور', 'likely'])
    expect(field('شارع البحر الجديد', 'street')).toEqual(['البحر الجديد', 'likely'])
    expect(field('شارع الملك فيصل', 'street')).toEqual(['الملك فيصل', 'certain'])
  })
})

describe('numbers and days that say something else', () => {
  test('EXT-61 a year, a measure, a budget, a price, a rating, an age or a duration is not how many, and is listed as rejected', () => {
    for (const text of ['عايز كاوتش عربيتي 2018', 'عايز مكيف 2024', 'عايز فستان ميزانيتي 500', 'البرجر عندكم 8 من 10', 'البيتزا تقييمها 4/5', 'عايز فستان طولي 165', 'عايز قميص لابني عنده 12 سنة', 'عايز كرسي ارتفاعه 90', 'عايز كابل طوله 3 متر', 'عايز بيتزا بعد 30 دقيقة', 'عايز قميص كود 33', 'عايز مكيف 5.3', 'عايز تنظيف 3 غرف']) {
      const r = read(text)
      expect([text, r.fields.items?.map((i) => i.value.quantity), r.rejected.some((x) => x.code === 'not-a-quantity')]).toEqual([text, [null], true])
    }
    expect(items('عايز برجر ب 50')).toEqual(['برجر - likely'])
    for (const [text, want] of [['عايز برجر 2', 'برجر 2 certain'], ['عايز رز 5 كيلو', 'رز 5 certain'], ['عايز 2 تنظيف', 'تنظيف 2 certain'], ['عايز 3 كرسي ارتفاع 90', 'كرسي 3 certain'], ['عايز 3/4 كيلو كنافة', 'كنافة 0.75 certain'], ['عايز كنافة وزن 2 كيلو', 'كنافة 2 likely'], ['عايز 2 مناقيش', 'مناقيش 2 certain']] as const) expect([text, items(text)]).toEqual([text, [want]])
    // The number stands between two things and touches both.
    expect(items('تنظيف 3 مكيفات')[0]).toBe('تنظيف 3 unsure')
  })

  test('EXT-62 a visit that has been is no day to come, a budget is no total, and a wallet is no phone of the customer', () => {
    for (const [text, iso] of [['كنت عندكم الخميس', '2026-12-17'], ['كنا عندكم يوم الجمعة، عايز 3 بيتزا', '2026-12-18'], ['يوم الخميس كنت عندكم', '2026-12-17'], ['جيتلكم يوم الاحد ولقيت المحل مقفول', '2026-12-20']] as const) {
      const d = read(text).fields.date
      expect([text, d?.value.iso, d?.confidence]).toEqual([text, iso, 'unsure'])
    }
    expect(read('كنت عايز احجز يوم الجمعة 2 بيتزا').fields.date?.value.iso).toBe('2026-12-25')
    for (const text of ['ميزانيتي 500 جنيه', 'اخري 400 جنيه', 'الميزانية الاجمالية 2000 جنيه']) expect([text, field(text, 'money')?.[1]]).toEqual([text, 'unsure'])
    for (const text of ['فودافون كاش: 01000000101', 'انستاباي 01000000101', 'المبلغ محول من 01000000101']) expect([text, field(text, 'phone')?.[1], read(text).fields.phone?.reason.code]).toEqual([text, 'unsure', 'wallet-number'])
    expect(field('رقمي 01000000101 عليه فودافون كاش', 'phone')?.[1]).toBe('certain')
  })

  test('EXT-63 a name after a full stop is offered, «ت:» ends a name, and «ام …» after a label is an answer', () => {
    expect(field('عايز 2 برجر. منى سعيد', 'name')).toEqual(['منى سعيد', 'likely'])
    expect(field('عايز 3 بيتزا. شكرا. كريم عادل.', 'name')).toEqual(['كريم عادل', 'likely'])
    for (const text of ['البيتزا كانت حلوة. احمد جابها', 'البيتزا كانت حلوة. احمد محمود جابها', 'عايز بيتزا. محمد']) expect([text, field(text, 'name')]).toEqual([text, null])
    for (const text of ['الاسم: احمد حسن ت: 01000000101', 'الاسم احمد حسن ت 01000000101', 'الاسم: احمد حسن ت/ 01000000101']) expect([text, field(text, 'name'), field(text, 'phone')]).toEqual([text, ['احمد حسن', 'certain'], ['01000000101', 'certain']])
    for (const [text, name] of [['الاسم ام يوسف', 'ام يوسف'], ['الاسم: ام شيهانة', 'ام شيهانة'], ['الاسم ام سارة عايزة 2 برجر', 'ام سارة']] as const) expect([text, field(text, 'name')]).toEqual([text, [name, 'certain']])
  })

  test('EXT-64 an ordinary order is still answered whole and with certainty', () => {
    const f = read('عايز 2 برجر و3 بيتزا على 5 شارع النصر المعادي الدور 3 شقة 7 بكرة، الاسم منى سعيد 01000000101').fields
    expect(Object.entries(f).flatMap(([k, v]) => [v].flat().map((x) => `${k} ${x.confidence}`))).toEqual(['name', 'phone', 'date', 'street', 'building', 'floor', 'apartment', 'place', 'items', 'items'].map((k) => `${k} certain`))
  })
})
