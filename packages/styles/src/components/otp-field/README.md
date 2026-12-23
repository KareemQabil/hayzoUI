<div dir="rtl" lang="ar">

# أنماط حقل رمز التحقق

```ts
import { layer } from '@hayzo/styles/components/otp-field'
```

`tokens.ts` طبقة رموز المكوّن (`hz-components-otp-field`): كل رمز اسم بديل لرمز دلالي، بلا قيمة خاصة به. و`otp-field.css` الوصفة داخل `@layer hayzo`، وتقرأ `--hz-component-otp-field-*` فقط.

الاختبار `OT-16` في `packages/react/src/components/otp-field/` يتحقق من أن الرموز كلها مستعملة وتُحل في كل تجربة، ومن التباين (4.5:1 للنص و3:1 للحدود) في الفاتح والداكن، ومن أن ارتفاع السطر يكفي العربية.

حد معروف: حقل النظام الناعم (Soft) بلا حدّ ظاهر في الوضع العادي، وهو قرار ذلك النظام لكل الحقول.

</div>
