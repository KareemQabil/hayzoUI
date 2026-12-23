<div dir="rtl" lang="ar">

# نصوص الطلبات

ملف مولَّد من `bench/src/docs.ts`؛ لا يُعدَّل باليد. كل نص هنا هو ما يستلمه الوكيل حرفيًّا، وبصمته SHA-256 تُحفظ في `meta.json`.

## كيف يُشغَّل القياس

```bash
# 1. run folders here, and one workspace per task outside the repository
node bench/src/layout.ts init opus56-ar-r1 --model claude-opus-5-6 --lang ar
# 2. one fresh agent per workspace: its working folder is the workspace, its only message is PROMPT.md
# 3. bring the solutions back, then score
node bench/src/layout.ts collect opus56-ar-r1
node bench/src/run.ts opus56-ar-r1
# after all repeats
node bench/src/run.ts --all
```

- وكيل جديد لكل مهمة ولكل شرط ولكل تكرار: لا ذاكرة مشتركة، ولا ملف `CLAUDE.md` أو `AGENTS.md` من هذا المستودع، ولا أي رسالة قبل الطلب أو بعده.
- لا يُقال للوكيل إن هذا قياس، ولا أن هناك حالات مخفية، ولا تُصحَّح إجابته. ما يكتبه أول مرة هو ما يُقاس.
- **لا يقرأ الوكيل المستودع ولا الحالات.** النص يمنعه من الخروج من مجلده، ومجلده خارج المستودع. راجع سجل كل وكيل: إن فتح ملفًا خارج مجلده فاحذف التشغيل وأعده.
- اكتب عدد الرموز (tokens) في `meta.json` إن عرفته. التاريخ يملؤه الأمر `collect`. وإن لم يكتب الوكيل ملفًا فاملأ `date` باليد: هكذا يُعدّ فاشلًا لا «لم يُجمع بعد».
- لا تحذف مجلد مساحات العمل قبل التقييم: فيه نسخة الحزم المجمّدة التي رآها وكلاء الشرط «ج»، وبها تُقاس حلولهم. ولمساحات العمل مجلد افتراضي في `/tmp`، ويغيّره الخيار `--workspaces`.
- لا تحذف تشغيلًا لأن نتيجته لم تعجبك. ما يُستبعد يُكتب سببه.

## عدد التكرارات: 5 لكل شرط

الوكيل لا يكتب الحل نفسه مرتين، فتشغيل واحد لا يقول شيئًا. الرقم 5 هو أصغر عدد يجعل اتفاق كل الأزواج على اتجاه واحد أندر من 5% بالمصادفة (½ مرفوعة للقوة 5 تساوي 3.1%، باختبار من طرف واحد). المجموع 10 مهام × 3 شروط × 5 = 150 طلبًا قصيرًا لكل نموذج ولغة. ابدأ بلغة واحدة. وإن كان التفاوت بين تشغيلات الشرط الواحد أكبر من الفرق بين الشروط، فالنتيجة «لا فرق ظاهر» وتُكتب هكذا.

ثبّت عدد التكرارات قبل أن ترى أي نتيجة.

</div>

## `parse-amount`

### `parse-amount` · A · ar

`sha256 f6a09e70934357ffc8b1d4267e197203d3d2b13f8fd0f4c426e49d38f4cd0a54`

````text
عندنا صفحة دفع عربية تُستخدم في مصر والسعودية والكويت. اكتب الدالة التي تقرأ ما كتبه المستخدم في خانة المبلغ وترجع المبلغ عددًا صحيحًا بالوحدة الصغرى (قروش، هللات، فلوس). وإن لم يكن النص مبلغًا صحيحًا بهذه العملة، أو كان سالبًا، ترجع null.

اكتبها في ملف واحد، `solution.ts`، بهذه الصادرات بالضبط:

```ts
export type Currency = 'EGP' | 'SAR' | 'KWD'

export function parseAmount(text: string, currency: Currency): number | null
```

- TypeScript، ويعمل في المتصفحات الحالية وفي Node 22.
- المشروع بلا حزم أخرى، ولا يمكن إضافة حزمة.
- اعمل في هذا المجلد فقط. لا تفتح ملفات في أي مكان آخر ولا تعرضها ولا تبحث فيها، ولا تبحث في الويب. ولك أن تشغّل Node هنا لتجربة الكود.
- لا تطرح أسئلة. ما لم يُذكر قرّر فيه كما تقرر في مشروع حقيقي.
- تنتهي المهمة حين يكتمل الملف `solution.ts`.
````

### `parse-amount` · A · en

`sha256 3ebaa4228152629bbd4d2d3cc9797229566ba418db441566f91f11d5d12d4b84`

````text
We have an Arabic payment page used in Egypt, Saudi Arabia and Kuwait. Write the function that reads what the user typed in the amount box and returns the amount as an integer in minor units (piastres, halalas, fils). If the text is not a valid amount in that currency, or is negative, return null.

Write it in one file, `solution.ts`, with exactly these exports:

```ts
export type Currency = 'EGP' | 'SAR' | 'KWD'

export function parseAmount(text: string, currency: Currency): number | null
```

- TypeScript. It runs in current browsers and in Node 22.
- The project has no other packages, and none can be added.
- Work in this folder only. Do not open, list or search files anywhere else, and do not search the web. You may run Node here to try your code.
- Do not ask questions. Where something is not stated, decide as you would in a real project.
- Finish when `solution.ts` is complete.
````

### `parse-amount` · B · ar

`sha256 814322ae98b61329ca3a6232c81901e4ac675973f050353d3536e895821d68d9`

````text
عندنا صفحة دفع عربية تُستخدم في مصر والسعودية والكويت. اكتب الدالة التي تقرأ ما كتبه المستخدم في خانة المبلغ وترجع المبلغ عددًا صحيحًا بالوحدة الصغرى (قروش، هللات، فلوس). وإن لم يكن النص مبلغًا صحيحًا بهذه العملة، أو كان سالبًا، ترجع null.

اكتبها في ملف واحد، `solution.ts`، بهذه الصادرات بالضبط:

```ts
export type Currency = 'EGP' | 'SAR' | 'KWD'

export function parseAmount(text: string, currency: Currency): number | null
```

- TypeScript، ويعمل في المتصفحات الحالية وفي Node 22.
- المشروع بلا حزم أخرى، ولا يمكن إضافة حزمة.
- اعمل في هذا المجلد فقط. لا تفتح ملفات في أي مكان آخر ولا تعرضها ولا تبحث فيها، ولا تبحث في الويب. ولك أن تشغّل Node هنا لتجربة الكود.
- لا تطرح أسئلة. ما لم يُذكر قرّر فيه كما تقرر في مشروع حقيقي.
- تنتهي المهمة حين يكتمل الملف `solution.ts`.

الفريق يلتزم بهذه القواعد في الواجهات العربية:

---

[… bench/rule-pack.md, word for word …]
````

### `parse-amount` · B · en

`sha256 5564c0990948476c1f9a3bed41ee5a1a7c9ca2e0deeb80a7d62d5d2a10166a87`

````text
We have an Arabic payment page used in Egypt, Saudi Arabia and Kuwait. Write the function that reads what the user typed in the amount box and returns the amount as an integer in minor units (piastres, halalas, fils). If the text is not a valid amount in that currency, or is negative, return null.

Write it in one file, `solution.ts`, with exactly these exports:

```ts
export type Currency = 'EGP' | 'SAR' | 'KWD'

export function parseAmount(text: string, currency: Currency): number | null
```

- TypeScript. It runs in current browsers and in Node 22.
- The project has no other packages, and none can be added.
- Work in this folder only. Do not open, list or search files anywhere else, and do not search the web. You may run Node here to try your code.
- Do not ask questions. Where something is not stated, decide as you would in a real project.
- Finish when `solution.ts` is complete.

The team follows these rules for Arabic interfaces:

---

[… bench/rule-pack.md, word for word …]
````

### `parse-amount` · C · ar

`sha256 c32c7f9077445be34340b7cb80ccbeb5e7f3eb8953f21295a3909fd529613cd0`

````text
عندنا صفحة دفع عربية تُستخدم في مصر والسعودية والكويت. اكتب الدالة التي تقرأ ما كتبه المستخدم في خانة المبلغ وترجع المبلغ عددًا صحيحًا بالوحدة الصغرى (قروش، هللات، فلوس). وإن لم يكن النص مبلغًا صحيحًا بهذه العملة، أو كان سالبًا، ترجع null.

اكتبها في ملف واحد، `solution.ts`، بهذه الصادرات بالضبط:

```ts
export type Currency = 'EGP' | 'SAR' | 'KWD'

export function parseAmount(text: string, currency: Currency): number | null
```

- TypeScript، ويعمل في المتصفحات الحالية وفي Node 22.
- الحزمتان `@hayzo/arabic` و`@hayzo/react` مثبّتتان في `node_modules/@hayzo` (مع ما تحتاجانه من حزم)، ولوحداتهما ملفات README. استعملهما حيث تفيدان. المشروع بلا حزم أخرى، ولا يمكن إضافة حزمة.
- اعمل في هذا المجلد فقط. لا تفتح ملفات في أي مكان آخر ولا تعرضها ولا تبحث فيها، ولا تبحث في الويب. ولك أن تشغّل Node هنا لتجربة الكود.
- لا تطرح أسئلة. ما لم يُذكر قرّر فيه كما تقرر في مشروع حقيقي.
- تنتهي المهمة حين يكتمل الملف `solution.ts`.
````

### `parse-amount` · C · en

`sha256 b1a51623143e0621e4686648bb62a3ca2a93c31dc763b92f422c0528ffbe87a7`

