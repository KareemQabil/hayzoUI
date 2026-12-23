import type { AtomContract } from '../contracts'

export const RECEIPT_CONTRACT: AtomContract = {
  id: 'atomic.receipt',
  version: '0.1.0',
  purpose: 'A receipt as a document, on screen and on 58 mm, 80 mm or A4 paper.',
  nonGoals: ['Drawing the QR code or deciding what it holds', 'Compliance with any invoicing rule', 'Driving a printer: see @hayzo/arabic/escpos'],
  element: 'article',
  accessibleName: '«إيصال» and the receipt number, unless aria-label or aria-labelledby is given',
  anatomy: ['root', 'header', 'store', 'store-line', 'meta', 'pair', 'lines', 'line', 'note', 'times', 'line-discount', 'totals', 'words', 'payment', 'qr', 'footer'],
  variants: { paper: ['58mm', '80mm', 'a4'] },
  states: ['no lines', 'change', 'due'],
  keyboard: [],
  aria: [
    'A heading, description lists, and a table with written-out roles: 58 mm paper changes the display of the rows',
    'The item columns keep their headers for assistive technology on every paper',
  ],
  direction: 'Follows the scope. Identifiers are one left-to-right piece; amounts are isolated.',
  recipe: 'components/receipt/receipt.css',
  supportedContexts: ['erp-compact', 'pos-touch', 'saas-responsive'],
  limitations: [
    'Unit-verified (jsdom) and looked at in headless Chromium; no screen reader, no other browser, no phone',
    'Not printed on paper: the page sizes were checked in PDF files made by headless Chromium',
    'The page is as long as the receipt only where `beforeprint` runs and inline styles are allowed; otherwise 297 mm',
    'Everything else on the page prints too: put the receipt on a page of its own',
    'On A4 the column headers do not repeat on the second page in every browser',
  ],
  tests: ['RC-01', 'RC-02', 'RC-03', 'RC-04', 'RC-05', 'RC-06', 'RC-07', 'RC-08', 'RC-09', 'RC-10', 'RC-11', 'RC-12', 'RC-13', 'RC-14', 'RC-15', 'RC-16', 'RC-17', 'RC-18', 'RC-19', 'RC-20'],
}
