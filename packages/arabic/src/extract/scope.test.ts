/** The scope model: who says what about a value, and what a later clause does to an earlier one. All messages are made up. */
import { describe, expect, test } from 'vitest'
import { extractFields, type Confidence } from './index'

const PLACES = ['طنطا', 'المنصورة', 'المعادي', 'جدة', 'الرياض', 'السلام', '6 أكتوبر']
const GOODS = ['برجر', 'بيتزا', 'عصير', 'رز', 'سكر', 'كنافة', 'بسبوسة', 'كابل', 'فستان', 'قميص', 'كرسي', 'شنطة']
const SCHEMA = {
  name: 'name', phone: 'phone', money: 'money', date: 'date', street: 'street', building: 'building', landmark: 'landmark',
  place: { kind: 'place', places: PLACES }, items: { kind: 'items', catalogue: GOODS },
} as const
const OPTIONS = { region: 'EG', today: '2026-12-23' } as const
const read = (text: string) => extractFields(text, SCHEMA, OPTIONS)
const items = (text: string): string[] => (read(text).fields.items ?? []).map((i) => `${i.value.name} ${i.value.quantity?.decimal ?? '-'} ${i.confidence}`)
const date = (text: string): [string, Confidence] | null => {
  const d = read(text).fields.date
  return d ? [d.value.iso, d.confidence] : null
}
/** Every certain value, as «field: text». */
const certain = (text: string): string[] =>
  Object.entries(read(text).fields).flatMap(([field, found]) => [found].flat().filter((f) => f.confidence === 'certain').map((f) => `${field}: ${f.text}`))

const random = (seed: number) => () => {
  seed = (seed + 0x6d2b79f5) | 0
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296
}