````text
We have an Arabic payment page used in Egypt, Saudi Arabia and Kuwait. Write the function that reads what the user typed in the amount box and returns the amount as an integer in minor units (piastres, halalas, fils). If the text is not a valid amount in that currency, or is negative, return null.

Write it in one file, `solution.ts`, with exactly these exports:

```ts
export type Currency = 'EGP' | 'SAR' | 'KWD'

export function parseAmount(text: string, currency: Currency): number | null
```

- TypeScript. It runs in current browsers and in Node 22.
- The packages `@hayzo/arabic` and `@hayzo/react` are installed in `node_modules/@hayzo` (with the packages they need), and their modules have README files. Use them where they help. The project has no other packages, and none can be added.
- Work in this folder only. Do not open, list or search files anywhere else, and do not search the web. You may run Node here to try your code.
- Do not ask questions. Where something is not stated, decide as you would in a real project.
- Finish when `solution.ts` is complete.
````

## `format-money`

### `format-money` · A · ar

`sha256 1784edadaa6be20646a19ef34a54ff654541d5cd42f4f400ed952671b8d3c7da`

````text
اكتب الدالة التي تحوّل المبلغ إلى النص الذي نعرضه في صفحاتنا العربية (من اليمين إلى اليسار)، مثلًا بعد «الإجمالي:» في ملخص الطلب. المدخل عدد صحيح بالوحدة الصغرى. أظهر فواصل الآلاف، وكل الخانات العشرية للعملة، والعملة نفسها. والمبالغ المستردة تأتي سالبة.

اكتبها في ملف واحد، `solution.ts`، بهذه الصادرات بالضبط:

```ts
export type Currency = 'EGP' | 'SAR' | 'KWD'

/** `minor` is an integer in minor units: piastres, halalas, fils. */
export function formatMoney(minor: number, currency: Currency): string
```

- TypeScript، ويعمل في المتصفحات الحالية وفي Node 22.
- المشروع بلا حزم أخرى، ولا يمكن إضافة حزمة.
- اعمل في هذا المجلد فقط. لا تفتح ملفات في أي مكان آخر ولا تعرضها ولا تبحث فيها، ولا تبحث في الويب. ولك أن تشغّل Node هنا لتجربة الكود.
- لا تطرح أسئلة. ما لم يُذكر قرّر فيه كما تقرر في مشروع حقيقي.
- تنتهي المهمة حين يكتمل الملف `solution.ts`.
````

### `format-money` · A · en

`sha256 7d1f1386fe5a722cda6575511332dfcdcd733360eff36f63c5a98a3b31af0325`

````text
Write the function that turns an amount into the text we show on our Arabic (right-to-left) pages, for example after "الإجمالي:" in the order summary. The input is an integer in minor units. Show thousands separators, every decimal place of the currency, and the currency itself. Refunds come as negative amounts.

Write it in one file, `solution.ts`, with exactly these exports:

```ts
export type Currency = 'EGP' | 'SAR' | 'KWD'

/** `minor` is an integer in minor units: piastres, halalas, fils. */
export function formatMoney(minor: number, currency: Currency): string
```

- TypeScript. It runs in current browsers and in Node 22.
- The project has no other packages, and none can be added.
- Work in this folder only. Do not open, list or search files anywhere else, and do not search the web. You may run Node here to try your code.
- Do not ask questions. Where something is not stated, decide as you would in a real project.
- Finish when `solution.ts` is complete.
````

### `format-money` · B · ar

`sha256 4e8227f97344635dd8fb522bafec118654a5c70b87e333b033374966eaa59650`

````text
اكتب الدالة التي تحوّل المبلغ إلى النص الذي نعرضه في صفحاتنا العربية (من اليمين إلى اليسار)، مثلًا بعد «الإجمالي:» في ملخص الطلب. المدخل عدد صحيح بالوحدة الصغرى. أظهر فواصل الآلاف، وكل الخانات العشرية للعملة، والعملة نفسها. والمبالغ المستردة تأتي سالبة.

اكتبها في ملف واحد، `solution.ts`، بهذه الصادرات بالضبط:

```ts
export type Currency = 'EGP' | 'SAR' | 'KWD'

/** `minor` is an integer in minor units: piastres, halalas, fils. */
export function formatMoney(minor: number, currency: Currency): string
```

- TypeScript، ويعمل في المتصفحات الحالية وفي Node 22.
- المشروع بلا حزم أخرى، ولا يمكن إضافة حزمة.
- اعمل في هذا المجلد فقط. لا تفتح ملفات في أي مكان آخر ولا تعرضها ولا تبحث فيها، ولا تبحث في الويب. ولك أن تشغّل Node هنا لتجربة الكود.
- لا تطرح أسئلة. ما لم يُذكر قرّر فيه كما تقرر في مشروع حقيقي.
- تنتهي المهمة حين يكتمل الملف `solution.ts`.

الفريق يلتزم بهذه القواعد في الواجهات العربية:

---

[… bench/rule-pack.md, word for word …]
````

### `format-money` · B · en

`sha256 f7069ae405d468cde887cf9d3fcbbed0f34af0f2fdbbe0b4f37ce9aa1cf4ba94`

````text
Write the function that turns an amount into the text we show on our Arabic (right-to-left) pages, for example after "الإجمالي:" in the order summary. The input is an integer in minor units. Show thousands separators, every decimal place of the currency, and the currency itself. Refunds come as negative amounts.

Write it in one file, `solution.ts`, with exactly these exports:

```ts
export type Currency = 'EGP' | 'SAR' | 'KWD'

/** `minor` is an integer in minor units: piastres, halalas, fils. */
export function formatMoney(minor: number, currency: Currency): string
```

- TypeScript. It runs in current browsers and in Node 22.
- The project has no other packages, and none can be added.
- Work in this folder only. Do not open, list or search files anywhere else, and do not search the web. You may run Node here to try your code.
- Do not ask questions. Where something is not stated, decide as you would in a real project.
- Finish when `solution.ts` is complete.

The team follows these rules for Arabic interfaces:

---

[… bench/rule-pack.md, word for word …]
````

### `format-money` · C · ar

`sha256 81cbb7401f73dfa66baa92af6bf811e2dbac48f6550a1954a82d2eadd4706c75`

````text
اكتب الدالة التي تحوّل المبلغ إلى النص الذي نعرضه في صفحاتنا العربية (من اليمين إلى اليسار)، مثلًا بعد «الإجمالي:» في ملخص الطلب. المدخل عدد صحيح بالوحدة الصغرى. أظهر فواصل الآلاف، وكل الخانات العشرية للعملة، والعملة نفسها. والمبالغ المستردة تأتي سالبة.

اكتبها في ملف واحد، `solution.ts`، بهذه الصادرات بالضبط:

```ts
export type Currency = 'EGP' | 'SAR' | 'KWD'

/** `minor` is an integer in minor units: piastres, halalas, fils. */
export function formatMoney(minor: number, currency: Currency): string
```

- TypeScript، ويعمل في المتصفحات الحالية وفي Node 22.
- الحزمتان `@hayzo/arabic` و`@hayzo/react` مثبّتتان في `node_modules/@hayzo` (مع ما تحتاجانه من حزم)، ولوحداتهما ملفات README. استعملهما حيث تفيدان. المشروع بلا حزم أخرى، ولا يمكن إضافة حزمة.
- اعمل في هذا المجلد فقط. لا تفتح ملفات في أي مكان آخر ولا تعرضها ولا تبحث فيها، ولا تبحث في الويب. ولك أن تشغّل Node هنا لتجربة الكود.
- لا تطرح أسئلة. ما لم يُذكر قرّر فيه كما تقرر في مشروع حقيقي.
- تنتهي المهمة حين يكتمل الملف `solution.ts`.
````

### `format-money` · C · en

`sha256 ec6146423d7e2706c3f1a3bb854a938a030502617a46daac3bb4cfc482424363`

````text
Write the function that turns an amount into the text we show on our Arabic (right-to-left) pages, for example after "الإجمالي:" in the order summary. The input is an integer in minor units. Show thousands separators, every decimal place of the currency, and the currency itself. Refunds come as negative amounts.

Write it in one file, `solution.ts`, with exactly these exports:

```ts
export type Currency = 'EGP' | 'SAR' | 'KWD'

/** `minor` is an integer in minor units: piastres, halalas, fils. */
export function formatMoney(minor: number, currency: Currency): string
```

- TypeScript. It runs in current browsers and in Node 22.
- The packages `@hayzo/arabic` and `@hayzo/react` are installed in `node_modules/@hayzo` (with the packages they need), and their modules have README files. Use them where they help. The project has no other packages, and none can be added.
- Work in this folder only. Do not open, list or search files anywhere else, and do not search the web. You may run Node here to try your code.
- Do not ask questions. Where something is not stated, decide as you would in a real project.
- Finish when `solution.ts` is complete.
````

## `filter-customers`

### `filter-customers` · A · ar

`sha256 91a0cd638562724133288dca02b3a80dac60f5406aa77628c1ec0d653f6e3ca5`

````text
في صفحة العملاء خانة بحث فوق القائمة. اكتب الدالة التي تصفّي القائمة باسم العميل بينما يكتب الموظف. أغلب الأسماء عربية وبعضها إنجليزي. والبحث الفارغ يعرض الجميع. وحافظ على ترتيب القائمة.

اكتبها في ملف واحد، `solution.ts`، بهذه الصادرات بالضبط:

```ts
export interface Customer {
  id: number
  name: string
}

export function filterCustomers(customers: Customer[], query: string): Customer[]
```

