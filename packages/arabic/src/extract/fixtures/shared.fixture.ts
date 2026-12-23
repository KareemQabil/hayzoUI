/**
 * Labelled synthetic messages for the extract engine: shared shape, catalogue and places.
 *
 * Every name, address and order is invented. Phone numbers use runs of zeros and repeated digits, IBANs are the
 * published documentation examples or were computed from an invented account number. Test data only: nothing here
 * is imported by the engine.
 *
 * Labelling rules
 *  - `gold` holds what a careful person would write down from the message alone. A field that is not there is absent.
 *  - An array of several values means the message really allows each of them (two phones with nothing to choose by,
 *    «الخميس الجاي» on a Wednesday). Any of them counts as correct, but marking one `certain` counts as WRONG.
 *  - money: the stated total; without one, the only amount; without one, every amount is acceptable.
 *  - items: «label=quantity unit»; «?» when the message gives no single exact quantity. No quantity is assumed.
 *    «a|b=?» when the message names a product that several catalogue entries fit.
 *  - street, building, floor, apartment, landmark: the value without its label («التحرير», not «شارع التحرير»).
 *  - The day the messages are read is 2026-12-23, a Wednesday.
 */
export interface Gold {
  name?: string | string[]
  phone?: string | string[]
  money?: string | string[]
  items?: string[]
  date?: string | string[]
  place?: string | string[]
  street?: string | string[]
  building?: string | string[]
  floor?: string | string[]
  apartment?: string | string[]
  landmark?: string | string[]
  iban?: string | string[]
  code?: string | string[]
  note?: string | string[]
}

export type Style = 'egyptian' | 'saudi' | 'formal' | 'typos' | 'emoji' | 'voice' | 'forwarded' | 'mixed' | 'trap'

export interface LabelledMessage {
  id: string
  region: 'EG' | 'SA'
  style: Style
  text: string
  gold: Gold
  /** The message holds more than one person or order. */
  multiple?: true
}

export const message = (id: string, region: 'EG' | 'SA', style: Style, text: string, gold: Gold, multiple?: true): LabelledMessage =>
  multiple ? { id, region, style, text, gold, multiple } : { id, region, style, text, gold }

export const TODAY = '2026-12-23'

export interface Product {
  name: string
  aliases?: string[]
}

export const CATALOGUE: Product[] = [
  { name: 'طماطم', aliases: ['قوطة'] },
  { name: 'خيار' },
  { name: 'بطاطس' },
  { name: 'بصل' },
  { name: 'بصل أحمر' },
  { name: 'جبنة رومي' },
  { name: 'جبنة بيضا', aliases: ['جبنة بيضاء'] },
  { name: 'جبنة موتزاريلا' },
  { name: 'زبدة' },
  { name: 'لبن', aliases: ['حليب'] },
  { name: 'رز', aliases: ['أرز'] },
  { name: 'سكر' },
  { name: 'عدس' },
  { name: 'فراخ', aliases: ['دجاج'] },
  { name: 'لحمة مفرومة', aliases: ['لحم مفروم'] },
  { name: 'كفتة' },
  { name: 'بيض' },
  { name: 'عيش', aliases: ['خبز'] },
  { name: 'موز' },
  { name: 'تفاح' },
  { name: 'برتقال' },
  { name: 'مانجو' },
  { name: 'برجر', aliases: ['برغر', 'burger'] },
  { name: 'بيتزا', aliases: ['pizza'] },
  { name: 'شاورما' },
  { name: 'كبسة' },
  { name: 'مندي' },
  { name: 'تمر' },
  { name: 'تمر سكري' },
  { name: 'قهوة' },
  { name: 'قهوة عربية' },
  { name: 'شاي' },
  { name: 'زيت' },
  { name: 'عسل' },
  { name: 'مياه', aliases: ['مية', 'موية'] },
  { name: 'بيبسي', aliases: ['pepsi'] },
  { name: 'عصير برتقال' },
  { name: 'تيشيرت', aliases: ['تي شيرت', 'tshirt', 't-shirt'] },
  { name: 'بنطلون' },
  { name: 'عباية' },
  { name: 'جزمة' },
  { name: 'عطر', aliases: ['perfume'] },
  { name: 'كشكول' },
  { name: 'كنافة' },
  { name: 'بسبوسة' },
  { name: 'كيكة شوكولاتة', aliases: ['chocolate cake'] },
]

export const PLACES: string[] = [
  'القاهرة', 'الجيزة', 'الإسكندرية', 'المنصورة', 'طنطا', 'الزقازيق', 'أسيوط', 'سوهاج', 'المنيا', 'بورسعيد', 'السويس', 'دمياط',
  'الرياض', 'جدة', 'مكة', 'المدينة المنورة', 'الدمام', 'الخبر', 'أبها', 'تبوك', 'الطائف', 'بريدة',
]
