<div dir="rtl" lang="ar">

# @hayzo/experience/rules

```ts
import { STATIC_RULES } from '@hayzo/experience/rules'

STATIC_RULES['G-CRITICAL-EMPHASIS'].statement.ar // 'المعلومة الحرجة لا تنزل درجة إبرازها عن 3.'
```

الاختبار `EXP-85` يشغّل هذا المقطع كما هو.

**مستوى الدليل: اختبارات وحدات فقط.**

## الغرض

فهرس القواعد: كل قاعدة يطبقها نمط تركيب وكل قاعدة يتحقق منها الفاحص، بيانات لا مسارات في الكود. لكل قاعدة
معرِّف ثابت، وطبقة، وجملة واحدة تنص عليها بالعربية والإنجليزية، وطريقة إصلاح إن كان الفاحص يبلِّغ عنها.
ومسارات التتبّع والمخالفات تشير إلى القواعد بمعرِّفاتها.

| العائلة | النطاق (`scope`) | ما فيها |
|---|---|---|
| `G-…` | `generic` | ثوابت تصح على كل شجرة: `G-COMPLETE`، `G-WELL-FORMED`، `G-CRITICAL-EMPHASIS`، `G-CRITICAL-VISIBLE`، `G-PRIMARY-UNIQUE`، `G-PRIMARY-HIGHEST`، `G-DESTRUCTIVE-APART`، `G-REACH-MONOTONE`، `G-LOGICAL-ONLY`، `G-STATES-PRESENTED`، `G-ACCELERATOR-UNIQUE` |
| `C-…` | `composition` | ما تطبقه كل الأنماط: `C-FACET`، `C-GROUP-FOLLOWS-LEAD`، `C-FILTER-BEFORE-TARGET`، `C-ORDER-SPEC`، `C-ACTION-ORDER`، `C-SEPARATOR`، `C-DISCLOSURE-DISTANCE`، `C-ON-DEMAND-REACH`، `C-WORKSPACE-STAYS`، `C-CONTENT-DIRECTION`، `C-LAYOUT-PRUNE`، `C-STATE-FALLBACK`، `C-FOCUS-FIRST-INPUT` |
| `E-…` | `hierarchy` | حساب درجة الإبراز: `E-BASE`، `E-STATIC-TERTIARY`، `E-ACTION-BASE`، `E-FREQUENCY`، `E-DESTRUCTIVE-CAP` |
| `D-…`، `T-…`، `B-…` | `grammar` | تسع قواعد لكل نمط: `REGIONS`، `PRESENCE`، `LAYOUT`، `COLLECTIONS`، `DISCLOSURE`، `ACTIONS`، `ACCELERATORS`، `FOCUS`، `STATES` |
| `K-…` | `task` | قيود تعلنها المهمة: `K-ALWAYS-VISIBLE`، `K-ACTION-REACH`، `K-TOGETHER`، `K-BEFORE`، `K-NOT-ADJACENT`، `K-MIN-EMPHASIS`، `K-ACTION-AVAILABILITY` |
| `Q-…` | `equivalence` | ما يجب أن تتفق فيه شجرتان: `Q-SAME-TASK`، `Q-INFORMATION`، `Q-ACTIONS`، `Q-PRIMARY`، `Q-CRITICAL` |

## الواجهة العامة

- `STATIC_RULES`: القواعد التي لا تتبع نمطًا بعينه، بمعرِّفاتها.
- `rulesOfGrammar(profile)`: قواعد نمط واحد، مبنية من الجمل التي يحملها ملف النمط نفسه.
- `grammarRuleId(prefix, key)`، `GRAMMAR_RULE_KEYS`.
- الأنواع `Rule` و`RuleId` و`StaticRuleId` و`GrammarRuleId` و`RuleLayer` و`RuleScope`.
- الفهرس الكامل `RULES` والدالة `ruleOf(id)` في `@hayzo/experience/grammar`، لأنهما يحتاجان الأنماط الثلاثة.

## الثوابت

- لكل قاعدة جملة بالعربية وجملة بالإنجليزية، ولكل قاعدة يبلِّغ عنها الفاحص إصلاح باللغتين (`EXP-17`).
- لا يتكرر معرِّف، وبادئات `G` و`C` و`E` و`K` و`Q` محجوزة فلا يأخذها نمط تركيب (`EXP-18`، `EXP-44`).
- جمل النمط تقتبس أرقام بياناته، فلا يتباعد القول والفعل (`EXP-19`).

## حدود معروفة

- الجملة تشرح القاعدة ولا تنفّذها؛ التنفيذ في المركِّب والتحقق في الفاحص، والاختبارات تربط الثلاثة.
- الصياغة العربية لم يراجعها مدقق لغوي بعد.

</div>