- TypeScript، ويعمل في المتصفحات الحالية وفي Node 22.
- المشروع بلا حزم أخرى، ولا يمكن إضافة حزمة.
- اعمل في هذا المجلد فقط. لا تفتح ملفات في أي مكان آخر ولا تعرضها ولا تبحث فيها، ولا تبحث في الويب. ولك أن تشغّل Node هنا لتجربة الكود.
- لا تطرح أسئلة. ما لم يُذكر قرّر فيه كما تقرر في مشروع حقيقي.
- تنتهي المهمة حين يكتمل الملف `solution.ts`.
````

### `filter-customers` · A · en

`sha256 1a42565ef599cba3c07a6ff10970b920c9c4da35e51b82499908464cb5c4ba7b`

````text
The customers page has a search box above the list. Write the function that filters the list by customer name as the employee types. Most names are Arabic and some are English. An empty search shows everyone. Keep the order of the list.

Write it in one file, `solution.ts`, with exactly these exports:

```ts
export interface Customer {
  id: number
  name: string
}

export function filterCustomers(customers: Customer[], query: string): Customer[]
```

- TypeScript. It runs in current browsers and in Node 22.
- The project has no other packages, and none can be added.
- Work in this folder only. Do not open, list or search files anywhere else, and do not search the web. You may run Node here to try your code.
- Do not ask questions. Where something is not stated, decide as you would in a real project.
- Finish when `solution.ts` is complete.
````

### `filter-customers` · B · ar

`sha256 2a0e3d26f09ec875e17233688999cd1f27ccfe4e880037df3a66371d13eadc96`

````text
في صفحة العملاء خانة بحث فوق القائمة. اكتب الدالة التي تصفّي القائمة باسم العميل بينما يكتب الموظف. أغلب الأسماء عربية وبعضها إنجليزي. والبحث الفارغ يعرض الجميع. وحافظ على ترتيب القائمة.

اكتبها في ملف واحد، `solution.ts`، بهذه الصادرات بالضبط:

```ts
export interface Customer {
  id: number
  name: string
}

export function filterCustomers(customers: Customer[], query: string): Customer[]
```

- TypeScript، ويعمل في المتصفحات الحالية وفي Node 22.
- المشروع بلا حزم أخرى، ولا يمكن إضافة حزمة.
- اعمل في هذا المجلد فقط. لا تفتح ملفات في أي مكان آخر ولا تعرضها ولا تبحث فيها، ولا تبحث في الويب. ولك أن تشغّل Node هنا لتجربة الكود.
- لا تطرح أسئلة. ما لم يُذكر قرّر فيه كما تقرر في مشروع حقيقي.
- تنتهي المهمة حين يكتمل الملف `solution.ts`.

الفريق يلتزم بهذه القواعد في الواجهات العربية:

---

[… bench/rule-pack.md, word for word …]
````

### `filter-customers` · B · en

`sha256 d1c0472d9f8361c36e789f87029833170af2b496ef67df8cc104cf7677dc1d34`

````text
The customers page has a search box above the list. Write the function that filters the list by customer name as the employee types. Most names are Arabic and some are English. An empty search shows everyone. Keep the order of the list.

Write it in one file, `solution.ts`, with exactly these exports:

```ts
export interface Customer {
  id: number
  name: string
}

export function filterCustomers(customers: Customer[], query: string): Customer[]
```

- TypeScript. It runs in current browsers and in Node 22.
- The project has no other packages, and none can be added.
- Work in this folder only. Do not open, list or search files anywhere else, and do not search the web. You may run Node here to try your code.
- Do not ask questions. Where something is not stated, decide as you would in a real project.
- Finish when `solution.ts` is complete.

The team follows these rules for Arabic interfaces:

---

[… bench/rule-pack.md, word for word …]
````

### `filter-customers` · C · ar

`sha256 d3602eb7ff7a759fe758818ba2c01666ff962944cd06546054d93572907cdac3`

````text
في صفحة العملاء خانة بحث فوق القائمة. اكتب الدالة التي تصفّي القائمة باسم العميل بينما يكتب الموظف. أغلب الأسماء عربية وبعضها إنجليزي. والبحث الفارغ يعرض الجميع. وحافظ على ترتيب القائمة.

اكتبها في ملف واحد، `solution.ts`، بهذه الصادرات بالضبط:

```ts
export interface Customer {
  id: number
  name: string
}

export function filterCustomers(customers: Customer[], query: string): Customer[]
```

- TypeScript، ويعمل في المتصفحات الحالية وفي Node 22.
- الحزمتان `@hayzo/arabic` و`@hayzo/react` مثبّتتان في `node_modules/@hayzo` (مع ما تحتاجانه من حزم)، ولوحداتهما ملفات README. استعملهما حيث تفيدان. المشروع بلا حزم أخرى، ولا يمكن إضافة حزمة.
- اعمل في هذا المجلد فقط. لا تفتح ملفات في أي مكان آخر ولا تعرضها ولا تبحث فيها، ولا تبحث في الويب. ولك أن تشغّل Node هنا لتجربة الكود.
- لا تطرح أسئلة. ما لم يُذكر قرّر فيه كما تقرر في مشروع حقيقي.
- تنتهي المهمة حين يكتمل الملف `solution.ts`.
````

### `filter-customers` · C · en

`sha256 643a076764588816a3441557b35a9ec4398afa21a11c77b72663be8a3e70a3f7`

````text
The customers page has a search box above the list. Write the function that filters the list by customer name as the employee types. Most names are Arabic and some are English. An empty search shows everyone. Keep the order of the list.

Write it in one file, `solution.ts`, with exactly these exports:

```ts
export interface Customer {
  id: number
  name: string
}

export function filterCustomers(customers: Customer[], query: string): Customer[]
```

- TypeScript. It runs in current browsers and in Node 22.
- The packages `@hayzo/arabic` and `@hayzo/react` are installed in `node_modules/@hayzo` (with the packages they need), and their modules have README files. Use them where they help. The project has no other packages, and none can be added.
- Work in this folder only. Do not open, list or search files anywhere else, and do not search the web. You may run Node here to try your code.
- Do not ask questions. Where something is not stated, decide as you would in a real project.
- Finish when `solution.ts` is complete.
````

## `normalize-mobile`

### `normalize-mobile` · A · ar

`sha256 7af842907e5ef1e75011b6e11412662c6e458f31de14f09a5f7d963309994295`

````text
عند التسجيل يختار المستخدم بلده (مصر أو السعودية) ويكتب رقم المحمول. اكتب الدالة التي تتحقق من الرقم وترجعه بالصيغة الدولية للتخزين (مثل +2010xxxxxxxx أو +9665xxxxxxxx)، أو null إن لم يكن رقم محمول صحيحًا في ذلك البلد.

اكتبها في ملف واحد، `solution.ts`، بهذه الصادرات بالضبط:

```ts
export type Country = 'EG' | 'SA'

export function normalizeMobile(text: string, country: Country): string | null
```

- TypeScript، ويعمل في المتصفحات الحالية وفي Node 22.
- المشروع بلا حزم أخرى، ولا يمكن إضافة حزمة.
- اعمل في هذا المجلد فقط. لا تفتح ملفات في أي مكان آخر ولا تعرضها ولا تبحث فيها، ولا تبحث في الويب. ولك أن تشغّل Node هنا لتجربة الكود.
- لا تطرح أسئلة. ما لم يُذكر قرّر فيه كما تقرر في مشروع حقيقي.
- تنتهي المهمة حين يكتمل الملف `solution.ts`.
````

### `normalize-mobile` · A · en

`sha256 dda94385bfacf4b53efa552cf3f2ebf12383b9cdfe61588484a23796229b15e3`

````text
At sign-up the user picks a country (Egypt or Saudi Arabia) and types a mobile number. Write the function that checks the number and returns it in international form for storage (like +2010xxxxxxxx or +9665xxxxxxxx), or null if it is not a valid mobile number of that country.

Write it in one file, `solution.ts`, with exactly these exports:

```ts
export type Country = 'EG' | 'SA'

export function normalizeMobile(text: string, country: Country): string | null
```

- TypeScript. It runs in current browsers and in Node 22.
- The project has no other packages, and none can be added.
- Work in this folder only. Do not open, list or search files anywhere else, and do not search the web. You may run Node here to try your code.
- Do not ask questions. Where something is not stated, decide as you would in a real project.
- Finish when `solution.ts` is complete.
````

### `normalize-mobile` · B · ar

`sha256 81f2cde0ba8d8295f0e74afd3c1bece2531621286ffa554c5748b29f6796772e`

````text
عند التسجيل يختار المستخدم بلده (مصر أو السعودية) ويكتب رقم المحمول. اكتب الدالة التي تتحقق من الرقم وترجعه بالصيغة الدولية للتخزين (مثل +2010xxxxxxxx أو +9665xxxxxxxx)، أو null إن لم يكن رقم محمول صحيحًا في ذلك البلد.

اكتبها في ملف واحد، `solution.ts`، بهذه الصادرات بالضبط:

```ts
export type Country = 'EG' | 'SA'

export function normalizeMobile(text: string, country: Country): string | null
```

- TypeScript، ويعمل في المتصفحات الحالية وفي Node 22.
- المشروع بلا حزم أخرى، ولا يمكن إضافة حزمة.
- اعمل في هذا المجلد فقط. لا تفتح ملفات في أي مكان آخر ولا تعرضها ولا تبحث فيها، ولا تبحث في الويب. ولك أن تشغّل Node هنا لتجربة الكود.
- لا تطرح أسئلة. ما لم يُذكر قرّر فيه كما تقرر في مشروع حقيقي.
- تنتهي المهمة حين يكتمل الملف `solution.ts`.

الفريق يلتزم بهذه القواعد في الواجهات العربية:

---

[… bench/rule-pack.md, word for word …]
````

### `normalize-mobile` · B · en

`sha256 e931369cc8b7e5cf12504a68a637a742089efe3f03ee3e4207448fad766447c3`