describe('frames', () => {
  test('EXT-39 property (seed 20261223, 3000 cases): an order wrapped in a question, a condition, a forwarded advert or an earlier order leaves no certain value', () => {
    const next = random(20261223)
    const pick = <T,>(list: readonly T[]): T => list[Math.floor(next() * list.length)] as T
    const number = (): string => pick(['2', '٣', '4', 'اتنين', 'تلاتة', '٥', '6'])
    const free = (): string => {
      const list = [...new Set([pick(GOODS), pick(GOODS), pick(GOODS)])].map((g) => pick([`${number()} ${g}`, `${g} ${number()}`, `${number()} كيلو ${g}`, `${g} عدد 2`]))
      const rest = [pick(['بكرة', 'يوم الجمعة', '25/12/2026', 'النهاردة']), pick(['على طنطا', 'توصيل المعادي', 'شارع النصر']), pick(['ب 300 جنيه', '01000000101'])].filter(() => next() < 0.5)
      return [...list, ...rest].join(pick([' و ', '، ', '\n', ' + ']))
    }
    const form = (): string => ['الاسم: منى سعيد', 'الموبايل: 01000000101', 'العنوان: 5 شارع النصر، طنطا', `الطلب: ${number()} ${pick(GOODS)}`, 'الاجمالي: 300 جنيه', 'التوصيل يوم 25/12/2026', `عايز ${number()} ${pick(GOODS)}`].filter(() => next() < 0.6).join('\n')
    const frames: ReadonlyArray<(o: string) => string> = [
      (o) => `بكام ${o}؟`, (o) => `كم المجموع لو اخذت ${o}`, (o) => `هل عندكم ${o}؟`, (o) => `${o} بكام؟`, (o) => `${o}\nده لسه متاح؟`,
      (o) => `لو طلبت ${o}`, (o) => `اذا اخذت ${o} يكون فيه خصم`, (o) => `هاخد العرض في حالة ${o}`,
      (o) => `Forwarded\nعرض اليوم: ${o}`, (o) => `تمت إعادة التوجيه\nعروض الجمعة\n${o}\nللحجز 01000000102`, (o) => `عرض اليوم: ${o}`,
      (o) => `الطلب السابق كان ${o}`, (o) => `المرة اللي فاتت طلبت ${o}`, (o) => `كان طلبي القديم ${o}`,
    ]
    // A form with labels of its own needs an opening that announces it.
    const announced: ReadonlyArray<(o: string) => string> = [
      (o) => `لو طلبت كده:\n${o}`, (o) => `بكام الطلب ده:\n${o}`, (o) => `الطلب السابق كان:\n${o}`, (o) => `Forwarded\n${o}`, (o) => `رسالة محولة\nعرض اليوم\n${o}`,
    ]
    let bare = 0
    for (let i = 0; i < 3000; i++) {
      const order = i % 3 === 0 ? form() : free()
      const text = i % 3 === 0 ? pick(announced)(order) : pick(frames)(order)
      bare += certain(order).length
      expect({ text, certain: certain(text) }).toEqual({ text, certain: [] })
    }
    // The same orders without a frame are read with certainty, so the frames are what is tested.
    expect(bare).toBeGreaterThan(5000)
  }, 60_000)

  test('EXT-40 a frame reaches every item of a list, and not only the one beside its cue', () => {
    for (const text of ['كم المجموع لو اخذت 2 برجر و 3 بيتزا', 'لو طلبت 3 برجر و2 بيتزا وكيلو سكر هيوصلوا امتى؟', 'عندكم 2 برجر و3 بيتزا؟', 'الطلب السابق كان ٤ برجر و٣ بيتزا', 'وصلني الطلب ناقص ٢ برجر و٣ بيتزا', 'ابغى استرجع ٢ برجر و٣ بيتزا', 'عايز 2 برجر و3 بيتزا لو العرض لسه شغال'])
      expect([text, certain(text)]).toEqual([text, []])
  })

  test('EXT-41 an advert, a forwarded text and a quotation are not the writer’s order, their dates and phones included', () => {
    for (const text of ['عرض اليوم: 2 برجر ب 60 جنيه\nده لسه شغال؟', 'Forwarded\nعرض الجمعة: 3 بيتزا ب 200 جنيه يوم 25/12/2026 للحجز 01000000101\nالعرض ده لسه ساري؟', 'عروض نهاية السنة\n2 برجر + 3 بيتزا ب 250 جنيه\nالعرض ساري حتى 31/12/2026\nللحجز 01000000101', 'خصم 20% على 3 بيتزا لحد يوم الجمعة 25/12/2026\nاطلب الان 01000000101', '> عايز 2 برجر بكرة\nتمام وصل', 'قلتوا: «هنوصل 2 برجر بكرة»'])
      expect([text, certain(text)]).toEqual([text, []])
    // The writer’s own order under an advert is still an order.
    expect(certain('عرض اليوم: 2 برجر ب 60 جنيه\nعايز 3 بيتزا، الاسم: منى سعيد')).toEqual(['name: منى سعيد', 'items: 3 بيتزا'])
  })

  test('EXT-42 what an order holds beside a question, a condition or a complaint stays certain', () => {
    expect(items('عايز 2 برجر و3 بيتزا، التوصيل بكام؟')).toEqual(['برجر 2 certain', 'بيتزا 3 certain'])
    expect(items('2 برجر و3 بيتزا.\nبتوصلوا المعادي؟')).toEqual(['برجر 2 certain', 'بيتزا 3 certain'])
    expect(items('عايز 2 برجر\nلو الاوردر اتأخر الغوه')).toEqual(['برجر 2 certain'])
    expect(items('لو سمحت 2 برجر')).toEqual(['برجر 2 certain'])
    expect(items('عايز 2 برجر، البيتزا كانت باردة المرة اللي فاتت')[0]).toBe('برجر 2 certain')
    expect(certain('بكام التوصيل\nالاسم: منى سعيد\nالعنوان: طنطا')).toEqual(['name: منى سعيد', 'place: طنطا'])
    expect(certain('رقمي 01000000101 عندكم برجر؟')).toEqual(['phone: 01000000101'])
  })

  test('EXT-43 somebody else’s order, goods the writer has, and an order that was called off are not certain', () => {
    expect(items('صاحبي طلب 2 برجر وانا عايز 3 بيتزا')).toEqual(['برجر 2 unsure', 'بيتزا 3 certain'])
    for (const text of ['عندي 2 شنطة مقطوعين', 'اخويا اخد 2 برجر امبارح', 'خلاص مش عايز الاوردر\nالاسم: منى سعيد\n2 برجر', 'الاسم: منى سعيد\n2 برجر\nخلاص الغي', '2 برجر\nزود واحد']) expect([text, certain(text)]).toEqual([text, []])
  })
})

