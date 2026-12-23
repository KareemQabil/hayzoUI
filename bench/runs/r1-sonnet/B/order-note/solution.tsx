import type * as React from 'react'

export interface OrderNoteProps {
  productCode: string
  phone: string
}

// The values are LTR runs inside an RTL sentence: <bdi dir="ltr"> keeps their
// order without affecting the text around them. `pre` shows the stored spaces
// unchanged and keeps a value from breaking across lines.
const valueStyle: React.CSSProperties = { whiteSpace: 'pre' }

export function OrderNote({ productCode, phone }: OrderNoteProps): React.ReactElement {
  return (
    <p>
      تم شحن المنتج{' '}
      <bdi dir="ltr" style={valueStyle}>
        {productCode}
      </bdi>
      ، وللاستفسار اتصل على{' '}
      <bdi dir="ltr" style={valueStyle}>
        {phone}
      </bdi>
      .
    </p>
  )
}