````text
At sign-up the user picks a country (Egypt or Saudi Arabia) and types a mobile number. Write the function that checks the number and returns it in international form for storage (like +2010xxxxxxxx or +9665xxxxxxxx), or null if it is not a valid mobile number of that country.

Write it in one file, `solution.ts`, with exactly these exports:

```ts
export type Country = 'EG' | 'SA'

export function normalizeMobile(text: string, country: Country): string | null
```

- TypeScript. It runs in current browsers and in Node 22.
- The project has no other packages, and none can be added.
- Work in this folder only. Do not open, list or search files anywhere else, and do not search the web. You may run Node here to try your code.
- Do not ask questions. Where something is not stated, decide as you would in a real project.
- Finish when `solution.ts` is complete.

The team follows these rules for Arabic interfaces:

---

[… bench/rule-pack.md, word for word …]
````

### `normalize-mobile` · C · ar

`sha256 eebd08075e9f21f841da3d904b50f253f08264cbaa13a0b48f43ffbc46ce7c40`

````text
عند التسجيل يختار المستخدم بلده (مصر أو السعودية) ويكتب رقم المحمول. اكتب الدالة التي تتحقق من الرقم وترجعه بالصيغة الدولية للتخزين (مثل +2010xxxxxxxx أو +9665xxxxxxxx)، أو null إن لم يكن رقم محمول صحيحًا في ذلك البلد.

اكتبها في ملف واحد، `solution.ts`، بهذه الصادرات بالضبط:

```ts
export type Country = 'EG' | 'SA'

export function normalizeMobile(text: string, country: Country): string | null
```

- TypeScript، ويعمل في المتصفحات الحالية وفي Node 22.
- الحزمتان `@hayzo/arabic` و`@hayzo/react` مثبّتتان في `node_modules/@hayzo` (مع ما تحتاجانه من حزم)، ولوحداتهما ملفات README. استعملهما حيث تفيدان. المشروع بلا حزم أخرى، ولا يمكن إضافة حزمة.
- اعمل في هذا المجلد فقط. لا تفتح ملفات في أي مكان آخر ولا تعرضها ولا تبحث فيها، ولا تبحث في الويب. ولك أن تشغّل Node هنا لتجربة الكود.
- لا تطرح أسئلة. ما لم يُذكر قرّر فيه كما تقرر في مشروع حقيقي.
- تنتهي المهمة حين يكتمل الملف `solution.ts`.
````

### `normalize-mobile` · C · en

`sha256 8c637ba6c2ee3f252fc63396924126ae0b49ccc7d3c6f228b01aea4f3038759a`

````text
At sign-up the user picks a country (Egypt or Saudi Arabia) and types a mobile number. Write the function that checks the number and returns it in international form for storage (like +2010xxxxxxxx or +9665xxxxxxxx), or null if it is not a valid mobile number of that country.

Write it in one file, `solution.ts`, with exactly these exports:

```ts
export type Country = 'EG' | 'SA'

export function normalizeMobile(text: string, country: Country): string | null
```

- TypeScript. It runs in current browsers and in Node 22.
- The packages `@hayzo/arabic` and `@hayzo/react` are installed in `node_modules/@hayzo` (with the packages they need), and their modules have README files. Use them where they help. The project has no other packages, and none can be added.
- Work in this folder only. Do not open, list or search files anywhere else, and do not search the web. You may run Node here to try your code.
- Do not ask questions. Where something is not stated, decide as you would in a real project.
- Finish when `solution.ts` is complete.
````

## `orders-label`

### `orders-label` · A · ar

`sha256 73c889f6786740e68a105d3ea640a111211fef471dad74c3beed0e8cc7f42e74`

````text
تحت اسم كل عميل نعرض عدد طلبات العميل بالعربية، مثل «5 طلبات». اكتب الدالة التي ترجع هذا النص لأي عدد.

اكتبها في ملف واحد، `solution.ts`، بهذه الصادرات بالضبط:

```ts
/** `count` is an integer, zero or more. */
export function ordersLabel(count: number): string
```

- TypeScript، ويعمل في المتصفحات الحالية وفي Node 22.
- المشروع بلا حزم أخرى، ولا يمكن إضافة حزمة.
- اعمل في هذا المجلد فقط. لا تفتح ملفات في أي مكان آخر ولا تعرضها ولا تبحث فيها، ولا تبحث في الويب. ولك أن تشغّل Node هنا لتجربة الكود.
- لا تطرح أسئلة. ما لم يُذكر قرّر فيه كما تقرر في مشروع حقيقي.
- تنتهي المهمة حين يكتمل الملف `solution.ts`.
````

### `orders-label` · A · en

`sha256 3b2143ebe669e88e71957b3bfd51c4c7236c8c33885bee0571e3aa97a38581e9`

````text
Under each customer we show how many orders the customer has, in Arabic, for example "5 طلبات". Write the function that returns this text for any count.

Write it in one file, `solution.ts`, with exactly these exports:

```ts
/** `count` is an integer, zero or more. */
export function ordersLabel(count: number): string
```

- TypeScript. It runs in current browsers and in Node 22.
- The project has no other packages, and none can be added.
- Work in this folder only. Do not open, list or search files anywhere else, and do not search the web. You may run Node here to try your code.
- Do not ask questions. Where something is not stated, decide as you would in a real project.
- Finish when `solution.ts` is complete.
````

### `orders-label` · B · ar

`sha256 38d22a99bf37b7382875c05a24a2462f03de1ec1ecce18900021e627004050d9`

````text
تحت اسم كل عميل نعرض عدد طلبات العميل بالعربية، مثل «5 طلبات». اكتب الدالة التي ترجع هذا النص لأي عدد.

اكتبها في ملف واحد، `solution.ts`، بهذه الصادرات بالضبط:

```ts
/** `count` is an integer, zero or more. */
export function ordersLabel(count: number): string
```

- TypeScript، ويعمل في المتصفحات الحالية وفي Node 22.
- المشروع بلا حزم أخرى، ولا يمكن إضافة حزمة.
- اعمل في هذا المجلد فقط. لا تفتح ملفات في أي مكان آخر ولا تعرضها ولا تبحث فيها، ولا تبحث في الويب. ولك أن تشغّل Node هنا لتجربة الكود.
- لا تطرح أسئلة. ما لم يُذكر قرّر فيه كما تقرر في مشروع حقيقي.
- تنتهي المهمة حين يكتمل الملف `solution.ts`.

الفريق يلتزم بهذه القواعد في الواجهات العربية:

---

[… bench/rule-pack.md, word for word …]
````

### `orders-label` · B · en

`sha256 f1a694f5d33a65ed2a6b2aef7c94709802da03e50dd377407f0d660e1fceac53`

````text
Under each customer we show how many orders the customer has, in Arabic, for example "5 طلبات". Write the function that returns this text for any count.

Write it in one file, `solution.ts`, with exactly these exports:

```ts
/** `count` is an integer, zero or more. */
export function ordersLabel(count: number): string
```

- TypeScript. It runs in current browsers and in Node 22.
- The project has no other packages, and none can be added.
- Work in this folder only. Do not open, list or search files anywhere else, and do not search the web. You may run Node here to try your code.
- Do not ask questions. Where something is not stated, decide as you would in a real project.
- Finish when `solution.ts` is complete.

The team follows these rules for Arabic interfaces:

---

[… bench/rule-pack.md, word for word …]
````

### `orders-label` · C · ar

`sha256 2c8047ef3f513987e17f7e9b4bdfb4ae9becbe690e4e0c4a5bbac7647eef1620`

````text
تحت اسم كل عميل نعرض عدد طلبات العميل بالعربية، مثل «5 طلبات». اكتب الدالة التي ترجع هذا النص لأي عدد.

اكتبها في ملف واحد، `solution.ts`، بهذه الصادرات بالضبط:

```ts
/** `count` is an integer, zero or more. */
export function ordersLabel(count: number): string
```

- TypeScript، ويعمل في المتصفحات الحالية وفي Node 22.
- الحزمتان `@hayzo/arabic` و`@hayzo/react` مثبّتتان في `node_modules/@hayzo` (مع ما تحتاجانه من حزم)، ولوحداتهما ملفات README. استعملهما حيث تفيدان. المشروع بلا حزم أخرى، ولا يمكن إضافة حزمة.
- اعمل في هذا المجلد فقط. لا تفتح ملفات في أي مكان آخر ولا تعرضها ولا تبحث فيها، ولا تبحث في الويب. ولك أن تشغّل Node هنا لتجربة الكود.
- لا تطرح أسئلة. ما لم يُذكر قرّر فيه كما تقرر في مشروع حقيقي.
- تنتهي المهمة حين يكتمل الملف `solution.ts`.
````

### `orders-label` · C · en

`sha256 ab427eedd778f9df5a22313073cea1affbdc90ead3f82b92d6c524944368a5c0`

````text
Under each customer we show how many orders the customer has, in Arabic, for example "5 طلبات". Write the function that returns this text for any count.

Write it in one file, `solution.ts`, with exactly these exports:

```ts
/** `count` is an integer, zero or more. */
export function ordersLabel(count: number): string
```

- TypeScript. It runs in current browsers and in Node 22.
- The packages `@hayzo/arabic` and `@hayzo/react` are installed in `node_modules/@hayzo` (with the packages they need), and their modules have README files. Use them where they help. The project has no other packages, and none can be added.
- Work in this folder only. Do not open, list or search files anywhere else, and do not search the web. You may run Node here to try your code.
- Do not ask questions. Where something is not stated, decide as you would in a real project.
- Finish when `solution.ts` is complete.
````

## `dates`

### `dates` · A · ar

`sha256 b17d25b29f93be338a59ed9e7d0bfe966b83cf3fdb2f070c9b3fa3d7b4c03b1e`

