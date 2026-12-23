<div dir="rtl" lang="ar">

# أنماط مربع النص

```ts
import { layer } from '@hayzo/styles/components/text-area'
```

`tokens.ts` طبقة رموز المكوّن (`hz-components-text-area`): كل رمز اسم بديل لرمز دلالي، بلا قيمة خاصة به. و`text-area.css` الوصفة داخل `@layer hayzo`، وتقرأ `--hz-component-text-area-*` فقط.

الاختبار `TA2-17` في `packages/react/src/components/text-area/` يتحقق من أن الرموز كلها مستعملة وتُحل في كل تجربة، ومن التباين (4.5:1 للنص و3:1 للحدود) في الفاتح والداكن، ومن أن ارتفاع السطر يكفي العربية.

حد معروف: حقل النظام الناعم (Soft) بلا حدّ ظاهر في الوضع العادي، وهو قرار ذلك النظام لكل الحقول.

</div>
