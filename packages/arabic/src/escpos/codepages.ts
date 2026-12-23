// Two single-byte Arabic code pages and what each can and cannot write.
//
// Tables: the byte → character mapping of cp864 and cp1256 as published by Unicode.org (VENDORS/MICSFT) and shipped in
// Python 3's codecs, from which they were dumped on 2026-12-23. `null` is an unassigned byte. ESC-20 compares cp1256
// with the platform's own windows-1256 decoder, byte by byte; Node has no cp864 decoder, so that table is checked by
// structure and by hand-written bytes only.
import { ReceiptError } from './errors'

export type CodePageId = 'cp864' | 'windows-1256'
export const CODE_PAGES: readonly CodePageId[] = ['cp864', 'windows-1256']

const parse = (hex: string): readonly (number | null)[] => hex.trim().split(/\s+/).map((h) => (h === '--' ? null : parseInt(h, 16)))

/** Bytes 80–FF. */
const CP864 = parse(`
  00B0 00B7 2219 221A 2592 2500 2502 253C 2524 252C 251C 2534 2510 250C 2514 2518
  03B2 221E 03C6 00B1 00BD 00BC 2248 00AB 00BB FEF7 FEF8 -- -- FEFB FEFC --
  00A0 00AD FE82 00A3 00A4 FE84 -- -- FE8E FE8F FE95 FE99 060C FE9D FEA1 FEA5
  0660 0661 0662 0663 0664 0665 0666 0667 0668 0669 FED1 061B FEB1 FEB5 FEB9 061F
  00A2 FE80 FE81 FE83 FE85 FECA FE8B FE8D FE91 FE93 FE97 FE9B FE9F FEA3 FEA7 FEA9
  FEAB FEAD FEAF FEB3 FEB7 FEBB FEBF FEC1 FEC5 FECB FECF 00A6 00AC 00F7 00D7 FEC9
  0640 FED3 FED7 FEDB FEDF FEE3 FEE7 FEEB FEED FEEF FEF3 FEBD FECC FECE FECD FEE1
  FE7D 0651 FEE5 FEE9 FEEC FEF0 FEF2 FED0 FED5 FEF5 FEF6 FEDD FED9 FEF1 25A0 --`)
const CP1256 = parse(`
  20AC 067E 201A 0192 201E 2026 2020 2021 02C6 2030 0679 2039 0152 0686 0698 0688
  06AF 2018 2019 201C 201D 2022 2013 2014 06A9 2122 0691 203A 0153 200C 200D 06BA
  00A0 060C 00A2 00A3 00A4 00A5 00A6 00A7 00A8 00A9 06BE 00AB 00AC 00AD 00AE 00AF
  00B0 00B1 00B2 00B3 00B4 00B5 00B6 00B7 00B8 00B9 061B 00BB 00BC 00BD 00BE 061F
  06C1 0621 0622 0623 0624 0625 0626 0627 0628 0629 062A 062B 062C 062D 062E 062F
  0630 0631 0632 0633 0634 0635 0636 00D7 0637 0638 0639 063A 0640 0641 0642 0643
  00E0 0644 00E2 0645 0646 0647 0648 00E7 00E8 00E9 00EA 00EB 0649 064A 00EE 00EF
  064B 064C 064D 064E 00F4 064F 0650 00F7 0651 00F9 0652 00FB 00FC 200E 200F 06D2`)

export interface CodePage {
  id: CodePageId
  /** Character of each byte 0x00–0xFF; null where the page has none. */
  decode: readonly (number | null)[]
  /** Byte of each character it has. */
  encode: ReadonlyMap<number, number>
  /** What its Arabic letters are: separate shapes, or letters the device must join itself. */
  letters: 'shapes' | 'letters'
  arabicIndicDigits: boolean
}

function build(id: CodePageId, high: readonly (number | null)[], letters: CodePage['letters'], low: Readonly<Record<number, number>>): CodePage {
  const decode = Array.from({ length: 256 }, (_, byte) => (byte < 128 ? (low[byte] ?? byte) : (high[byte - 128] ?? null)))
  const encode = new Map<number, number>()
  decode.forEach((cp, byte) => {
    if (cp !== null && !encode.has(cp)) encode.set(cp, byte)
  })
  return { id, decode, encode, letters, arabicIndicDigits: encode.has(0x0660) }
}

const PAGES: Readonly<Record<CodePageId, CodePage>> = {
  // 0x25 is the Arabic percent sign in this page; it has no «%» of its own.
  cp864: build('cp864', CP864, 'shapes', { 0x25: 0x066a }),
  'windows-1256': build('windows-1256', CP1256, 'letters', {}),
}

export function codePage(id: CodePageId): CodePage {
  if (Object.prototype.hasOwnProperty.call(PAGES, id)) return PAGES[id]
  throw new ReceiptError(
    'receipt/unknown-codepage',
    { ar: `صفحة الرموز ${String(id)} غير معروفة هنا.`, en: `The code page ${String(id)} is not one of this module's tables.` },
    { ar: "استخدم 'cp864' أو 'windows-1256'.", en: "Use 'cp864' or 'windows-1256'." },
  )
}