describe('days', () => {
  test('EXT-44 a day that is ruled out is not offered, and the bare weekday after it is read', () => {
    for (const [text, iso] of [['ابغى ٢ برجر، لا ترسلونه اليوم خلوه الاحد', '2026-12-27'], ['لا توصلوه الخميس خلوه الاحد', '2026-12-27'], ['لا تجيبوه بكرة، جيبوه الجمعة', '2026-12-25'], ['بلاش بكرة خليها بعد بكرة', '2026-12-25']] as const) expect([text, date(text)]).toEqual([text, [iso, 'likely']])
    expect(date('ماتبعتوش الاوردر النهاردة')).toBeNull()
    expect(read('ماتبعتوش الاوردر النهاردة').rejected.map((r) => [r.kind, r.code])).toContainEqual(['date', 'negated'])
  })

  test('EXT-45 a day in a question, a complaint, a quotation or beside an event is not certain; the day of an order is', () => {
    for (const text of ['كم سعر التوصيل بكرة؟', 'وانتم تقولون بكرة بكرة وما وصل شي', 'انتوا قلتوا الاوردر هيوصل بكرة ومجاش', 'حضرتك قلتلي الاحد 27/12/2026 وانا مستني', 'بكرة عندي امتحان', 'عيد ميلاد بنتي بكرة وعايز 2 برجر', 'عايزة 2 برجر، الفرح يوم 30/12/2026', 'انا مسافر يوم 25/12/2026 وعايز الاوردر قبلها']) expect([text, date(text)?.[1] === 'certain']).toEqual([text, false])
    for (const text of ['2 برجر بكرة', '2 برجر بكرة ان شاء الله', 'عايز 2 برجر لبكرة', 'موعد التوصيل: 25/12/2026', 'يوم الجمعة 25/12/2026 عايز 2 برجر', '٣ كيلو رز و٢ برجر ابعتوهم بكرة']) expect([text, date(text)?.[1]]).toEqual([text, 'certain'])
  })

  test('EXT-46 «ل» before a weekday is read, and the time a copied chat puts on a message is not a day', () => {
    expect(date('عايز 2 برجر للخميس')).toEqual(['2026-12-24', 'likely'])
    for (const text of ['[10:15 م، 22/12/2026] سها: عايزة 2 برجر', 'سها, [22/12/2026 10:15]\nعايزة 2 برجر', '[22/12, 10:15 PM] سها: عايزة 2 برجر', '22/12/2026 10:15 م\nعايز 2 برجر']) expect([text, date(text), items(text)]).toEqual([text, null, ['برجر 2 certain']])
  })
})

describe('a later clause', () => {
  test('EXT-47 what is taken out after it was listed is gone; what describes an item takes nothing out', () => {
    expect(items('عايز 2 برجر و3 بيتزا وكيلو سكر، بس من غير بيتزا')).toEqual(['برجر 2 certain', 'سكر 1 certain'])
    expect(items('2 برجر و3 بيتزا\nخلاص شيلوا البرجر')).toEqual(['بيتزا 3 certain'])
    expect(items('عايز 2 برجر و3 بيتزا\nالبيتزا لا').some((i) => i.startsWith('بيتزا'))).toBe(false)
    expect(items('مش عايز 3 بيتزا ولا 2 برجر، عايز 2 كيلو رز').map((i) => i.split(' ')[0])).toEqual(['رز'])
    expect(items('ابي ٢ برجر بدون بصل و٣ بيتزا')).toEqual(['برجر 2 certain', 'بيتزا 3 certain'])
    // Something is taken out, and which is not said.
    expect(certain('عايز 2 برجر و3 بيتزا\nشيلوا اخر واحد')).toEqual([])
  })

  test('EXT-48 the new value is preferred to the old one, and neither is certain', () => {
    const table: ReadonlyArray<readonly [string, 'phone' | 'place' | 'street' | 'money', string]> = [
      ['العنوان القديم ٥ شارع النصر طنطا، الجديد ٩ شارع البحر المنصورة', 'place', 'المنصورة'], ['العنوان القديم ٥ شارع النصر طنطا، الجديد ٩ شارع البحر المنصورة', 'street', 'البحر'],
      ['العنوان طنطا شارع البحر\nلا المنصورة شارع الجيش', 'place', 'المنصورة'], ['كنت ساكن طنطا ونقلت المنصورة', 'place', 'المنصورة'],
      ['رقمي القديم 01000000101 مقفول، الجديد 01200000202', 'phone', '01200000202'], ['رقمي 01000000101 مش بيرن كلموني على 01200000202', 'phone', '01200000202'],
      ['المجموع 300 جنيه والتوصيل 30 جنيه يبقى الكل 330 جنيه', 'money', '330 جنيه'], ['الاجمالي 300 جنيه، الاجمالي بعد الشحن 330 جنيه', 'money', '330 جنيه'], ['المجموع 500 جنيه، بالشحن 550 جنيه', 'money', '550 جنيه'],
    ]
    for (const [text, field, want] of table) {
      const found = read(text).fields[field]
      expect([text, found?.text, found?.confidence === 'certain']).toEqual([text, want, false])
    }
    expect(items('الطلب السابق كان ٤ برجر والحين نبي ٦ برجر')).toEqual(['برجر 6 likely'])
    // «Double it» is not computed, and the old figure is not passed off as the new.
    expect(items('الطلب السابق كان ٤ برجر والحين نبي الضعف')).toEqual(['برجر 4 unsure'])
  })
})

