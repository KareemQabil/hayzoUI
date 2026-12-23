<div dir="rtl" lang="ar">

# @hayzo/tokens/color

تباين WCAG خالصًا، والعمليات اللونية القليلة التي تحتاجها السمة. بلا DOM وبلا اعتماديات، ويعمل في Node مباشرة.

```ts
import { contrastRatio, meetsContrast } from '@hayzo/tokens/color' // or from '@hayzo/tokens'

contrastRatio('#FFFFFF', '#2457A6') // 7.03 — white on the brand blue
meetsContrast('#FFFFFF', '#2457A6') // true: at least 4.5:1, the minimum for body text
```

الاختبار `CON-01` يشغّل هذا المقطع كما هو.

**مستوى الدليل: اختبارات وحدات فقط** (`contrast.test.ts` من `CON-01` إلى `CON-13`: نقاط ثابتة، وثلاثة اختبارات خصائص
ببذور معلنة مقابل نموذج WCAG بسيط، وحالات فشل، وميزانية زمنية؛ و`review.test.ts` من `CNR-01` إلى `CNR-06`: مدخلات
عدائية وحدود). لم تُقارَن النتائج بما يحسبه متصفح أو أداة فحص إتاحة.

## الواجهة العامة

| ما يُصدَّر | ما يفعله |
|---|---|
| `contrastRatio(foreground, background)` | نسبة تباين WCAG 2.x، من 1 إلى 21. اللون الأمامي نصف الشفاف يُركَّب فوق الخلفية أولًا. |
| `meetsContrast(foreground, background, use = 'text')` | `use` هو `'text'` (4.5) أو `'large'` (3) أو `'ui'` (3) أو رقم. |
| `CONTRAST_MINIMUM`، `CONTRAST_ENHANCED` | `{ text: 4.5, large: 3, ui: 3 }` و`{ text: 7, large: 4.5, ui: 4.5 }`. |
| `relativeLuminance(color)` | النصوع النسبي في WCAG، من 0 إلى 1. |
| `parseColor(input)` | `{ r, g, b, a }`، أو `null` لكل ما لا تُحسب قيمته. لا يرمي أبدًا. |
| `toHex(color)` | الصيغة الست عشرية القانونية بحروف كبيرة؛ وتُكتب الشفافية حين لا يكون اللون معتمًا فقط. |
| `compositeOver(foreground, background)` | تركيب «المصدر فوق» على خلفية معتمة. |
| `mixColors(from, to, weight)` | مزج مستقيم في sRGB، والوزن محصور بين 0 و1. |
| `pickOnColor(backgrounds, { candidates?, minimum? })` | المرشّح (الافتراضي أبيض / أسود) صاحب أفضل نسبة في أسوأ خلفية؛ و`meets` يقول هل بلغ الحد الأدنى. |
| `adjustToContrast(color, backgrounds, minimum = 4.5)` | يحرّك اللون نحو الأسود أو الأبيض بأصغر مزج يبلغ الحد الأدنى على كل خلفية؛ و`adjusted` و`meets` يقولان ما حدث. |
| `ColorError` | ترميه دوال الحساب؛ و`code` فيه `INVALID_COLOR` أو `TRANSLUCENT_BACKGROUND` أو `INVALID_RATIO` أو `NO_CANDIDATES`، والرسالة تقول طريقة الإصلاح. |

الألوان المقبولة هي ما يحسبه المحرك: `#RGB` و`#RGBA` و`#RRGGBB` و`#RRGGBBAA` و`black` و`white` و`transparent`.
والأرقام الست عشرية لاتينية فقط: الأرقام العربية المشرقية والفارسية والأرقام العريضة ومحارف الاتجاه داخل اللون تعطي
`null`، ولا تُحوَّل (`CNR-01`).

## الثوابت

- النسبة متناظرة، وبين 1 و21، وتساوي تعريف WCAG 2.2 (فُحصت مقابل تنفيذ مستقل على 1000 زوج ببذرة معلنة).
- الخلفية يجب أن تكون معتمة. الخلفية نصف الشفافة `TRANSLUCENT_BACKGROUND`، لا تخمين لما وراءها.
- `pickOnColor` بالمرشّحين الافتراضيين يبلغ 4.5:1 دائمًا على خلفية واحدة (الأبيض أو الأسود يبلغها دائمًا).
- `adjustToContrast` يرجع المدخل كما هو إن كان يبلغ الحد الأدنى، وتكراره لا يغيّر الناتج، ويقول `meets: false` بدل
  أن يرجع لونًا لا يمر.
- الألوان التي لا تُحسب قيمتها — ألوان النظام في CSS، و`currentColor`، وكل ما لا يُحلَّل — تعطي `null` من
  `parseColor` و`INVALID_COLOR` من دوال الحساب.

## الحدود المعروفة

- تباين WCAG 2.x فقط. لا APCA ولا فضاء لوني إدراكي؛ `mixColors` و`adjustToContrast` يعملان على خط sRGB مستقيم،
  فاللون المحرَّك كثيرًا يفقد تشبّعه ولا يحتفظ بصبغته كما تدركها العين.
- sRGB فقط: لا `color()` ولا `oklch()` ولا `rgb()` ولا أسماء ألوان غير الثلاثة المذكورة.
- النسبة لا تقول شيئًا عن حجم النص ولا وزنه ولا تنعيم حوافه. و«النص الكبير» حكم يصدره المستدعي.
- `adjustToContrast` مع خلفيات على جانبَي اللون يجد لونًا يمر، وليس بالضرورة أقرب لون.

</div>
