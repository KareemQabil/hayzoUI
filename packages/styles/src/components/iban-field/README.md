<div dir="rtl" lang="ar">

# أنماط حقل الآيبان

```ts
import { layer } from '@hayzo/styles/components/iban-field'
```

`tokens.ts` طبقة رموز المكوّن (`hz-components-iban-field`): كل رمز اسم بديل لرمز دلالي، بلا قيمة خاصة به. و`iban-field.css` الوصفة داخل `@layer hayzo`، وتقرأ `--hz-component-iban-field-*` فقط.

الاختبار `IB-12` في `packages/react/src/components/iban-field/` يتحقق من أن الرموز كلها مستعملة وتُحل في كل تجربة، ومن التباين (4.5:1 للنص و3:1 للحدود) في الفاتح والداكن، ومن أن ارتفاع السطر يكفي العربية.

حد معروف: حقل النظام الناعم (Soft) بلا حدّ ظاهر في الوضع العادي، وهو قرار ذلك النظام لكل الحقول.

</div>
