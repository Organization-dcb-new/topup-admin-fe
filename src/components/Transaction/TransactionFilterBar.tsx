import type { Ref } from 'react'
import { useTranslation } from 'react-i18next'
import { RotateCcw, SlidersHorizontal } from 'lucide-react'

import { DateRangeFilter } from '@/components/ui/date-range-filter'
import { Input } from '@/components/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { PERM } from '@/constants/permissions'
import { usePermissions } from '@/hooks/usePermissions'
import { cn } from '@/lib/utils'
import type { SearchTerm } from '@/types/transaction'
import { GameField, PaymentMethodField } from './TransactionPickers'
import { TransactionSearchBox } from './TransactionSearchBox'
import { TransactionSearchTerms } from './TransactionSearchTerms'
import { TransactionViewsMenu } from './TransactionViewsMenu'
import { advancedCount, hasAnyFilter, type TransactionFilterState } from './transaction-filters'
import { PAYMENT_STATUSES } from './transaction-meta'

const ALL = '__all__'

interface TransactionFilterBarProps {
  value: TransactionFilterState
  onChange: (patch: Partial<TransactionFilterState>) => void
  onReset: () => void
  advancedOpen: boolean
  onAdvancedOpenChange: (open: boolean) => void
  /** Enter in the search box. */
  onSubmitSearch: () => void
  searchInputRef?: Ref<HTMLInputElement>
  /** What the backend understood in the search box (`meta.search.terms`). */
  terms: SearchTerm[] | undefined
  termsStale?: boolean
  onRemoveTerm: (term: SearchTerm) => void
  /** Enter would open the one transaction found. */
  jumpReady?: boolean
  /** The filters as a URL query without the page, for the views menu. */
  viewQuery: string
  onApplyView: (query: string) => void
}