describe('items, places and people', () => {
  test('EXT-49 a length after an item may be its size, and a second kind of one item is not dropped in silence', () => {
    expect(items('عايز كابل ٢ متر')).toEqual(['كابل 2 unsure'])
    expect(items('عايز 2 متر كابل')).toEqual(['كابل 2 certain'])
    const r = read('عايز اتنين برجر لحمة وواحد فراخ')
    expect(r.fields.items?.map((i) => i.confidence)).toEqual(['unsure'])
    expect(r.rejected.map((x) => x.text)).toContain('واحد فراخ')
  })

  test('EXT-50 broken plurals, trays and one quantity for several items are read', () => {
    expect(items('عايز 3 فساتين و2 قمصان و4 شنط و3 كراسي')).toEqual(['فستان 3 certain', 'قميص 2 certain', 'شنطة 4 certain', 'كرسي 3 certain'])
    expect(read('عايز صينية كنافة وصينيتين بسبوسة').fields.items?.map((i) => [i.value.name, i.value.quantity?.decimal, i.value.quantity?.unit])).toEqual([['كنافة', '1', 'tray'], ['بسبوسة', '2', 'tray']])
    expect(items('عايز رز وسكر وعصير كله كيلو كيلو')).toEqual(['رز 1 likely', 'سكر 1 likely', 'عصير 1 likely'])
  })

  test('EXT-51 a street ends where a landmark begins, a greeting is not a district, and «6 أكتوبر» is a place in an address only', () => {
    const at = read('العنوان ٥ شارع النصر مسجد الرحمة طنطا').fields
    expect([at.street?.text, at.landmark?.text, at.place?.text]).toEqual(['النصر', 'مسجد الرحمة', 'طنطا'])
    expect(read('السلام عليكم ابي 2 برجر').fields.place).toBeUndefined()
    expect(read('العنوان حي السلام').fields.place?.text).toBe('السلام')
    expect(read('العنوان 6 أكتوبر شارع المحور').fields.place?.value).toBe('6 أكتوبر')
    expect(read('العنوان 6 أكتوبر شارع المحور').fields.date).toBeUndefined()
    expect(read('توصيل يوم 6 اكتوبر').fields.place).toBeUndefined()
  })

  test('EXT-52 the person written to is not the sender, and a name nobody listed is read after a clear label', () => {
    for (const text of ['استاذ كريم مساء الخير، انا سها عادل عايزة 2 برجر', 'يا استاذ كريم انا سها عادل عايزة 2 برجر']) expect([text, read(text).fields.name?.text]).toEqual([text, 'سها عادل'])
    expect(read('الاسم: شيهانة بارودي').fields.name?.text).toBe('شيهانة بارودي')
    expect(read('الاوردر باسم شيهانة بارودي').fields.name).toMatchObject({ text: 'شيهانة بارودي', confidence: 'likely' })
  })
})