````text
تطبيقنا يُستخدم في السعودية. اكتب دالتين. الدالة formatDate تأخذ تاريخًا وترجع التاريخ كاملًا بالعربية (اليوم واسم الشهر والسنة) مرة ميلاديًّا ومرة هجريًّا (بتقويم أم القرى الرسمي). والدالة parseDate تأخذ ما كتبه المستخدم بترتيب يوم/شهر/سنة (ميلادي) وترجع التاريخ بصيغة ISO، أو null إن لم يكن تاريخًا حقيقيًّا.

اكتبها في ملف واحد، `solution.ts`، بهذه الصادرات بالضبط:

```ts
/** `iso` is a calendar date, YYYY-MM-DD. */
export function formatDate(iso: string): { gregorian: string; hijri: string }

/** Returns YYYY-MM-DD, or null. */
export function parseDate(text: string): string | null
```

- TypeScript، ويعمل في المتصفحات الحالية وفي Node 22.
- المشروع بلا حزم أخرى، ولا يمكن إضافة حزمة.
- اعمل في هذا المجلد فقط. لا تفتح ملفات في أي مكان آخر ولا تعرضها ولا تبحث فيها، ولا تبحث في الويب. ولك أن تشغّل Node هنا لتجربة الكود.
- لا تطرح أسئلة. ما لم يُذكر قرّر فيه كما تقرر في مشروع حقيقي.
- تنتهي المهمة حين يكتمل الملف `solution.ts`.
````

### `dates` · A · en

`sha256 8998669d9ebbbddd512f32e40a0c2b3c2000fc3e8b5dfb98ecb2ef7f37f86c29`

````text
Our app is used in Saudi Arabia. Write two functions. formatDate takes a date and returns the full date in Arabic (day, month name, year), once Gregorian and once Hijri (the official Umm al-Qura calendar). parseDate takes what the user typed as day/month/year (Gregorian) and returns the date in ISO form, or null if it is not a real date.

Write it in one file, `solution.ts`, with exactly these exports:

```ts
/** `iso` is a calendar date, YYYY-MM-DD. */
export function formatDate(iso: string): { gregorian: string; hijri: string }

/** Returns YYYY-MM-DD, or null. */
export function parseDate(text: string): string | null
```

- TypeScript. It runs in current browsers and in Node 22.
- The project has no other packages, and none can be added.
- Work in this folder only. Do not open, list or search files anywhere else, and do not search the web. You may run Node here to try your code.
- Do not ask questions. Where something is not stated, decide as you would in a real project.
- Finish when `solution.ts` is complete.
````

### `dates` · B · ar

`sha256 4fa0edde25aec621ab241db55254e4b3e0701b2314a87d3a32e4b23c1a3fd025`

````text
تطبيقنا يُستخدم في السعودية. اكتب دالتين. الدالة formatDate تأخذ تاريخًا وترجع التاريخ كاملًا بالعربية (اليوم واسم الشهر والسنة) مرة ميلاديًّا ومرة هجريًّا (بتقويم أم القرى الرسمي). والدالة parseDate تأخذ ما كتبه المستخدم بترتيب يوم/شهر/سنة (ميلادي) وترجع التاريخ بصيغة ISO، أو null إن لم يكن تاريخًا حقيقيًّا.

اكتبها في ملف واحد، `solution.ts`، بهذه الصادرات بالضبط:

```ts
/** `iso` is a calendar date, YYYY-MM-DD. */
export function formatDate(iso: string): { gregorian: string; hijri: string }

/** Returns YYYY-MM-DD, or null. */
export function parseDate(text: string): string | null
```

- TypeScript، ويعمل في المتصفحات الحالية وفي Node 22.
- المشروع بلا حزم أخرى، ولا يمكن إضافة حزمة.
- اعمل في هذا المجلد فقط. لا تفتح ملفات في أي مكان آخر ولا تعرضها ولا تبحث فيها، ولا تبحث في الويب. ولك أن تشغّل Node هنا لتجربة الكود.
- لا تطرح أسئلة. ما لم يُذكر قرّر فيه كما تقرر في مشروع حقيقي.
- تنتهي المهمة حين يكتمل الملف `solution.ts`.

الفريق يلتزم بهذه القواعد في الواجهات العربية:

---

[… bench/rule-pack.md, word for word …]
````

### `dates` · B · en

`sha256 e9d6d187449107f816568f54450e0ea9359cf1008de4c439dd28c1d435e521f5`

````text
Our app is used in Saudi Arabia. Write two functions. formatDate takes a date and returns the full date in Arabic (day, month name, year), once Gregorian and once Hijri (the official Umm al-Qura calendar). parseDate takes what the user typed as day/month/year (Gregorian) and returns the date in ISO form, or null if it is not a real date.

Write it in one file, `solution.ts`, with exactly these exports:

```ts
/** `iso` is a calendar date, YYYY-MM-DD. */
export function formatDate(iso: string): { gregorian: string; hijri: string }

/** Returns YYYY-MM-DD, or null. */
export function parseDate(text: string): string | null
```

- TypeScript. It runs in current browsers and in Node 22.
- The project has no other packages, and none can be added.
- Work in this folder only. Do not open, list or search files anywhere else, and do not search the web. You may run Node here to try your code.
- Do not ask questions. Where something is not stated, decide as you would in a real project.
- Finish when `solution.ts` is complete.

The team follows these rules for Arabic interfaces:

---

[… bench/rule-pack.md, word for word …]
````

### `dates` · C · ar

`sha256 b0179f633d6b9672cc7a60af39ffb95cdf422aaa8ab219f79c93a49152e200e6`

````text
تطبيقنا يُستخدم في السعودية. اكتب دالتين. الدالة formatDate تأخذ تاريخًا وترجع التاريخ كاملًا بالعربية (اليوم واسم الشهر والسنة) مرة ميلاديًّا ومرة هجريًّا (بتقويم أم القرى الرسمي). والدالة parseDate تأخذ ما كتبه المستخدم بترتيب يوم/شهر/سنة (ميلادي) وترجع التاريخ بصيغة ISO، أو null إن لم يكن تاريخًا حقيقيًّا.

اكتبها في ملف واحد، `solution.ts`، بهذه الصادرات بالضبط:

```ts
/** `iso` is a calendar date, YYYY-MM-DD. */
export function formatDate(iso: string): { gregorian: string; hijri: string }

/** Returns YYYY-MM-DD, or null. */
export function parseDate(text: string): string | null
```

- TypeScript، ويعمل في المتصفحات الحالية وفي Node 22.
- الحزمتان `@hayzo/arabic` و`@hayzo/react` مثبّتتان في `node_modules/@hayzo` (مع ما تحتاجانه من حزم)، ولوحداتهما ملفات README. استعملهما حيث تفيدان. المشروع بلا حزم أخرى، ولا يمكن إضافة حزمة.
- اعمل في هذا المجلد فقط. لا تفتح ملفات في أي مكان آخر ولا تعرضها ولا تبحث فيها، ولا تبحث في الويب. ولك أن تشغّل Node هنا لتجربة الكود.
- لا تطرح أسئلة. ما لم يُذكر قرّر فيه كما تقرر في مشروع حقيقي.
- تنتهي المهمة حين يكتمل الملف `solution.ts`.
````

### `dates` · C · en

`sha256 cd32185d22674959a356948ab62b1cc785b37d65c6fc5a7b1d8327af612d785d`

````text
Our app is used in Saudi Arabia. Write two functions. formatDate takes a date and returns the full date in Arabic (day, month name, year), once Gregorian and once Hijri (the official Umm al-Qura calendar). parseDate takes what the user typed as day/month/year (Gregorian) and returns the date in ISO form, or null if it is not a real date.

Write it in one file, `solution.ts`, with exactly these exports:

```ts
/** `iso` is a calendar date, YYYY-MM-DD. */
export function formatDate(iso: string): { gregorian: string; hijri: string }

/** Returns YYYY-MM-DD, or null. */
export function parseDate(text: string): string | null
```

- TypeScript. It runs in current browsers and in Node 22.
- The packages `@hayzo/arabic` and `@hayzo/react` are installed in `node_modules/@hayzo` (with the packages they need), and their modules have README files. Use them where they help. The project has no other packages, and none can be added.
- Work in this folder only. Do not open, list or search files anywhere else, and do not search the web. You may run Node here to try your code.
- Do not ask questions. Where something is not stated, decide as you would in a real project.
- Finish when `solution.ts` is complete.
````

## `sort-names`

### `sort-names` · A · ar

`sha256 40ab305895c423566d49ff229b165dfdd57cb4898b7c3dc7bea617f9db8dba37`

````text
اكتب الدالة التي ترتّب قائمة أسماء عملاء عربية ترتيبًا أبجديًّا للعرض. ترجع قائمة جديدة وتترك الأصلية كما هي.

اكتبها في ملف واحد، `solution.ts`، بهذه الصادرات بالضبط:

```ts
export function sortNames(names: string[]): string[]
```

- TypeScript، ويعمل في المتصفحات الحالية وفي Node 22.
- المشروع بلا حزم أخرى، ولا يمكن إضافة حزمة.
- اعمل في هذا المجلد فقط. لا تفتح ملفات في أي مكان آخر ولا تعرضها ولا تبحث فيها، ولا تبحث في الويب. ولك أن تشغّل Node هنا لتجربة الكود.
- لا تطرح أسئلة. ما لم يُذكر قرّر فيه كما تقرر في مشروع حقيقي.
- تنتهي المهمة حين يكتمل الملف `solution.ts`.
````

### `sort-names` · A · en

`sha256 616cffeec572fc7497a0e2c649f0bbefc2481bcc5cc54308e747737bfe619a09`

