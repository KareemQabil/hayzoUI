// التقويم الميلادي بالعربية (الأرقام العربية الهندية كالمعتاد في السعودية).
const GREGORIAN_FORMAT = new Intl.DateTimeFormat('ar-SA-u-ca-gregory', {
  day: 'numeric',
  month: 'long',
  year: 'numeric',
  timeZone: 'UTC',
});

// التقويم الهجري بتقويم أم القرى الرسمي (islamic-umalqura).
const HIJRI_FORMAT = new Intl.DateTimeFormat('ar-SA-u-ca-islamic-umalqura', {
  day: 'numeric',
  month: 'long',
  year: 'numeric',
  timeZone: 'UTC',
});

const ISO_DATE = /^(\d{4})-(\d{2})-(\d{2})$/;

/**
 * يبني تاريخًا بتوقيت UTC ويتحقق من أنه تاريخ تقويمي حقيقي
 * (مثلًا 31 أبريل مرفوض). يرجع null إن كان غير صالح.
 */
function toUtcDate(year: number, month: number, day: number): Date | null {
  if (year < 1 || month < 1 || month > 12 || day < 1 || day > 31) return null;
  const date = new Date(0);
  // setUTCFullYear بدل Date.UTC حتى لا تُحوَّل السنوات 0–99 إلى 1900+.
  date.setUTCFullYear(year, month - 1, day);
  if (
    date.getUTCFullYear() !== year ||
    date.getUTCMonth() !== month - 1 ||
    date.getUTCDate() !== day
  ) {
    return null;
  }
  return date;
}

/** `iso` is a calendar date, YYYY-MM-DD. */
export function formatDate(iso: string): { gregorian: string; hijri: string } {
  const match = ISO_DATE.exec(iso);
  const date = match
    ? toUtcDate(Number(match[1]), Number(match[2]), Number(match[3]))
    : null;
  if (!date) {
    throw new RangeError(`Invalid calendar date: ${iso}`);
  }
  return {
    gregorian: GREGORIAN_FORMAT.format(date),
    hijri: HIJRI_FORMAT.format(date),
  };
}

// الأرقام الهندية (٠-٩) والفارسية/الشرقية (۰-۹) تُحوَّل إلى لاتينية قبل التحليل.
function toAsciiDigits(text: string): string {
  return text.replace(/[\u0660-\u0669\u06F0-\u06F9]/g, (d) =>
    String(d.charCodeAt(0) & 0x0f),
  );
}

const DATE_TEXT = /^(\d{1,2})\s*[/\-.]\s*(\d{1,2})\s*[/\-.]\s*(\d{4})$/;

/** Returns YYYY-MM-DD, or null. */
export function parseDate(text: string): string | null {
  // نحذف علامات الاتجاه غير المرئية التي تأتي مع النص العربي عند النسخ/اللصق.
  const cleaned = toAsciiDigits(text.replace(/[\u200E\u200F\u061C]/g, '')).trim();
  const match = DATE_TEXT.exec(cleaned);
  if (!match) return null;

  const day = Number(match[1]);
  const month = Number(match[2]);
  const year = Number(match[3]);
  const date = toUtcDate(year, month, day);
  if (!date) return null;

  const mm = String(month).padStart(2, '0');
  const dd = String(day).padStart(2, '0');
  return `${String(year).padStart(4, '0')}-${mm}-${dd}`;
}
