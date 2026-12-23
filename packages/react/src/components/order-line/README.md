<div dir="rtl" lang="ar">

# OrderLine وOrderSummary

```tsx
<ul><OrderLine name="قهوة Espresso" quantity={2} unitPrice={money(3500, 'EGP')} /></ul>
```

كمية × اسم × سعر الوحدة، والإجمالي محسوب لا مُمرَّر. الاختبار `OL-01` يشغّل هذا المقطع. وللطلب كله:

```tsx
<OrderSummary lines={[{ name: 'قهوة', quantity: 2, unitPrice: money(3500, 'EGP') }]} tax={{ rate: 14 }} />
```

**مستوى الدليل:** اختبارات وحدات في jsdom، ونظرة بالعين في Chromium بلا واجهة. لم يُجرَّبا بقارئ شاشة ولا في متصفح آخر.

## القواعد

- **لا أعداد عائمة.** كل مبلغ بالوحدات الصغرى، والحساب من `@hayzo/arabic/escpos` (`lineTotals` و`receiptTotals`). وهي الدوال التي تطبع الإيصال، فلا يختلف ما على الشاشة عمّا على الورق.
- الكمية عدد عشري دقيق: `quantity="0.750" unit="كجم"`. وتقريب حاصل الضرب `rounding`، والافتراضي `'half-up'`.
- الاسم المختلط يُعزل فيه الجزء الأجنبي، والمبلغ قطعة واحدة لا تنقلب مع ما حولها.
- `tax.rate` مُدخَل بلا قيمة افتراضية. و`taxRate: null` على صنف تعني بلا ضريبة.
- `OrderLine` عنصر `<li>`، فمكانه داخل قائمة.

## الخصائص

| OrderLine | المعنى |
|---|---|
| `name`، `quantity` (1)، `unit`، `unitPrice`، `note` | بيانات الصنف |
| `discount` | نسبة (`10`) أو مبلغ `Money` |
| `actions` | عناصر تحكم: حقل كمية أو زر حذف |
| `rounding`، `labels` | |

| OrderSummary | المعنى |
|---|---|
| `lines` | الأصناف. أضف `id` لكل صنف ليبقى سطره ثابتًا عند الحذف (`OL-07`). |
| `tax`، `discount`، `rounding`، `totals`، `currency` | كما في `ReceiptDocument` |
| `renderActions(line, index)`، `label`، `headingLevel`، `labels` | |

الطلب الفارغ يعرض «لا أصناف في الطلب بعد». وإذا لم تُعرف العملة لم يُعرض إجمالي (`OL-06`).

## الحدود المعروفة

- تغيّر الإجمالي لا يُعلَن لقارئ الشاشة.
- الطلب الطويل يُعرض كله (بلا عرض افتراضي للأسطر).

الاختبارات: من `OL-01` إلى `OL-15`.

</div>
