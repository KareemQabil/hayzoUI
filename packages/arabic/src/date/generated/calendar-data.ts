/**
 * GENERATED FILE — do not edit by hand. Calendar names, date patterns and week facts for ar-EG and ar-SA.
 *
 * Generator: knowledge/compile/calendar.mjs
 * Corpus commit: b833d48
 * Source files (relative to the corpus data root):
 *   - language/ar/gregorian-months.ar.json — confidence: verified; upstream: Unicode CLDR 49.0.0
 *   - language/ar/weekdays.json — confidence: verified; upstream: Unicode CLDR 49.0.0
 *   - language/ar/date-patterns.ar.json — confidence: verified; upstream: Unicode CLDR 49.0.0
 *   - calendar/gregory.json — confidence: verified; upstream: Unicode CLDR 49.0.0, ICU4C release-78.3
 *   - calendar/islamic-umalqura.json — confidence: verified; upstream: Unicode CLDR 49.0.0, ICU4C release-78.3
 *   - regions/EG.json — confidence: needs-review; upstream: Unicode CLDR 49.0.0, IANA Time Zone Database 2026f, Google libphonenumber v9.0.43
 *   - regions/SA.json — confidence: needs-review; upstream: Unicode CLDR 49.0.0, IANA Time Zone Database 2026f, Google libphonenumber v9.0.43
 *
 * Region files are "needs-review" at file level because one authored field (dialectGroup) is; the week
 * fields are CLDR extracts. Each WEEK_INFO entry carries both the field-level and the file-level confidence.
 * "verified" means "equals the upstream source", not "confirmed against law or practice in the country".
 * English weekday names and English date patterns are not in the corpus and are not in this file.
 */
export type GeneratedConfidence = 'verified' | 'needs-review' | 'unverified'

/** Where each table below comes from. */
export const CALENDAR_DATA_PROVENANCE = {"gregorianMonthsAr":{"file":"language/ar/gregorian-months.ar.json","confidence":"verified","scope":["ar-EG","ar-SA"]},"gregorianMonthsEn":{"file":"calendar/gregory.json","confidence":"verified","scope":["en"]},"hijriMonthsAr":{"file":"calendar/islamic-umalqura.json","confidence":"verified","scope":["ar"]},"hijriMonthsEn":{"file":"calendar/islamic-umalqura.json","confidence":"verified","scope":["en"]},"weekdaysAr":{"file":"language/ar/weekdays.json","confidence":"verified","scope":["ar"]},"eras":{"file":"calendar/gregory.json, calendar/islamic-umalqura.json","confidence":"verified","scope":["ar","en"]},"patternsAr":{"file":"language/ar/date-patterns.ar.json, calendar/islamic-umalqura.json","confidence":"verified","scope":["ar-EG","ar-SA"]},"weekInfo":{"file":"regions/EG.json, regions/SA.json","confidence":"see each entry (field-level) and fileConfidence (file-level)","scope":["EG","SA"]}} as const

/** Gregorian month names used by ar-EG and ar-SA (CLDR "ar"; the Levantine and Maghrebi families are other files). */
export const GREGORIAN_MONTHS_AR = {"wide":["يناير","فبراير","مارس","أبريل","مايو","يونيو","يوليو","أغسطس","سبتمبر","أكتوبر","نوفمبر","ديسمبر"],"abbreviated":["يناير","فبراير","مارس","أبريل","مايو","يونيو","يوليو","أغسطس","سبتمبر","أكتوبر","نوفمبر","ديسمبر"],"narrow":["ي","ف","م","أ","و","ن","ل","غ","س","ك","ب","د"]} as const
export const GREGORIAN_MONTHS_EN = {"wide":["January","February","March","April","May","June","July","August","September","October","November","December"],"abbreviated":["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"]} as const
export const HIJRI_MONTHS_AR = {"wide":["محرم","صفر","ربيع الأول","ربيع الآخر","جمادى الأولى","جمادى الآخرة","رجب","شعبان","رمضان","شوال","ذو القعدة","ذو الحجة"],"abbreviated":["محرم","صفر","ربيع الأول","ربيع الآخر","جمادى الأولى","جمادى الآخرة","رجب","شعبان","رمضان","شوال","ذو القعدة","ذو الحجة"]} as const
export const HIJRI_MONTHS_EN = {"wide":["Muharram","Safar","Rabiʻ I","Rabiʻ II","Jumada I","Jumada II","Rajab","Shaʻban","Ramadan","Shawwal","Dhuʻl-Qiʻdah","Dhuʻl-Hijjah"],"abbreviated":["Muh.","Saf.","Rab. I","Rab. II","Jum. I","Jum. II","Raj.","Sha.","Ram.","Shaw.","Dhuʻl-Q.","Dhuʻl-H."]} as const

/** Arabic weekday names keyed by weekday id. */
export const WEEKDAYS_AR = {"wide":{"sun":"الأحد","mon":"الاثنين","tue":"الثلاثاء","wed":"الأربعاء","thu":"الخميس","fri":"الجمعة","sat":"السبت"},"short":{"sun":"أحد","mon":"إثنين","tue":"ثلاثاء","wed":"أربعاء","thu":"خميس","fri":"جمعة","sat":"سبت"},"narrow":{"sun":"ح","mon":"ن","tue":"ث","wed":"ر","thu":"خ","fri":"ج","sat":"س"}} as const

/** Era abbreviations of the current era of each calendar. */
export const ERAS = {"gregory":{"ar":"م","en":"AD"},"islamic-umalqura":{"ar":"هـ","en":"AH"}} as const

/** CLDR date patterns for Arabic. The numeric patterns carry U+200F before each "/" (escaped below). */
export const DATE_PATTERNS_AR = {"gregory":{"full":"EEEE، d MMMM y","long":"d MMMM y","medium":"dd\u200f/MM\u200f/y","short":"d\u200f/M\u200f/y"},"islamic-umalqura":{"full":"EEEE، d MMMM y G","long":"d MMMM y G","medium":"d MMM y G","short":"d\u200f/M\u200f/y GGGGG"}} as const
/** Field order of the Arabic numeric pattern. */
export const NUMERIC_ORDER_AR = ["day","month","year"] as const

/** Week facts by region. Only the regions listed here are supported. */
export const WEEK_INFO = {"EG":{"region":"EG","firstDay":"sat","weekend":["fri","sat"],"minimalDays":1,"confidence":"verified","fileConfidence":"needs-review","worldDefaults":["minDaysInFirstWeek"],"source":"regions/EG.json (Unicode CLDR 49.0.0)"},"SA":{"region":"SA","firstDay":"sun","weekend":["fri","sat"],"minimalDays":1,"confidence":"verified","fileConfidence":"needs-review","worldDefaults":["minDaysInFirstWeek"],"source":"regions/SA.json (Unicode CLDR 49.0.0)"}} as const
/** Calendars CLDR lists for the region, most preferred first (ids as Intl uses them). */
export const REGION_CALENDARS = {"EG":["gregory","coptic","islamic","islamic-civil","islamic-tbla"],"SA":["gregory","islamic-umalqura","islamic","islamic-rgsa"]} as const