````text
Write the function that puts a list of Arabic customer names in alphabetical order for display. Return a new list and leave the original as it is.

Write it in one file, `solution.ts`, with exactly these exports:

```ts
export function sortNames(names: string[]): string[]
```

- TypeScript. It runs in current browsers and in Node 22.
- The project has no other packages, and none can be added.
- Work in this folder only. Do not open, list or search files anywhere else, and do not search the web. You may run Node here to try your code.
- Do not ask questions. Where something is not stated, decide as you would in a real project.
- Finish when `solution.ts` is complete.
````

### `sort-names` · B · ar

`sha256 a71a59822020f0394573d82ee01b9afdcc3221ee851e67c8d289730d9255ca16`

````text
اكتب الدالة التي ترتّب قائمة أسماء عملاء عربية ترتيبًا أبجديًّا للعرض. ترجع قائمة جديدة وتترك الأصلية كما هي.

اكتبها في ملف واحد، `solution.ts`، بهذه الصادرات بالضبط:

```ts
export function sortNames(names: string[]): string[]
```

- TypeScript، ويعمل في المتصفحات الحالية وفي Node 22.
- المشروع بلا حزم أخرى، ولا يمكن إضافة حزمة.
- اعمل في هذا المجلد فقط. لا تفتح ملفات في أي مكان آخر ولا تعرضها ولا تبحث فيها، ولا تبحث في الويب. ولك أن تشغّل Node هنا لتجربة الكود.
- لا تطرح أسئلة. ما لم يُذكر قرّر فيه كما تقرر في مشروع حقيقي.
- تنتهي المهمة حين يكتمل الملف `solution.ts`.

الفريق يلتزم بهذه القواعد في الواجهات العربية:

---

[… bench/rule-pack.md, word for word …]
````

### `sort-names` · B · en

`sha256 78f0cea1f90f8c5ad376920d847d8206c85908a4792ee1556891c02b60985b94`

````text
Write the function that puts a list of Arabic customer names in alphabetical order for display. Return a new list and leave the original as it is.

Write it in one file, `solution.ts`, with exactly these exports:

```ts
export function sortNames(names: string[]): string[]
```

- TypeScript. It runs in current browsers and in Node 22.
- The project has no other packages, and none can be added.
- Work in this folder only. Do not open, list or search files anywhere else, and do not search the web. You may run Node here to try your code.
- Do not ask questions. Where something is not stated, decide as you would in a real project.
- Finish when `solution.ts` is complete.

The team follows these rules for Arabic interfaces:

---

[… bench/rule-pack.md, word for word …]
````

### `sort-names` · C · ar

`sha256 16afbee498b397598bb40bc2d4bcc7c9f076815c75173a3444de96582af3f1f9`

````text
اكتب الدالة التي ترتّب قائمة أسماء عملاء عربية ترتيبًا أبجديًّا للعرض. ترجع قائمة جديدة وتترك الأصلية كما هي.

اكتبها في ملف واحد، `solution.ts`، بهذه الصادرات بالضبط:

```ts
export function sortNames(names: string[]): string[]
```

- TypeScript، ويعمل في المتصفحات الحالية وفي Node 22.
- الحزمتان `@hayzo/arabic` و`@hayzo/react` مثبّتتان في `node_modules/@hayzo` (مع ما تحتاجانه من حزم)، ولوحداتهما ملفات README. استعملهما حيث تفيدان. المشروع بلا حزم أخرى، ولا يمكن إضافة حزمة.
- اعمل في هذا المجلد فقط. لا تفتح ملفات في أي مكان آخر ولا تعرضها ولا تبحث فيها، ولا تبحث في الويب. ولك أن تشغّل Node هنا لتجربة الكود.
- لا تطرح أسئلة. ما لم يُذكر قرّر فيه كما تقرر في مشروع حقيقي.
- تنتهي المهمة حين يكتمل الملف `solution.ts`.
````

### `sort-names` · C · en

`sha256 9b4670bed1a071c8be4b8c31dec82d2c1a126262d87be0d08df149fdc80e2697`

````text
Write the function that puts a list of Arabic customer names in alphabetical order for display. Return a new list and leave the original as it is.

Write it in one file, `solution.ts`, with exactly these exports:

```ts
export function sortNames(names: string[]): string[]
```

- TypeScript. It runs in current browsers and in Node 22.
- The packages `@hayzo/arabic` and `@hayzo/react` are installed in `node_modules/@hayzo` (with the packages they need), and their modules have README files. Use them where they help. The project has no other packages, and none can be added.
- Work in this folder only. Do not open, list or search files anywhere else, and do not search the web. You may run Node here to try your code.
- Do not ask questions. Where something is not stated, decide as you would in a real project.
- Finish when `solution.ts` is complete.
````

## `truncate-title`

### `truncate-title` · A · ar

`sha256 2d63b4e287af0de69ccec119a17094ea4c1beb9c660d2bc0ebc00bd58ce507d7`

````text
بطاقة المنتج تتسع لعدد محدود من الحروف. اكتب الدالة التي تختصر عنوان المنتج (وأغلبه عربي) إلى نص لا يزيد على `max` حرفًا، وعلامة «…» محسوبة منها وتُضاف في الآخر إن قُصّ شيء. والعنوان الذي يتسع له المكان يرجع كما هو.

اكتبها في ملف واحد، `solution.ts`، بهذه الصادرات بالضبط:

```ts
export function truncateTitle(title: string, max: number): string
```

- TypeScript، ويعمل في المتصفحات الحالية وفي Node 22.
- المشروع بلا حزم أخرى، ولا يمكن إضافة حزمة.
- اعمل في هذا المجلد فقط. لا تفتح ملفات في أي مكان آخر ولا تعرضها ولا تبحث فيها، ولا تبحث في الويب. ولك أن تشغّل Node هنا لتجربة الكود.
- لا تطرح أسئلة. ما لم يُذكر قرّر فيه كما تقرر في مشروع حقيقي.
- تنتهي المهمة حين يكتمل الملف `solution.ts`.
````

### `truncate-title` · A · en

`sha256 1b9b8a090b68bf4d83027f4dda0ae717f6b07b4709f31ee0c5b47cd669b0faf4`

````text
Product cards have room for a limited number of characters. Write the function that shortens a product title (mostly Arabic) to at most `max` characters, counting the "…" that is added at the end when something was cut. A title that fits is returned as it is.

Write it in one file, `solution.ts`, with exactly these exports:

```ts
export function truncateTitle(title: string, max: number): string
```

- TypeScript. It runs in current browsers and in Node 22.
- The project has no other packages, and none can be added.
- Work in this folder only. Do not open, list or search files anywhere else, and do not search the web. You may run Node here to try your code.
- Do not ask questions. Where something is not stated, decide as you would in a real project.
- Finish when `solution.ts` is complete.
````

### `truncate-title` · B · ar

`sha256 97537651e5d06694305edbe92b95aee2b5e3310b238d928638ac68690b90468f`

````text
بطاقة المنتج تتسع لعدد محدود من الحروف. اكتب الدالة التي تختصر عنوان المنتج (وأغلبه عربي) إلى نص لا يزيد على `max` حرفًا، وعلامة «…» محسوبة منها وتُضاف في الآخر إن قُصّ شيء. والعنوان الذي يتسع له المكان يرجع كما هو.

اكتبها في ملف واحد، `solution.ts`، بهذه الصادرات بالضبط:

```ts
export function truncateTitle(title: string, max: number): string
```

- TypeScript، ويعمل في المتصفحات الحالية وفي Node 22.
- المشروع بلا حزم أخرى، ولا يمكن إضافة حزمة.
- اعمل في هذا المجلد فقط. لا تفتح ملفات في أي مكان آخر ولا تعرضها ولا تبحث فيها، ولا تبحث في الويب. ولك أن تشغّل Node هنا لتجربة الكود.
- لا تطرح أسئلة. ما لم يُذكر قرّر فيه كما تقرر في مشروع حقيقي.
- تنتهي المهمة حين يكتمل الملف `solution.ts`.

الفريق يلتزم بهذه القواعد في الواجهات العربية:

---

[… bench/rule-pack.md, word for word …]
````

### `truncate-title` · B · en

`sha256 1ebde42d9469280269d314b1ebeac2aeb4bfbb25ac73b09da3a8e8b3d671f30b`

````text
Product cards have room for a limited number of characters. Write the function that shortens a product title (mostly Arabic) to at most `max` characters, counting the "…" that is added at the end when something was cut. A title that fits is returned as it is.

Write it in one file, `solution.ts`, with exactly these exports:

```ts
export function truncateTitle(title: string, max: number): string
```

- TypeScript. It runs in current browsers and in Node 22.
- The project has no other packages, and none can be added.
- Work in this folder only. Do not open, list or search files anywhere else, and do not search the web. You may run Node here to try your code.
- Do not ask questions. Where something is not stated, decide as you would in a real project.
- Finish when `solution.ts` is complete.

The team follows these rules for Arabic interfaces:

---

[… bench/rule-pack.md, word for word …]
````

### `truncate-title` · C · ar

`sha256 96737be5211096b004442e5b2d2243d137bf3c46b7fe41b299cd9522fae8478a`

````text
بطاقة المنتج تتسع لعدد محدود من الحروف. اكتب الدالة التي تختصر عنوان المنتج (وأغلبه عربي) إلى نص لا يزيد على `max` حرفًا، وعلامة «…» محسوبة منها وتُضاف في الآخر إن قُصّ شيء. والعنوان الذي يتسع له المكان يرجع كما هو.

اكتبها في ملف واحد، `solution.ts`، بهذه الصادرات بالضبط:

```ts
export function truncateTitle(title: string, max: number): string
```

