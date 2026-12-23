# Rules for Arabic interfaces

Short rules for code that reads, shows, searches or lays out Arabic. No package is needed.

**Reading what people type**
1. Three digit sets are in daily use: 0–9, ٠–٩ (U+0660) and ۰–۹ (U+06F0). `Number`, `parseFloat` and `\d` know only the first. Convert first, then parse.
2. Before parsing or comparing pasted text, remove the invisible direction marks (U+061C, U+200E, U+200F, U+202A–U+202E, U+2066–U+2069) and treat U+00A0 and U+202F as spaces.
3. `٫` (U+066B) is the decimal mark and `٬` (U+066C) the thousands mark. `،` is punctuation. If a separator could mean two amounts, refuse; never delete it and never guess.
4. Accept or refuse the whole text. A parser that stops at the first strange character returns a wrong value, which is worse than none.
5. Keep money as an integer in minor units and build it from the digits, not by multiplying a float. EGP and SAR have 2 decimals, KWD, BHD, OMR, JOD and TND have 3.
6. A number field is `type="text"` with `inputmode="decimal"`. `type="number"` drops Arabic digits. Keep the user's draft as typed until they leave the field.

**Showing values**
7. In a right-to-left line, codes, phone numbers, signed numbers and anything with symbols or spaces between digits change order. Put each one in `<bdi dir="ltr">`, or between U+2066 and U+2069 in plain text. `dir="auto"` does not help when a value has no letters.
8. Join digit groups with a separator or U+00A0, never with an ordinary space.
9. Use `Intl` with an explicit locale, numbering system, calendar and time zone. `ar-SA` alone does not promise a Hijri date: ask for `islamic-umalqura`. Treat a date without a time as UTC or as three numbers, never as local midnight.
10. After parsing a date, check that the day, month and year are the ones typed. `Date` turns February 31 into March.

**Counting**
11. Arabic has six plural forms. Choose with `Intl.PluralRules('ar')`: 1 and 2 have their own words (طلب واحد، طلبان), 3–10 the plural (5 طلبات), 11–99 the singular with an accusative ending (11 طلبًا), 100 the singular (100 طلب). The last two digits decide: 103 is like 3.

**Searching, sorting and cutting**
12. To search, compare folded copies and keep the stored text unchanged. Fold: Unicode normalisation first, then remove vowel marks and the tatweel, treat أ إ آ ٱ as ا and ؤ ئ as و ي, ک ی as ك ي, presentation forms as their letters. For people's names in Egypt also ة as ه and ى as ي.
13. Sort with `Intl.Collator('ar')`, never with the default `sort()`.
14. Count and cut text by grapheme (`Intl.Segmenter`), so that a letter keeps its marks.

**Accessibility**
15. A visible label tied to its input, `aria-invalid` on a wrong field, and the error text tied with `aria-describedby`. Letters are never spaced out, and vowel marks need a line height of about 1.6 or more.
