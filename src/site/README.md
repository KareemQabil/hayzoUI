<div dir="rtl" lang="ar">

# الموقع

الصفحة العامة للمشروع، وهي المسار الافتراضي لتطبيق الورشة (<span dir="ltr">`#/`</span>). كل قسم يقرأ من سجل، فالإضافة ملف واحد في الغالب.

## إضافة شيء جديد

| ما يُضاف | الملف | ما يصدّره |
|---|---|---|
| تجربة محرك | <span dir="ltr">`demos/<id>.demo.tsx`</span> | المكوّن بوصفه `default`، ونص `code`. المحرك غير المذكور في `demos/catalogue.ts` يحتاج سطرًا هناك أيضًا لعنوانه ووصفه. |
| مشغّل مشكلات | <span dir="ltr">`blind-spots/runners/<owner>.ts`</span> | `runners`: من اسم العملية `op` إلى نداء حقيقي على المكتبة. |
| مختبر مكوّن | <span dir="ltr">`src/pages/labs/<id>.lab.tsx`</span> | <span dir="ltr">`lab = { id, title: { ar, en }, component }`</span>. يحل محل عرض الموقع الذي يحمل المعرّف نفسه. |
| قسم | `sections/<Name>.tsx` | المكوّن بوصفه `default`، مع سطر في `sections/registry.ts`. |

## المسارات

- <span dir="ltr">`#/`</span> الصفحة كاملة، و<span dir="ltr">`#/site/<section>`</span> تنتقل إلى قسم منها.
- <span dir="ltr">`#/site/blind-spots/all`</span> و<span dir="ltr">`#/site/blind-spots/D11`</span> و<span dir="ltr">`#/site/engines/<id>`</span> و<span dir="ltr">`#/site/evidence/status`</span> صفحات مستقلة.
- <span dir="ltr">`#/site?mount=all`</span> تحمّل كل الأقسام والتجارب دفعة واحدة، للفحص الآلي.

## قواعد

- لا رقم يُكتب باليد. الأعداد من ملفات البيانات، ونتائج الاختبارات من `data/status.json` الذي ينتجه `node scripts/site-status.mjs`، وتقرير الفحص `data/audit.json` من `node scripts/site-audit.mjs`. والحقل الناقص يظهر «لا بيانات».
- المشغّل يستدعي المكتبة ولا يصلح نتيجتها. الحالة التي لا يخدمها المحرك تعيد `NotRunnable` مع السبب.
- حالات `needs_review` لا تُحسب نجاحًا ولا فشلًا.
- كل نص بلغتين من النوع `Bi`، والقيمة المخزّنة تُعرض بـ`Canonical` ولا تتبع خيارات العرض.
- الألوان والخطوط متغيرات في أول `site.css`، ومعها `accent` في `sections/Components.tsx`. والألوان من `design/brand/tokens.json`، والشعار يُستورد من `design/brand/` في `ui/Logo.tsx`.

## الحدود

مُتحقَّق من المنطق باختبارات الوحدات (<span dir="ltr">`ST-`</span>)، ومن الشكل بلقطات Chromium. لم يُجرَّب بقارئ شاشة ولا على هاتف حقيقي.

</div>
