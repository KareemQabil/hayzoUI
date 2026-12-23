// `numeric` يجعل «فرع ٢» قبل «فرع ١٠».
const collator = new Intl.Collator('ar', { numeric: true });

/**
 * مفتاح للمقارنة فقط؛ الاسم المعروض لا يتغيّر.
 * يعالج ما يأتي مع النص الملصوق ويُفسد الترتيب: أشكال العرض، وعلامات الاتجاه،
 * والمسافات الزائدة أو غير العادية، والكاف والياء الفارسيّتين (ک ی).
 */
function sortKey(name: string): string {
  return name
    .normalize('NFKC') // يحوّل أشكال العرض (ﻣﺤﻤﺪ) إلى حروفها
    .replace(/[\u061C\u200E\u200F\u202A-\u202E\u2066-\u2069]/g, '')
    .replace(/\u06A9/g, '\u0643') // ک ← ك
    .replace(/\u06CC/g, '\u064A') // ی ← ي
    .replace(/\s+/g, ' ') // تشمل U+00A0 و U+202F
    .trim();
}

/** ترتّب الأسماء أبجديًّا للعرض، وترجع قائمة جديدة دون تعديل الأصلية. */
export function sortNames(names: string[]): string[] {
  return names
    .map((name) => ({ name, key: sortKey(name) }))
    .sort(
      (a, b) =>
        collator.compare(a.key, b.key) ||
        // عند تساوي المفتاحين يُحتكم إلى الاسم كما كُتب.
        collator.compare(a.name, b.name),
    )
    .map(({ name }) => name);
}
