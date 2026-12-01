import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Wallet } from 'lucide-react'

import { formatCurrency } from '@/lib/format'
import { cn } from '@/lib/utils'
import type { TransactionDetail } from '@/types/transaction'
import { DetailPanel } from './detail-parts'

interface MoneyRow {
  key: string
  value: number
  /** Taken away from the line above it. */
  minus?: boolean
  /** A subtotal line, drawn heavier. */
  total?: boolean
  tone?: 'profit' | 'loss'
  hint?: ReactNode
}

const PAID_STATUSES = new Set(['PAID', 'PROCESSING', 'REFUNDED'])

/**
 * Where the buyer's money went: the order's price and discounts, the payment method's fee they paid on
 * top, what Paylabs kept, what LapakGaming charged, and what is left. Older backends send no money.
 */
export function TransactionMoneyPanel({ detail, order }: { detail: TransactionDetail; order?: number }) {
  const { t } = useTranslation('common')
  const money = detail.money
  if (!money) return null
  const paid = PAID_STATUSES.has(detail.status)

  const rows: MoneyRow[] = []
  // The order's price, when checkout kept it (older orders have no subtotal).
  if (money.order_subtotal > 0) rows.push({ key: 'orderSubtotal', value: money.order_subtotal })
  if (money.discount > 0) rows.push({ key: 'discount', value: money.discount, minus: true })
  if (money.loyalty_discount > 0) rows.push({ key: 'loyaltyDiscount', value: money.loyalty_discount, minus: true })
  if (money.tax > 0) rows.push({ key: 'tax', value: money.tax })
  if (money.method_fee > 0) rows.push({ key: 'methodFee', value: money.method_fee })
  rows.push({ key: paid ? 'paid' : 'toPay', value: money.paid, total: true })

  if (paid) {
    const pgFees = money.pg_fee + money.pg_vat
    if (pgFees > 0) {
      rows.push({
        key: 'pgFee',
        value: pgFees,
        minus: true,
        hint: t('transactionDetailPage.money.pgFeeHint', { fee: formatCurrency(money.pg_fee), vat: formatCurrency(money.pg_vat) }),
      })
      rows.push({ key: 'received', value: money.received, total: true })
    }
    if (money.supplier_cost !== null) {
      rows.push({ key: 'supplierCost', value: money.supplier_cost, minus: true })
      if (money.net_profit !== null) {
        rows.push({ key: 'netProfit', value: money.net_profit, total: true, tone: money.net_profit < 0 ? 'loss' : 'profit' })
      }
    }
  }

  return (
    <DetailPanel
      icon={Wallet}
      title={t('transactionDetailPage.money.title')}
      order={order}
      footer={
        paid && money.supplier_cost === null
          ? t('transactionDetailPage.money.noSupplierCost')
          : paid && money.pg_fee + money.pg_vat === 0
            ? t('transactionDetailPage.money.noPgFee')
            : undefined
      }
    >
      <dl className='py-1.5'>
        {rows.map((row) => (
          <div
            key={row.key}
            className={cn(
              'flex items-baseline justify-between gap-4 py-1.5',
              row.total && 'mt-1 border-t border-slate-100 pt-2.5'
            )}
          >
            <dt className={cn('min-w-0 text-xs', row.total ? 'font-semibold text-slate-700' : 'text-slate-500')}>
              {t(`transactionDetailPage.money.rows.${row.key}`)}
              {row.hint && <span className='mt-0.5 block text-[11px] font-normal text-slate-400'>{row.hint}</span>}
            </dt>
            <dd
              className={cn(
                'shrink-0 tabular-nums',
                row.total ? 'text-sm font-bold text-slate-900' : 'text-sm text-slate-700',
                row.minus && 'text-rose-600',
                row.tone === 'profit' && 'text-emerald-600',
                row.tone === 'loss' && 'text-rose-600'
              )}
            >
              {row.minus ? '− ' : ''}
              {formatCurrency(row.value)}
            </dd>
          </div>
        ))}
      </dl>
    </DetailPanel>
  )
}
