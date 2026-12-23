export interface Customer {
  id: number
  name: string
}

/** يوحّد صور الكتابة حتى لا يضيع العميل بسبب همزة أو تشكيل أو حالة أحرف. */
function normalize(text: string): string {
  return (
    text
      // يفصل الهمزة والمدّة عن حاملها (أ إ آ ؤ ئ)، والعلامات عن الأحرف اللاتينية (é)
      .normalize('NFKD')
      // التشكيل والعلامات المفصولة، والتطويل، ومحارف الاتجاه غير المرئية
      .replace(/[\p{M}\p{Cf}\u0640]/gu, '')
      .toLowerCase()
      .replace(/ٱ/g, 'ا')
      .replace(/ة/g, 'ه')
      .replace(/[ىی]/g, 'ي')
      .replace(/ک/g, 'ك')
      // الأرقام العربية والفارسية إلى 0-9
      .replace(/[٠-٩۰-۹]/g, (digit) => String(digit.charCodeAt(0) & 0xf))
  )
}

/**
 * يُبقي العملاء الذين يحوي اسمهم كل كلمات البحث، بأي ترتيب، ولو جزءًا من كلمة.
 * يحافظ على ترتيب القائمة ولا يعدّلها، والبحث الفارغ يعرض الجميع.
 */
export function filterCustomers(customers: Customer[], query: string): Customer[] {
  const terms = normalize(query).split(/\s+/).filter(Boolean)

  return customers.filter((customer) => {
    const name = normalize(customer.name)
    // لتطابق «عبدالله» الاسم المكتوب «عبد الله»
    const joined = name.replace(/\s+/g, '')
    return terms.every((term) => name.includes(term) || joined.includes(term))
  })
}