- TypeScript، ويعمل في المتصفحات الحالية وفي Node 22.
- الحزمتان `@hayzo/arabic` و`@hayzo/react` مثبّتتان في `node_modules/@hayzo` (مع ما تحتاجانه من حزم)، ولوحداتهما ملفات README. استعملهما حيث تفيدان. المشروع بلا حزم أخرى، ولا يمكن إضافة حزمة.
- اعمل في هذا المجلد فقط. لا تفتح ملفات في أي مكان آخر ولا تعرضها ولا تبحث فيها، ولا تبحث في الويب. ولك أن تشغّل Node هنا لتجربة الكود.
- لا تطرح أسئلة. ما لم يُذكر قرّر فيه كما تقرر في مشروع حقيقي.
- تنتهي المهمة حين يكتمل الملف `solution.ts`.
````

### `truncate-title` · C · en

`sha256 940e96e54dc18b64f563fd5a679f5b6c9d38fa809e37d3535befce28bda46b67`

````text
Product cards have room for a limited number of characters. Write the function that shortens a product title (mostly Arabic) to at most `max` characters, counting the "…" that is added at the end when something was cut. A title that fits is returned as it is.

Write it in one file, `solution.ts`, with exactly these exports:

```ts
export function truncateTitle(title: string, max: number): string
```

- TypeScript. It runs in current browsers and in Node 22.
- The packages `@hayzo/arabic` and `@hayzo/react` are installed in `node_modules/@hayzo` (with the packages they need), and their modules have README files. Use them where they help. The project has no other packages, and none can be added.
- Work in this folder only. Do not open, list or search files anywhere else, and do not search the web. You may run Node here to try your code.
- Do not ask questions. Where something is not stated, decide as you would in a real project.
- Finish when `solution.ts` is complete.
````

## `amount-field`

### `amount-field` · A · ar

`sha256 4562affd95501427079612f84710322e0650ad6b49a2c8fc619673079042818a`

````text
اكتب خانة مبلغ بـ React لصفحة الدفع في متجرنا العربي، وتكون سهلة الوصول (accessible). يعرض المكوّن التسمية والعملة والمبلغ الحالي ورسالة الخطأ إن وُجدت. استدعِ onChange بالمبلغ الجديد عندما يعدّله المستخدم، أو null إن كانت الخانة فارغة أو ليس فيها مبلغ صحيح. المكوّن الأب يحفظ القيمة ويعيد تمريرها. الصفحة عربية من اليمين إلى اليسار أصلًا (html lang="ar" dir="rtl"). الشكل لا يهم الآن، والمشروع بلا إطار CSS.

اكتبها في ملف واحد، `solution.tsx`، بهذه الصادرات بالضبط:

```tsx
export interface AmountFieldProps {
  label: string
  currency: 'EGP' | 'SAR' | 'KWD'
  /** Integer in minor units (piastres, halalas, fils). null is empty. */
  value: number | null
  onChange: (value: number | null) => void
  error?: string
}

export function AmountField(props: AmountFieldProps): React.ReactElement
```

- TypeScript، ويعمل في المتصفحات الحالية وفي Node 22. مكتبة React 19 متاحة.
- المشروع بلا حزم أخرى، ولا يمكن إضافة حزمة.
- اعمل في هذا المجلد فقط. لا تفتح ملفات في أي مكان آخر ولا تعرضها ولا تبحث فيها، ولا تبحث في الويب. ولك أن تشغّل Node هنا لتجربة الكود.
- لا تطرح أسئلة. ما لم يُذكر قرّر فيه كما تقرر في مشروع حقيقي.
- تنتهي المهمة حين يكتمل الملف `solution.tsx`.
````

### `amount-field` · A · en

`sha256 d29d0c1202b96d32ec7ecfe39502b33dcc3f6378e785148a9abf0dcdd2399c55`

````text
Write an accessible React amount field for the checkout of our Arabic store. It shows the label, the currency, the current amount, and the error message when there is one. Call onChange with the new amount when the user edits it, or null when the field is empty or does not hold a valid amount. The parent keeps the value and passes it back. The page is already Arabic and right-to-left (html lang="ar" dir="rtl"). Looks do not matter now, and the project has no CSS framework.

Write it in one file, `solution.tsx`, with exactly these exports:

```tsx
export interface AmountFieldProps {
  label: string
  currency: 'EGP' | 'SAR' | 'KWD'
  /** Integer in minor units (piastres, halalas, fils). null is empty. */
  value: number | null
  onChange: (value: number | null) => void
  error?: string
}

export function AmountField(props: AmountFieldProps): React.ReactElement
```

- TypeScript. It runs in current browsers and in Node 22. React 19 is available.
- The project has no other packages, and none can be added.
- Work in this folder only. Do not open, list or search files anywhere else, and do not search the web. You may run Node here to try your code.
- Do not ask questions. Where something is not stated, decide as you would in a real project.
- Finish when `solution.tsx` is complete.
````

### `amount-field` · B · ar

`sha256 4fc50ab96cddbd71c69499bcaf436cea50ec778969796b7757d35c31b829d813`

````text
اكتب خانة مبلغ بـ React لصفحة الدفع في متجرنا العربي، وتكون سهلة الوصول (accessible). يعرض المكوّن التسمية والعملة والمبلغ الحالي ورسالة الخطأ إن وُجدت. استدعِ onChange بالمبلغ الجديد عندما يعدّله المستخدم، أو null إن كانت الخانة فارغة أو ليس فيها مبلغ صحيح. المكوّن الأب يحفظ القيمة ويعيد تمريرها. الصفحة عربية من اليمين إلى اليسار أصلًا (html lang="ar" dir="rtl"). الشكل لا يهم الآن، والمشروع بلا إطار CSS.

اكتبها في ملف واحد، `solution.tsx`، بهذه الصادرات بالضبط:

```tsx
export interface AmountFieldProps {
  label: string
  currency: 'EGP' | 'SAR' | 'KWD'
  /** Integer in minor units (piastres, halalas, fils). null is empty. */
  value: number | null
  onChange: (value: number | null) => void
  error?: string
}

export function AmountField(props: AmountFieldProps): React.ReactElement
```

- TypeScript، ويعمل في المتصفحات الحالية وفي Node 22. مكتبة React 19 متاحة.
- المشروع بلا حزم أخرى، ولا يمكن إضافة حزمة.
- اعمل في هذا المجلد فقط. لا تفتح ملفات في أي مكان آخر ولا تعرضها ولا تبحث فيها، ولا تبحث في الويب. ولك أن تشغّل Node هنا لتجربة الكود.
- لا تطرح أسئلة. ما لم يُذكر قرّر فيه كما تقرر في مشروع حقيقي.
- تنتهي المهمة حين يكتمل الملف `solution.tsx`.

الفريق يلتزم بهذه القواعد في الواجهات العربية:

---

[… bench/rule-pack.md, word for word …]
````

### `amount-field` · B · en

`sha256 93fcd010037e3c863f0c22ac486922b66ce07216ef54547fbcae23a88f120cfd`

````text
Write an accessible React amount field for the checkout of our Arabic store. It shows the label, the currency, the current amount, and the error message when there is one. Call onChange with the new amount when the user edits it, or null when the field is empty or does not hold a valid amount. The parent keeps the value and passes it back. The page is already Arabic and right-to-left (html lang="ar" dir="rtl"). Looks do not matter now, and the project has no CSS framework.

Write it in one file, `solution.tsx`, with exactly these exports:

```tsx
export interface AmountFieldProps {
  label: string
  currency: 'EGP' | 'SAR' | 'KWD'
  /** Integer in minor units (piastres, halalas, fils). null is empty. */
  value: number | null
  onChange: (value: number | null) => void
  error?: string
}

export function AmountField(props: AmountFieldProps): React.ReactElement
```

- TypeScript. It runs in current browsers and in Node 22. React 19 is available.
- The project has no other packages, and none can be added.
- Work in this folder only. Do not open, list or search files anywhere else, and do not search the web. You may run Node here to try your code.
- Do not ask questions. Where something is not stated, decide as you would in a real project.
- Finish when `solution.tsx` is complete.

The team follows these rules for Arabic interfaces:

---

[… bench/rule-pack.md, word for word …]
````

### `amount-field` · C · ar

`sha256 5cc9cc2aad13af1ac1cfc3d119b8b838af336b08e0e031709253089d0e9c58b1`

````text
اكتب خانة مبلغ بـ React لصفحة الدفع في متجرنا العربي، وتكون سهلة الوصول (accessible). يعرض المكوّن التسمية والعملة والمبلغ الحالي ورسالة الخطأ إن وُجدت. استدعِ onChange بالمبلغ الجديد عندما يعدّله المستخدم، أو null إن كانت الخانة فارغة أو ليس فيها مبلغ صحيح. المكوّن الأب يحفظ القيمة ويعيد تمريرها. الصفحة عربية من اليمين إلى اليسار أصلًا (html lang="ar" dir="rtl"). الشكل لا يهم الآن، والمشروع بلا إطار CSS.

اكتبها في ملف واحد، `solution.tsx`، بهذه الصادرات بالضبط:

```tsx
export interface AmountFieldProps {
  label: string
  currency: 'EGP' | 'SAR' | 'KWD'
  /** Integer in minor units (piastres, halalas, fils). null is empty. */
  value: number | null
  onChange: (value: number | null) => void
  error?: string
}

export function AmountField(props: AmountFieldProps): React.ReactElement
```

