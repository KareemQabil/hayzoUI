<div dir="rtl" lang="ar">

# <span dir="ltr">`@hayzo/tokens`</span>

محرك لرموز التصميم (design tokens): يأخذ طبقات من الألوان والمقاسات، ويدمجها بترتيب ثابت، ويخرج متغيرات CSS. يحدد كل رمز من يحق له تغييره، ويقول المحرك من أين جاءت كل قيمة.

**الحالة: alpha، ولم تُنشر على npm.** الاختبارات اختبارات وحدة، ولم يُجرَّب قارئ شاشة ولا جهاز حقيقي. التفاصيل المسجّلة في <span dir="ltr">[`docs/STATUS.md`](../../docs/STATUS.md)</span>. وإلى أن تُنشر الحزمة، تعمل الأمثلة التالية داخل هذا المستودع.

TypeScript خالصة بلا اعتماديات ولا DOM ولا React. وليس فيها تصميم hayzoUI نفسه: قيمه في <span dir="ltr">[`@hayzo/styles`](../styles/README.md)</span>، وهذه الحزمة هي المحرك وحده، وتصلح لأي نظام تصميم.

## مثال أول

لونان خام، ومعنى («لون الإجراء الرئيسي»)، وعلامة تجارية تبدّل اللون دون أن تعرف أين يُستعمل.

```ts
import { generateCssVariables, resolveTokens, type TokenLayer } from '@hayzo/tokens'

const base: TokenLayer = {
  id: 'base',
  type: 'primitive',
  tokens: [
    { path: 'color.palette.blue', type: 'color', value: '#2457A6', overridableBy: [] },
    { path: 'color.palette.green', type: 'color', value: '#1F6B4A', overridableBy: [] },
  ],
}
const meaning: TokenLayer = {
  id: 'meaning',
  type: 'semantic',
  tokens: [
    { path: 'color.action.primary', type: 'color', value: { $ref: 'color.palette.blue' }, overridableBy: ['theme'] },
    { path: 'control.height', type: 'dimension', value: { value: 40, unit: 'px' }, overridableBy: ['context'] },
  ],
}
const forest: TokenLayer = {
  id: 'forest',
  type: 'theme',
  tokens: [
    { path: 'color.action.primary', type: 'color', value: { $ref: 'color.palette.green' }, overridableBy: ['theme'] },
  ],
}

const result = resolveTokens([base, meaning, forest])
console.log(generateCssVariables(result).css)
```

```text
:root {
  --hz-color-action-primary: #1F6B4A;
  --hz-color-palette-blue: #2457A6;
  --hz-color-palette-green: #1F6B4A;
  --hz-control-height: 40px;
}
```

البادئة <span dir="ltr">`hz`</span> افتراضية، وتُغيَّر بالمعامل الثاني: <span dir="ltr">`generateCssVariables(result, 'shop')`</span>.

## نقاط الدخول

<span dir="ltr">`alpha`</span> تعني أن للوحدة اختبارات وحدة وحدودًا مكتوبة. و<span dir="ltr">`experimental`</span> تعني أن شكلها قد يتغير في أي إصدار. القائمة الكاملة للأسماء والأنواع في <span dir="ltr">[`docs/api/tokens.txt`](../../docs/api/tokens.txt)</span>.

| الوحدة | ما تفعله | أهم ما تصدّره | النضج | الشرح |
|---|---|---|---|---|
| <span dir="ltr">`@hayzo/tokens`</span> | المحرك: تحقق ودمج وتتبّع ومتغيرات CSS. ومعه كل ما في <span dir="ltr">`/color`</span>، ومجموعة طبقات مثال | <span dir="ltr">`resolveTokens`</span>، <span dir="ltr">`validateTokenLayers`</span>، <span dir="ltr">`generateCssVariables`</span>، <span dir="ltr">`toCssVariableName`</span>، <span dir="ltr">`LAYER_PRECEDENCE`</span>، <span dir="ltr">`createArabicPosStack`</span> | alpha | [المحرك](src/engine/README.md) |
| <span dir="ltr">`@hayzo/tokens/color`</span> | تباين WCAG 2.x واختيار لون يُقرأ على خلفيته | <span dir="ltr">`contrastRatio`</span>، <span dir="ltr">`meetsContrast`</span>، <span dir="ltr">`pickOnColor`</span>، <span dir="ltr">`adjustToContrast`</span> | alpha | [الألوان](src/color/README.md) |
| <span dir="ltr">`@hayzo/tokens/foundations`</span> | عقود بلا قيم: سياق التجربة (اللغة والاتجاه والكثافة…)، ووصف النظام البصري والعلامة والسياق | <span dir="ltr">`resolveContextLayers`</span>، <span dir="ltr">`DEFAULT_EXPERIENCE_CONTEXT`</span>، <span dir="ltr">`resolveExperienceContext`</span>، <span dir="ltr">`resolveExperiencePlan`</span> | experimental | [السياق](src/foundations/context/README.md)، [الأنماط](src/foundations/styles/README.md) |
| <span dir="ltr">`@hayzo/tokens/integration`</span> | ربط ما طلبته <span dir="ltr">`foundations`</span> بطبقات فعلية، ثم تشغيل المحرك عليها | <span dir="ltr">`resolveExperienceTokens`</span> | experimental | [الربط](src/integration/README.md) |

لنظام تصميم خاص بك يكفي المدخل الرئيسي. الوحدتان الأخيرتان لمن يبني تجارب متعددة من أجزاء لها إصدارات.

## ما يجب أن تعرفه قبل الاستعمال

### الطبقات وترتيبها

الترتيب ثابت من الأدنى إلى الأعلى، ولا يتأثر بترتيب المصفوفة. وإذا تكرر النوع نفسه، فالأخير في المصفوفة يغلب.

