<div dir="rtl" lang="ar">

# الإصدار

لم يُنشر شيء بعد، وكل ما هنا معدّ ومعطّل. لا يخرج شيء إلى npm إلا بيد المالك.

## كيف تصل الحزمة إلى مشروع غيرنا

داخل المستودع تشير الصادرات إلى المصدر (<span dir="ltr">`src/`</span>)، فلا يحتاج التطوير إلى بناء. وعند الحزم يستبدل pnpm بها ما في <span dir="ltr">`publishConfig`</span>، وهو يشير إلى <span dir="ltr">`dist/`</span>. وهذا يعني شيئًا واحدًا مهمًا: **احزم بـ <span dir="ltr">`pnpm pack`</span> أو بالسكربت، لا بـ <span dir="ltr">`npm pack`</span>**، لأن npm يتجاهل هذا الاستبدال فتخرج حزمة تشير إلى ملفات ليست فيها.

ما يُنشر، ودرجة نضج كل نقطة دخول، مكتوب في موضع واحد: <span dir="ltr">`scripts/release/packages.mjs`</span>. وبعد تعديله شغّل <span dir="ltr">`node scripts/release/sync-exports.mjs`</span>.

### الأنماط (CSS)

كل مكوّن يستورد ورقة أنماطه بنفسه، فلا يفعل المستخدم شيئًا:

| أين | ما يحدث |
|---|---|
| Vite وwebpack وTurbopack وغيرها | تدخل أنماط المكوّنات المستعملة وحدها في ملف التطبيق |
| Next.js (App Router) | الشيء نفسه. وكل وحدة تستعمل خطّافات React تبدأ بـ <span dir="ltr">`'use client'`</span>، فتُستورد المكوّنات من صفحة خادم مباشرة، وتبقى العقود والبيانات والدوال الخالصة مقروءة على الخادم |
| Node بلا مجمّع (اختبارات، توليد HTML) | تُستبدل ورقة الأنماط بوحدة فارغة، فلا يفشل الاستيراد |
| من يريد ملفًا واحدًا | <span dir="ltr">`@hayzo/styles/styles.css`</span>. ولمنع نسخة المكوّنات أضف الشرط <span dir="ltr">`hayzo-no-css`</span> إلى شروط الحل في المجمّع (<span dir="ltr">`resolve.conditions`</span> في Vite). جُرّب في Vite وحده |

## الفحوص، بالترتيب الذي يجريها به CI

</div>

```bash
node scripts/checks/guards.mjs        # import direction, cycles, purity, generated files, notices
node scripts/release/build.mjs        # dist/ for every package
node scripts/checks/api.mjs           # public surface = docs/api
node scripts/checks/sizes.mjs         # gzip budgets
node scripts/release/pack.mjs         # tarballs
node scripts/release/consumer.mjs     # clean Node, Vite and Next projects

pnpm build
pnpm --dir e2e install --ignore-workspace
HAYZO_CONSUMERS=/tmp/hayzo-consumers pnpm --dir e2e exec playwright test --project=chromium
```

<div dir="rtl" lang="ar">

حين يفشل فحص الواجهة أو الحجم لأن التغيير مقصود: أعد تشغيله مع <span dir="ltr">`--update`</span>، وراجع الفرق كما تراجع الكود، ثم أودعه.

## مع كل تعديل يراه المستخدم

شغّل <span dir="ltr">`pnpm exec changeset`</span> واكتب سطرًا لمن سيقرأ سجل التغييرات. الحزم كلها تصدر برقم واحد ما دمنا قبل <span dir="ltr">`1.0`</span>، فلا يسأل أحد أي نسخة من <span dir="ltr">`@hayzo/react`</span> توافق أي نسخة من <span dir="ltr">`@hayzo/arabic`</span>.

قبل <span dir="ltr">`1.0`</span>: التغيير الكاسر <span dir="ltr">`minor`</span>، وما سواه <span dir="ltr">`patch`</span>. ونقطة الدخول الموسومة <span dir="ltr">`experimental`</span> قد تتغير في أي إصدار.

اخترنا Changesets لأنه يحسب أرقام الحزم المترابطة وسجل تغييرات كل منها، وهو أداة تطوير فقط لا تدخل أي حزمة.

## قبل أول إصدار: ما يفعله المالك مرة واحدة

1. قرار الرخص. <span dir="ltr">`node scripts/checks/notices.mjs --blockers`</span> يسرد المصادر التي تصل إلى حزمة ولم يُبتّ فيها. القرار يُكتب في <span dir="ltr">`knowledge/tools/licences.json`</span>، أو يُستبدل المصدر في قاعدة المعرفة. وليس هذا الجرد رأيًا قانونيًا.
2. حجز النطاق <span dir="ltr">`@hayzo`</span> على npm، مع تفعيل المصادقة الثنائية.
3. إنشاء بيئة باسم <span dir="ltr">`npm-release`</span> في إعدادات المستودع: المالك مراجعًا مطلوبًا، والفرع <span dir="ltr">`main`</span> وحده.
4. في تلك البيئة: السر <span dir="ltr">`NPM_TOKEN`</span> (رمز محدود بالنطاق وبمدة قصيرة)، والمتغير <span dir="ltr">`NPM_RELEASE_ENABLED`</span> بقيمة <span dir="ltr">`true`</span>.

**أنشئ البيئة قبل أول تشغيل.** إن لم تكن موجودة أنشأها GitHub بلا مراجع. ولن يُنشر شيء حينها لأن السر والمتغير غائبان، لكن الموافقة لن تُطلب.

بعد نشر الحزم أول مرة يمكن ربطها بالنشر الموثوق (trusted publishing) في npm، ثم حذف الرمز.

## إصدار نسخة

1. فرع جديد. للنسخ التجريبية مرة واحدة: <span dir="ltr">`pnpm exec changeset pre enter alpha`</span>.
2. <span dir="ltr">`pnpm exec changeset version`</span> يكتب الأرقام وملفات <span dir="ltr">`CHANGELOG.md`</span> ويحذف ملفات التغيير. راجعها وادمجها في <span dir="ltr">`main`</span>.
3. شغّل «Release to npm» من تبويب Actions و<span dir="ltr">`publish`</span> غير محددة. هذه بروفة: تبني وتفحص وتحزم وتطبع ما يمنع النشر.
4. شغّلها ثانية مع <span dir="ltr">`publish`</span>. تنتظر موافقة المالك، ثم ترفع الحزم مع إثبات المصدر (provenance): أي إيداع وأي مسار بناها.
5. ضع وسم git بعد نجاح الرفع. المسار لا يملك حق الكتابة في المستودع عمدًا.

إن توقف الرفع في منتصفه فأعد التشغيل: ما نُشر يُتخطى. ولا يمكن استبدال نسخة منشورة؛ يُصدر رقم جديد، وتُعلَّم المعيبة بـ <span dir="ltr">`npm deprecate`</span>.

## ما لم يُجرَّب

مسار النشر نفسه لم يعمل على GitHub ولا مرة، ولم يُرفع شيء إلى npm. المجرَّب محليًا: كل الفحوص أعلاه، وحساب الأرقام وسجلات التغيير بـ Changesets في نسخة مؤقتة، ورفض <span dir="ltr">`publish.mjs --publish`</span> خارج المسار.

</div>