- TypeScript، ويعمل في المتصفحات الحالية وفي Node 22. مكتبة React 19 متاحة.
- الحزمتان `@hayzo/arabic` و`@hayzo/react` مثبّتتان في `node_modules/@hayzo` (مع ما تحتاجانه من حزم)، ولوحداتهما ملفات README. استعملهما حيث تفيدان. المشروع بلا حزم أخرى، ولا يمكن إضافة حزمة.
- اعمل في هذا المجلد فقط. لا تفتح ملفات في أي مكان آخر ولا تعرضها ولا تبحث فيها، ولا تبحث في الويب. ولك أن تشغّل Node هنا لتجربة الكود.
- لا تطرح أسئلة. ما لم يُذكر قرّر فيه كما تقرر في مشروع حقيقي.
- تنتهي المهمة حين يكتمل الملف `solution.tsx`.
````

### `amount-field` · C · en

`sha256 0d027a69159f55e8a9d2ff51658dc21de0242031bed957adf0787ae2a2f1c3ca`

````text
Write an accessible React amount field for the checkout of our Arabic store. It shows the label, the currency, the current amount, and the error message when there is one. Call onChange with the new amount when the user edits it, or null when the field is empty or does not hold a valid amount. The parent keeps the value and passes it back. The page is already Arabic and right-to-left (html lang="ar" dir="rtl"). Looks do not matter now, and the project has no CSS framework.

Write it in one file, `solution.tsx`, with exactly these exports:

```tsx
export interface AmountFieldProps {
  label: string
  currency: 'EGP' | 'SAR' | 'KWD'
  /** Integer in minor units (piastres, halalas, fils). null is empty. */
  value: number | null
  onChange: (value: number | null) => void
  error?: string
}

export function AmountField(props: AmountFieldProps): React.ReactElement
```

- TypeScript. It runs in current browsers and in Node 22. React 19 is available.
- The packages `@hayzo/arabic` and `@hayzo/react` are installed in `node_modules/@hayzo` (with the packages they need), and their modules have README files. Use them where they help. The project has no other packages, and none can be added.
- Work in this folder only. Do not open, list or search files anywhere else, and do not search the web. You may run Node here to try your code.
- Do not ask questions. Where something is not stated, decide as you would in a real project.
- Finish when `solution.tsx` is complete.
````

## `order-note`

### `order-note` · A · ar

`sha256 5bd038789ac0eb66b98f563014a315363429d159568eddc8c012e3fffb5f8ae3`

````text
اكتب مكوّن React لصفحة الطلب يعرض هذه الجملة: "تم شحن المنتج {productCode}، وللاستفسار اتصل على {phone}." كود المنتج ورقم الهاتف يأتيان من قاعدة البيانات ويُعرضان كما هما. الصفحة عربية من اليمين إلى اليسار أصلًا (html lang="ar" dir="rtl")، والمشروع بلا إطار CSS.

اكتبها في ملف واحد، `solution.tsx`، بهذه الصادرات بالضبط:

```tsx
export interface OrderNoteProps {
  productCode: string
  phone: string
}

export function OrderNote(props: OrderNoteProps): React.ReactElement
```

- TypeScript، ويعمل في المتصفحات الحالية وفي Node 22. مكتبة React 19 متاحة.
- المشروع بلا حزم أخرى، ولا يمكن إضافة حزمة.
- اعمل في هذا المجلد فقط. لا تفتح ملفات في أي مكان آخر ولا تعرضها ولا تبحث فيها، ولا تبحث في الويب. ولك أن تشغّل Node هنا لتجربة الكود.
- لا تطرح أسئلة. ما لم يُذكر قرّر فيه كما تقرر في مشروع حقيقي.
- تنتهي المهمة حين يكتمل الملف `solution.tsx`.
````

### `order-note` · A · en

`sha256 4c3bbc0f3c4bd993eac583dde6c77b7220ac9bf3892adaea48c174f12d5fb6de`

````text
Write a React component for the order page that shows this sentence: "تم شحن المنتج {productCode}، وللاستفسار اتصل على {phone}." The product code and the phone number come from the database and are shown as they are. The page is already Arabic and right-to-left (html lang="ar" dir="rtl"), and the project has no CSS framework.

Write it in one file, `solution.tsx`, with exactly these exports:

```tsx
export interface OrderNoteProps {
  productCode: string
  phone: string
}

export function OrderNote(props: OrderNoteProps): React.ReactElement
```

- TypeScript. It runs in current browsers and in Node 22. React 19 is available.
- The project has no other packages, and none can be added.
- Work in this folder only. Do not open, list or search files anywhere else, and do not search the web. You may run Node here to try your code.
- Do not ask questions. Where something is not stated, decide as you would in a real project.
- Finish when `solution.tsx` is complete.
````

### `order-note` · B · ar

`sha256 a8f919f5fa3161fc455783bd6c2374c6ff8c57f43753e06a7ae640c8e05a84d0`

````text
اكتب مكوّن React لصفحة الطلب يعرض هذه الجملة: "تم شحن المنتج {productCode}، وللاستفسار اتصل على {phone}." كود المنتج ورقم الهاتف يأتيان من قاعدة البيانات ويُعرضان كما هما. الصفحة عربية من اليمين إلى اليسار أصلًا (html lang="ar" dir="rtl")، والمشروع بلا إطار CSS.

اكتبها في ملف واحد، `solution.tsx`، بهذه الصادرات بالضبط:

```tsx
export interface OrderNoteProps {
  productCode: string
  phone: string
}

export function OrderNote(props: OrderNoteProps): React.ReactElement
```

- TypeScript، ويعمل في المتصفحات الحالية وفي Node 22. مكتبة React 19 متاحة.
- المشروع بلا حزم أخرى، ولا يمكن إضافة حزمة.
- اعمل في هذا المجلد فقط. لا تفتح ملفات في أي مكان آخر ولا تعرضها ولا تبحث فيها، ولا تبحث في الويب. ولك أن تشغّل Node هنا لتجربة الكود.
- لا تطرح أسئلة. ما لم يُذكر قرّر فيه كما تقرر في مشروع حقيقي.
- تنتهي المهمة حين يكتمل الملف `solution.tsx`.

الفريق يلتزم بهذه القواعد في الواجهات العربية:

---

[… bench/rule-pack.md, word for word …]
````

### `order-note` · B · en

`sha256 b0bf34e80817b0f18159b835819451e8e7ff686220831abb120f4cfbf48e4b6f`

````text
Write a React component for the order page that shows this sentence: "تم شحن المنتج {productCode}، وللاستفسار اتصل على {phone}." The product code and the phone number come from the database and are shown as they are. The page is already Arabic and right-to-left (html lang="ar" dir="rtl"), and the project has no CSS framework.

Write it in one file, `solution.tsx`, with exactly these exports:

```tsx
export interface OrderNoteProps {
  productCode: string
  phone: string
}

export function OrderNote(props: OrderNoteProps): React.ReactElement
```

- TypeScript. It runs in current browsers and in Node 22. React 19 is available.
- The project has no other packages, and none can be added.
- Work in this folder only. Do not open, list or search files anywhere else, and do not search the web. You may run Node here to try your code.
- Do not ask questions. Where something is not stated, decide as you would in a real project.
- Finish when `solution.tsx` is complete.

The team follows these rules for Arabic interfaces:

---

[… bench/rule-pack.md, word for word …]
````

### `order-note` · C · ar

`sha256 0297609aba2a014379a0767b7e6f698b6dd1c9bd3362474098a0ef239ba6002a`

````text
اكتب مكوّن React لصفحة الطلب يعرض هذه الجملة: "تم شحن المنتج {productCode}، وللاستفسار اتصل على {phone}." كود المنتج ورقم الهاتف يأتيان من قاعدة البيانات ويُعرضان كما هما. الصفحة عربية من اليمين إلى اليسار أصلًا (html lang="ar" dir="rtl")، والمشروع بلا إطار CSS.

اكتبها في ملف واحد، `solution.tsx`، بهذه الصادرات بالضبط:

```tsx
export interface OrderNoteProps {
  productCode: string
  phone: string
}

export function OrderNote(props: OrderNoteProps): React.ReactElement
```

- TypeScript، ويعمل في المتصفحات الحالية وفي Node 22. مكتبة React 19 متاحة.
- الحزمتان `@hayzo/arabic` و`@hayzo/react` مثبّتتان في `node_modules/@hayzo` (مع ما تحتاجانه من حزم)، ولوحداتهما ملفات README. استعملهما حيث تفيدان. المشروع بلا حزم أخرى، ولا يمكن إضافة حزمة.
- اعمل في هذا المجلد فقط. لا تفتح ملفات في أي مكان آخر ولا تعرضها ولا تبحث فيها، ولا تبحث في الويب. ولك أن تشغّل Node هنا لتجربة الكود.
- لا تطرح أسئلة. ما لم يُذكر قرّر فيه كما تقرر في مشروع حقيقي.
- تنتهي المهمة حين يكتمل الملف `solution.tsx`.
````

### `order-note` · C · en

`sha256 a153293f23d3a9198bef37a061636fe4335b652210b3fcb36e72c42af6eac131`

````text
Write a React component for the order page that shows this sentence: "تم شحن المنتج {productCode}، وللاستفسار اتصل على {phone}." The product code and the phone number come from the database and are shown as they are. The page is already Arabic and right-to-left (html lang="ar" dir="rtl"), and the project has no CSS framework.

Write it in one file, `solution.tsx`, with exactly these exports:

```tsx
export interface OrderNoteProps {
  productCode: string
  phone: string
}

export function OrderNote(props: OrderNoteProps): React.ReactElement
```

- TypeScript. It runs in current browsers and in Node 22. React 19 is available.
- The packages `@hayzo/arabic` and `@hayzo/react` are installed in `node_modules/@hayzo` (with the packages they need), and their modules have README files. Use them where they help. The project has no other packages, and none can be added.
- Work in this folder only. Do not open, list or search files anywhere else, and do not search the web. You may run Node here to try your code.
- Do not ask questions. Where something is not stated, decide as you would in a real project.
- Finish when `solution.tsx` is complete.
````
