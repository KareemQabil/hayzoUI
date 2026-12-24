<div dir="rtl" lang="ar">

# نشر بيئة العمل على Vercel

ينشر تكامل Git في Vercel تطبيق بيئة العمل (المعامل والتوثيق والمرجع القديم) من المستودع `KareemQabil/hayzoUI`. لا شيء في هذا المستودع يطلق النشر، بل يبني Vercel عند كل دفع (push).

- العنوان: https://hayzoui.vercel.app
- البناء: `pnpm install --frozen-lockfile` ثم `pnpm run build`، والمخرجات في `dist` (انظر `vercel.json`)، على Node 22.
- ينتج عن كل دفع إلى فرع نشر معاينة خاص به. ويتبع عنوان الإنتاج فرع الإنتاج المحدد في مشروع Vercel ضمن *Settings → Git*.
- الموقع ظاهر لمحركات البحث منذ <span dir="ltr">2026-12-24</span>، وصفحاته كلها خلف عنوان واحد لأن التنقل فيه بعد علامة `#`. ووسوم المشاركة في `index.html`، وصورتها `public/social-preview.png` نسخة من `design/brand/social-preview.png`.

## ما لا يتحكم فيه هذا المستودع

- فرع الإنتاج، واشتراط تسجيل الدخول إلى Vercel لفتح نسخ المعاينة (Deployment Protection)، كلاهما من إعدادات مشروع Vercel.
- متغيرات البيئة: لا حاجة إلى أي منها.

</div>
