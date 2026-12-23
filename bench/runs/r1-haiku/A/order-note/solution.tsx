import * as React from "react"

export interface OrderNoteProps {
  productCode: string
  phone: string
}

type SlotName = "productCode" | "phone"

// نص الجملة بالعربية. الأقواس المعقوفة تشير إلى مواضع القيم القادمة من قاعدة البيانات.
const TEMPLATE = "تم شحن المنتج {productCode}، وللاستفسار اتصل على {phone}."

// الفاصل بالتعبير النمطي يحتفظ باسم المتغيّر، فتكون العناصر ذات الفهرس الفردي هي أسماء المتغيّرات
// والعناصر ذات الفهرس الزوجي هي نصوص ثابتة من القالب.
const SEGMENTS = TEMPLATE.split(/\{(productCode|phone)\}/)

export function OrderNote(props: OrderNoteProps): React.ReactElement {
  const values: Record<SlotName, string> = {
    productCode: props.productCode,
    phone: props.phone,
  }

  return (
    <p dir="rtl">
      {SEGMENTS.map((segment, index) =>
        index % 2 === 0 ? (
          segment
        ) : (
          // <bdi> يعزل القيمة عن اتجاه النص المحيط دون تغيير محتواها،
          // فتبقى الأرقام والرموز مثل "+" و"-" في ترتيبها الأصلي.
          <bdi key={index}>{values[segment as SlotName]}</bdi>
        ),
      )}
    </p>
  )
}