export function TransactionFilterBar({
  value,
  onChange,
  onReset,
  advancedOpen,
  onAdvancedOpenChange,
  onSubmitSearch,
  searchInputRef,
  terms,
  termsStale,
  onRemoveTerm,
  jumpReady,
  viewQuery,
  onApplyView,
}: TransactionFilterBarProps) {
  const { t } = useTranslation('common')
  const { can } = usePermissions()
  const extra = advancedCount(value)
  // Chips describe the text in the box; once it is cleared they no longer apply.
  const searching = !!value.search.trim()

  return (
    <div className='bg-slate-200/80 p-px hud-clip'>
      <div className='space-y-3 bg-white p-4 hud-clip'>
        <div className='grid gap-3 md:grid-cols-[minmax(0,1fr)_11rem] lg:grid-cols-[minmax(0,1fr)_10.5rem_17.5rem_auto]'>
          <TransactionSearchBox
            value={value.search}
            onChange={(search) => onChange({ search })}
            onSubmit={onSubmitSearch}
            inputRef={searchInputRef}
          />
          <Select value={value.status || ALL} onValueChange={(v) => onChange({ status: v === ALL ? '' : v })}>
            <SelectTrigger aria-label={t('transactionPage.filters.status')} className={cn('h-10 w-full bg-white', value.status && 'border-brand-purple/40')}>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={ALL}>{t('transactionPage.filters.allStatuses')}</SelectItem>
              {PAYMENT_STATUSES.map((s) => (
                <SelectItem key={s} value={s}>
                  {t(`paymentStatus.${s}`)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <DateRangeFilter
            value={value.range}
            onChange={(range) => onChange({ range })}
            placeholder={t('transactionPage.filters.anyDate')}
            className='md:col-span-2 lg:col-span-1'
          />
          <div className='flex gap-2 md:col-span-2 lg:col-span-1'>
            <button
              type='button'
              onClick={() => onAdvancedOpenChange(!advancedOpen)}
              aria-expanded={advancedOpen}
              aria-controls='transaction-more-filters'
              className={cn(
                'inline-flex h-10 flex-1 items-center justify-center gap-2 rounded-md border px-3 font-display text-[11px] font-semibold uppercase tracking-[0.12em] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-purple/40 lg:flex-none',
                advancedOpen || extra
                  ? 'border-brand-purple/40 bg-brand-purple/10 text-brand-purple'
                  : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300 hover:text-brand-purple'
              )}
            >
              <SlidersHorizontal className='size-3.5' aria-hidden />
              {t('transactionPage.filters.more')}
              {extra > 0 && (
                <span className='grid min-w-5 place-items-center rounded-full bg-brand-purple px-1 text-[10px] text-white'>{extra}</span>
              )}
            </button>
            <TransactionViewsMenu currentQuery={viewQuery} onApply={onApplyView} className='flex-1 lg:flex-none' />
          </div>
        </div>

        {searching && <TransactionSearchTerms terms={terms} onRemove={onRemoveTerm} stale={termsStale} jumpReady={jumpReady} />}

        {advancedOpen && (
          <div
            id='transaction-more-filters'
            className='grid gap-3 border-t border-slate-100 pt-3 animate-in fade-in slide-in-from-top-1 duration-300 sm:grid-cols-2 lg:grid-cols-[1fr_1fr_minmax(0,1.4fr)]'
          >
            {can(PERM.gameView) && <GameField value={value.gameId} onChange={(gameId) => onChange({ gameId })} />}
            {can(PERM.paymentMethodView) && (
              <PaymentMethodField value={value.paymentMethodId} onChange={(paymentMethodId) => onChange({ paymentMethodId })} />
            )}
            <div className='grid grid-cols-3 gap-2 sm:col-span-2 lg:col-span-1'>
              <AmountInput
                value={value.priceAbove}
                onChange={(priceAbove) => onChange({ priceAbove })}
                label={t('transactionPage.filters.amountMin')}
                placeholder={t('transactionPage.filters.amountMinShort')}
              />
              <AmountInput
                value={value.priceBelow}
                onChange={(priceBelow) => onChange({ priceBelow })}
                label={t('transactionPage.filters.amountMax')}
                placeholder={t('transactionPage.filters.amountMaxShort')}
              />
              <AmountInput
                value={value.price}
                onChange={(price) => onChange({ price })}
                label={t('transactionPage.filters.amountExact')}
                placeholder={t('transactionPage.filters.amountExactShort')}
              />
            </div>
            <label className='flex cursor-pointer items-start gap-2.5 rounded-md border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-700 transition-colors hover:border-brand-purple/40 sm:col-span-2 lg:col-span-3'>
              <input
                type='checkbox'
                checked={value.noCallback}
                onChange={(e) => onChange({ noCallback: e.target.checked })}
                className='mt-0.5 size-4 accent-brand-purple'
              />
              <span className='min-w-0'>
                <span className='font-medium'>{t('transactionPage.filters.noCallback')}</span>
                <span className='mt-0.5 block text-xs leading-relaxed text-slate-500'>{t('transactionPage.filters.noCallbackHint')}</span>
              </span>
            </label>
          </div>
        )}

        {hasAnyFilter(value) && (
          <div className='flex justify-end'>
            <button
              type='button'
              onClick={onReset}
              className='inline-flex h-8 items-center gap-1.5 rounded-md px-2.5 text-xs font-medium text-slate-500 transition-colors hover:bg-rose-50 hover:text-rose-600'
            >
              <RotateCcw className='size-3.5' aria-hidden />
              {t('transactionPage.filters.reset')}
            </button>
          </div>
        )}
      </div>
    </div>
  )
}

interface AmountInputProps {
  value: string
  onChange: (value: string) => void
  /** Read out to screen readers and shown as a tooltip. */
  label: string
  placeholder: string
}

function AmountInput({ value, onChange, label, placeholder }: AmountInputProps) {
  return (
    <label className='relative block min-w-0'>
      <span className='sr-only'>{label}</span>
      <span className='pointer-events-none absolute inset-y-0 left-2.5 flex items-center text-[11px] font-semibold text-slate-400'>Rp</span>
      <Input
        type='number'
        inputMode='numeric'
        min={0}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        title={label}
        className='h-10 rounded-md border-slate-200 bg-white pl-8 text-sm tabular-nums [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none'
      />
    </label>
  )
}
