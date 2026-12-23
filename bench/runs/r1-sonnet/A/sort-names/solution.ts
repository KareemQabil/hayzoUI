// ترتيب ICU العربي: يتعامل مع الهمزات والتشكيل والتطويل، ويقدّم العربية على اللاتينية.
// numeric: حتى يأتي «عميل 2» قبل «عميل 10».
const collator = new Intl.Collator("ar", { numeric: true });

// مفتاح للمقارنة فقط؛ الأسماء المُرجعة تبقى كما أُدخلت.
function sortKey(name: string): string {
  return name
    .trim()
    .replace(/\s+/g, " ")
    .replace(/\u06A9/g, "\u0643") // الكاف الفارسية ← ك
    .replace(/\u06CC/g, "\u064A"); // الياء الفارسية ← ي
}

export function sortNames(names: string[]): string[] {
  return [...names].sort((a, b) => collator.compare(sortKey(a), sortKey(b)));
}
