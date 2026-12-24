/** Made-up shop data. Prices, barcodes (the in-store range that starts with 2), names and phone numbers belong to nobody. */
import { money, type Money } from '@hayzo/arabic/money'

export const CURRENCY = 'EGP'
/** An example rate, not a statement about any country or product. */
export const SAMPLE_TAX_RATE = 14

export interface Product {
  id: string
  name: string
  /** What the customer pays for one unit, tax included. */
  price: Money<number>
  barcode: string
  stock: number
  /** Sold by weight: the quantity is a decimal number of kilograms. */
  weighed?: boolean
  /** The example rate applies to it. */
  taxed: boolean
}

const product = (n: number, name: string, minor: number, stock: number, rest: Partial<Product> = {}): Product => ({ id: `p${n}`, name, price: money(minor, CURRENCY), barcode: `2${String(n).padStart(6, '0')}`, stock, taxed: true, ...rest })

export const PRODUCTS: readonly Product[] = [
  product(1, 'قهوة تركي محوّجة 250 جم', 14500, 34),
  product(2, 'شاي أخضر 25 كيس', 6250, 120),
  product(3, 'مياه معدنية 1.5 لتر', 1200, 480, { taxed: false }),
  product(4, 'بسكويت Digestive بالشوكولاتة', 4875, 57),
  product(5, 'جبنة رومي قديمة', 23800, 9, { weighed: true, taxed: false }),
  product(6, 'زيتون أخضر مخلّل', 9600, 14, { weighed: true, taxed: false }),
  product(7, 'عصير مانجو طازج', 5500, 22),
  product(8, 'زبادي يوناني بالعسل والمكسرات', 3950, 41, { taxed: false }),
  product(9, 'كيك «أمّ علي»', 8900, 6),
  product(10, 'Croissant بالزبدة', 3500, 25),
  product(11, 'آيس كريم فانيليا', 4200, 30),
  product(12, 'إندومي خضار', 900, 200),
]

export interface Customer {
  id: string
  name: string
  /** E.164, or null when none was given. */
  phone: string | null
}

export const CUSTOMERS: readonly Customer[] = [
  { id: 'c1', name: 'منى عادل عبد الرحمن', phone: '+201000000001' },
  { id: 'c2', name: 'أحمد السيد', phone: '+201100000002' },
  { id: 'c3', name: 'علاء حسن', phone: '+201200000003' },
  { id: 'c4', name: 'علا حسن', phone: '+201200000004' },
  { id: 'c5', name: 'Mohamed Abdallah', phone: '+201500000005' },
  { id: 'c6', name: 'شركة النور للتوريدات', phone: '+201000000006' },
]
