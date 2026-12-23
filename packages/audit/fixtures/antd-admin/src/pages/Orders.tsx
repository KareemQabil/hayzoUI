import { ArrowLeftOutlined, ExportOutlined, SearchOutlined } from '@ant-design/icons'
import { Button, ConfigProvider, Input, InputNumber, Table, Tag } from 'antd'
import arEG from 'antd/locale/ar_EG'
import { useMemo, useState } from 'react'
import './orders.less'

interface Order {
  id: string
  customer: string
  total: number
  vatRate: number
  createdAt: string
  itemCount: number
}

const PHONE = /^01\d{9}$/

function formatTotal(order: Order) {
  const vat = order.total * order.vatRate
  return (order.total + vat).toFixed(2) + ' ج.م'
}

export default function Orders({ orders }: { orders: Order[] }) {
  const [phone, setPhone] = useState('')
  const [from, setFrom] = useState('')
  const filtered = useMemo(
    () => orders.filter((o) => new Date(o.createdAt) >= new Date(from)),
    [orders, from],
  )
  const columns = [
    { title: 'العميل', dataIndex: 'customer', align: 'left' as const },
    { title: 'التاريخ', dataIndex: 'createdAt', render: (v: string) => new Date(v).toLocaleDateString('ar-EG') },
    { title: 'الإجمالي', render: (_: unknown, o: Order) => formatTotal(o) },
    { title: 'العناصر', render: (_: unknown, o: Order) => `${o.itemCount} عناصر` },
  ]

  return (
    <ConfigProvider direction="rtl" locale={arEG}>
      <div className="orders" dir="rtl">
        <Button icon={<ArrowLeftOutlined />}>رجوع</Button>
        <Button icon={<ExportOutlined />} style={{ marginLeft: 8, float: 'right' }}>
          تصدير
        </Button>
        <Input
          prefix={<SearchOutlined />}
          value={phone}
          maxLength={11}
          inputMode="numeric"
          onChange={(e) => setPhone(e.target.value.replace(/\D/g, ''))}
          status={PHONE.test(phone) ? '' : 'error'}
        />
        <Input type="date" value={from} onChange={(e) => setFrom(e.target.value)} />
        <InputNumber min={0} />
        <Tag>{orders.length === 1 ? 'طلب' : 'طلبات'}</Tag>
        <p className="orders__hint">الحد الأدنى للطلب 1 500 جنيه</p>
        <Table rowKey="id" columns={columns} dataSource={filtered} />
      </div>
    </ConfigProvider>
  )
}
