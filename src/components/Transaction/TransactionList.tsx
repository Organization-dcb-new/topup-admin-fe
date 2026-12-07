import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { ChevronRight } from 'lucide-react'

import { formatBackendDateTime } from '@/lib/backend-datetime'
import { formatCurrency } from '@/lib/format'
import { cn } from '@/lib/utils'
import type { Payment, TransactionRowState } from '@/types/transaction'
import { ChannelChip, CopyValueButton, PaymentStatusChip, ProviderStatusChip } from './TransactionParts'
import { findFragment, matchedByText } from './transaction-search'

/** Desktop columns, shared by the header and every row. */
const columns = 'lg:grid-cols-[7.5rem_minmax(0,1fr)_8.5rem_10.5rem_7rem_1rem]'

interface TransactionListProps {
  rows: Payment[]
  busy?: boolean
  /** A search is on: rows say which column it matched (`matched_by`). */
  searching?: boolean
  /** Part of a payment number that was searched for; marked in rows that matched on it. */
  highlight?: string
  /** The list's URL query, handed to the detail so its back link returns to the same list. */
  listSearch?: string
}

/** Dense transaction rows; each opens the detail and hands it what only the list knows. */
export function TransactionList({ rows, busy, searching, highlight, listSearch }: TransactionListProps) {
  const { t } = useTranslation('common')
  return (
    <div className='bg-white hud-clip'>
      <div
        className={cn(
          'hidden gap-x-4 border-b border-slate-100 px-5 py-2.5 font-display text-[10px] font-semibold uppercase tracking-[0.18em] text-slate-400 lg:grid',
          columns
        )}
        aria-hidden
      >
        <span>{t('transactionPage.columns.status')}</span>
        <span>{t('transactionPage.columns.transaction')}</span>
        <span>{t('transactionPage.columns.channel')}</span>
        <span className='text-right'>{t('transactionPage.columns.amount')}</span>
        <span>{t('transactionPage.columns.time')}</span>
      </div>
      <ul className='divide-y divide-slate-100' aria-busy={busy}>
        {rows.map((row, index) => (
          <TransactionRow
            key={row.id}
            row={row}
            order={index}
            searching={searching}
            highlight={highlight}
            listSearch={listSearch}
          />
        ))}
      </ul>
    </div>
  )
}

interface TransactionRowProps {
  row: Payment
  order: number
  searching?: boolean
  highlight?: string
  listSearch?: string
}

function TransactionRow({ row, order, searching, highlight, listSearch }: TransactionRowProps) {
  const { t } = useTranslation('common')
  const state: { row: TransactionRowState; search?: string } = {
    row: { id: row.id, margin: row.margin, status_provider: row.status_provider, app_name: row.app_name },
    search: listSearch || undefined,
  }
  const margin = row.margin ?? 0
  const number = row.payment_number || row.id
  const matched = searching ? matchedByText(row.matched_by, t) : ''
  const marked = highlight && row.matched_by?.includes('payment_number_part') ? findFragment(number, highlight) : null

  return (
    <li
      className='group relative animate-in fade-in duration-300 fill-mode-both'
      style={{ animationDelay: `${Math.min(order, 14) * 18}ms` }}
    >
      {/* Stretched link: the whole row opens the detail, while the copy button stays clickable on top. */}
      <Link
        to={`/transactions/${row.id}`}
        state={state}
        aria-label={t('transactionPage.openDetail', { number })}
        className='absolute inset-0 z-0 transition-colors hover:bg-brand-purple/[0.03] focus-visible:bg-brand-purple/[0.05] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-brand-purple/40'
      />
      <div
        className={cn(
          'pointer-events-none relative grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-2 px-4 py-3 sm:px-5',
          columns
        )}
      >
        <div className='hidden lg:block'>
          <PaymentStatusChip status={row.status} />
        </div>

        <div className='min-w-0'>
          <p className='truncate text-sm font-semibold text-slate-900 transition-colors group-hover:text-brand-purple'>
            {row.app_name || t('transactionPage.row.unknownGame')}
          </p>
          <div className='flex min-w-0 items-center gap-0.5'>
            <span className='truncate font-mono text-xs text-slate-500'>
              {marked ? (
                <>
                  {number.slice(0, marked[0])}
                  <mark className='rounded-sm bg-amber-200/70 px-px text-slate-900'>{number.slice(marked[0], marked[1])}</mark>
                  {number.slice(marked[1])}
                </>
              ) : (
                number
              )}
            </span>
            <CopyValueButton
              value={number}
              label={t('transactionPage.row.paymentNumber')}
              className='pointer-events-auto relative z-10 size-6 transition-opacity lg:opacity-0 lg:group-hover:opacity-100 lg:focus-visible:opacity-100'
            />
          </div>
          {matched && (
            <p className='mt-0.5 flex min-w-0'>
              <span className='truncate rounded bg-brand-purple/[0.07] px-1.5 py-0.5 text-[10px] font-medium text-brand-purple'>
                {t('transactionSearch.matchedBy', { fields: matched })}
              </span>
            </p>
          )}
        </div>

        <div className='text-right lg:hidden'>
          <p className='text-sm font-bold tabular-nums text-slate-900'>{formatCurrency(row.amount)}</p>
          <PaymentStatusChip status={row.status} className='mt-1' />
        </div>

        <div className='col-span-2 flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 lg:col-span-1 lg:flex-col lg:items-start lg:gap-1'>
          <ChannelChip channel={row.payment_channel} />
          {row.notified === false && !!row.settled_by && row.status !== 'PENDING' && (
            <span
              title={t('transactionPage.row.noCallbackHint')}
              className='inline-flex items-center rounded bg-amber-50 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-amber-700'
            >
              {t('transactionPage.row.noCallback')}
            </span>
          )}
          {row.status_provider && (
            <span className='lg:hidden'>
              <ProviderStatusChip status={row.status_provider} />
            </span>
          )}
          <span className='ml-auto text-xs tabular-nums text-slate-400 lg:hidden'>
            {formatBackendDateTime(row.created_at, 'dd MMM, HH:mm')}
          </span>
          {row.va_number && <span className='hidden max-w-full truncate font-mono text-[11px] text-slate-400 lg:block'>VA {row.va_number}</span>}
        </div>

        <div className='hidden text-right lg:block'>
          <p className='text-sm font-bold tabular-nums text-slate-900'>{formatCurrency(row.amount)}</p>
          {(row.status === 'PAID' || margin !== 0) && (
            <p className={cn('text-xs tabular-nums', margin < 0 ? 'text-rose-600' : 'text-emerald-600')}>
              {t('transactionPage.row.margin', { value: formatCurrency(margin) })}
            </p>
          )}
        </div>

        <div className='hidden text-xs tabular-nums lg:block'>
          <p className='font-semibold text-slate-700'>{formatBackendDateTime(row.created_at, 'HH:mm:ss')}</p>
          <p className='text-slate-400'>{formatBackendDateTime(row.created_at, 'dd MMM yyyy')}</p>
          <div className='mt-1'>
            <ProviderStatusChip status={row.status_provider} />
          </div>
        </div>

        <ChevronRight
          className='hidden size-4 text-slate-300 transition-transform duration-300 ease-hud group-hover:translate-x-0.5 group-hover:text-brand-purple lg:block'
          aria-hidden
        />
      </div>
    </li>
  )
}