| الترتيب | نوع الطبقة | ما فيها |
|---:|---|---|
| 1 | <span dir="ltr">`primitive`</span> | القيم الخام: درجات اللون وسلّم المسافات |
| 2 | <span dir="ltr">`semantic`</span> | المعنى: لون النص، ارتفاع عنصر التحكم |
| 3 | <span dir="ltr">`theme`</span> | العلامة التجارية والمظهر الفاتح أو الداكن |
| 4 | <span dir="ltr">`visual-system`</span> | الشكل والحدود والظلال والخط |
| 5 | <span dir="ltr">`context`</span> | ظروف الاستعمال: شاشة لمس، جدول مكتظ |
| 6 | <span dir="ltr">`component`</span> | رموز كل مكوّن |
| 7 | <span dir="ltr">`recipe`</span> | الأنواع والمقاسات |
| 8 | <span dir="ltr">`instance`</span> | استثناء أخير صريح |

### الصلاحية: الطبقة الأعلى لا تغلب إلا بإذن

أول تعريف للرمز يحدد في <span dir="ltr">`overridableBy`</span> أنواع الطبقات التي يحق لها تغييره، ولا تستطيع طبقة لاحقة توسيع هذا الإذن ولا تغيير نوع الرمز. والمخالفة خطأ، لا قيمة تمر بصمت. هنا علامة تجارية تحاول تغيير ارتفاع الأزرار:

```ts
import { resolveTokens } from '@hayzo/tokens'

const height = (px: number) => ({
  path: 'control.height', type: 'dimension', value: { value: px, unit: 'px' }, overridableBy: ['context'],
})
const result = resolveTokens([
  { id: 'meaning', type: 'semantic', tokens: [height(40)] },
  { id: 'brand', type: 'theme', tokens: [height(20)] },
])

console.log(result.isValid, Object.keys(result.tokens).length)
console.log(result.issues[0]?.code)
console.log(result.issues[0]?.explanation)
```

```text
false 0
UNAUTHORIZED_OVERRIDE
Layer "brand" cannot override "control.height": the original definition does not permit layer type "theme".
```

مشكلة واحدة تبطل الناتج كله: <span dir="ltr">`tokens`</span> فارغة، و<span dir="ltr">`issues`</span> فيها كل المشكلات. لا ناتج جزئي ولا قيمة بديلة، فافحص <span dir="ltr">`isValid`</span> أولًا. والدالة لا ترمي على بيانات معطوبة، فيصلح أن تمرر لها ناتج <span dir="ltr">`JSON.parse`</span> مباشرة.

### المصدر: كل قيمة تقول من أين جاءت

```ts
import { createArabicPosStack, resolveTokens } from '@hayzo/tokens'

const result = resolveTokens(createArabicPosStack('dark', { visualSystem: true, context: true }))
const trace = result.traces['component.button.height.md']

console.log(trace?.finalValue, trace?.referenceChain)
console.log(trace?.sourceLayer.id, '|', trace?.valueSource.id)

const [step] = result.traces['control.height.md']?.overrideHistory ?? []
console.log(step?.from.id, '→', step?.to.id)
```

```text
{ value: 48, unit: 'px' } [ 'component.button.height.md', 'control.height.md' ]
arabic-pos-components | context-pos-touch
arabic-pos-semantics → context-pos-touch
```

<span dir="ltr">`referenceChain`</span> هي سلسلة الإشارات حتى القيمة الحرفية، و<span dir="ltr">`sourceLayer`</span> الطبقة التي عرّفت الرمز، و<span dir="ltr">`valueSource`</span> الطبقة التي جاءت منها القيمة نفسها، و<span dir="ltr">`overrideHistory`</span> ما استُبدل بإذن. والناتج نسخة مجمّدة: تعديل المدخلات بعده لا يغيّره.

### التباين يُحسب ولا يُفترض

المحرك لا يفحص التباين من نفسه. افحصه بدوال اللون:

```ts
import { contrastRatio, meetsContrast, pickOnColor } from '@hayzo/tokens/color'

console.log(contrastRatio('#FFFFFF', '#2457A6').toFixed(2), meetsContrast('#FFFFFF', '#2457A6'))
console.log(pickOnColor(['#F2C94C']).color)
```

```text
7.03 true
#000000
```

## الحدود

- **القيم المقبولة مجموعة محدودة من CSS:** عشرة أنواع في <span dir="ltr">`TOKEN_TYPES`</span>. الألوان ست عشرية وألوان النظام وأسماء قليلة، بلا <span dir="ltr">`oklch()`</span> ولا <span dir="ltr">`rgb()`</span> ولا <span dir="ltr">`calc()`</span>. الجدول الكامل في [شرح المحرك](src/engine/README.md).
- **التباين** بمعادلة WCAG 2.x في sRGB فقط، ولم يُقارَن بما يحسبه متصفح. وألوان النظام لا تُحسب لأن قيمتها عند المستخدم.
- **لا طبقة للحالات:** <span dir="ltr">`hover`</span> و<span dir="ltr">`pressed`</span> تُكتب في مسار الرمز نفسه، مثل <span dir="ltr">`component.button.background.pressed`</span>.
- **لا شبكة ولا سجل:** الطبقات تُمرَّر كلها في الذاكرة. و<span dir="ltr">`integration`</span> يطابق المعرّف والإصدار حرفيًا، ولا يختار أحدث إصدار.
- **<span dir="ltr">`foundations`</span> لا تستنتج:** الاتجاه لا يؤخذ من اللغة، وإعدادات النظام لا تُقرأ من المتصفح. كلاهما يمرَّر صراحة.
- الطبقات المسماة <span dir="ltr">`arabicPos…`</span> مثال للتجربة والاختبار، وليست تصميم المنتج.

</div>
