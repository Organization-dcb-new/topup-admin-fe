import { useTranslation } from 'react-i18next'
import { ChartColumn, RefreshCw } from 'lucide-react'

import { hudEyebrowClass } from '@/components/Auth/hud-styles'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog'
import { useTransactionSearchStats } from '@/hooks/useTransaction'
import { cn } from '@/lib/utils'

const DAYS = 30

interface TransactionSearchStatsDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
}

/** How admins used the transaction search lately: counts per kind of search, never the text itself. */
export function TransactionSearchStatsDialog({ open, onOpenChange }: TransactionSearchStatsDialogProps) {
  const { t } = useTranslation('common')
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className='gap-0 overflow-hidden rounded-xl border-slate-200 bg-white p-0 shadow-2xl sm:max-w-xl'>
        <div className='h-1 bg-linear-to-r from-brand-purple to-brand-cyan' aria-hidden />
        <div className='space-y-5 p-6 sm:p-7'>
          <div className='flex items-start gap-4'>
            <span className='grid size-12 shrink-0 place-items-center bg-linear-to-br from-brand-purple to-brand-cyan text-white hud-clip-sm'>
              <ChartColumn className='size-5' aria-hidden />
            </span>
            <div className='min-w-0 space-y-1 pr-6'>
              <p className={hudEyebrowClass}>{t('transactionSearch.stats.eyebrow')}</p>
              <DialogTitle className='font-display text-2xl font-bold leading-tight tracking-tight text-slate-900'>
                {t('transactionSearch.stats.title', { days: DAYS })}
              </DialogTitle>
              <DialogDescription className='text-sm leading-relaxed text-slate-500'>
                {t('transactionSearch.stats.description')}
              </DialogDescription>
            </div>
          </div>
          {open && <StatsBody />}
        </div>
      </DialogContent>
    </Dialog>
  )
}

function StatsBody() {
  const { t, i18n } = useTranslation('common')
  const { data, isLoading, isError, isFetching, refetch } = useTransactionSearchStats(DAYS, true)
  const locale = i18n.resolvedLanguage
  const number = (value: number) => value.toLocaleString(locale)

  if (isLoading) {
    return (
      <div className='space-y-3' aria-hidden>
        <div className='h-20 animate-pulse bg-slate-200/60 hud-clip-sm' />
        <div className='h-40 animate-pulse bg-slate-200/60 hud-clip-sm' />
      </div>
    )
  }

  if (isError || !data) {
    return (
      <div className='space-y-3 rounded-md border border-dashed border-slate-300 px-4 py-6 text-center'>
        <p className='text-sm text-slate-600'>{t('transactionSearch.stats.error')}</p>
        <button
          type='button'
          onClick={() => void refetch()}
          disabled={isFetching}
          className='inline-flex h-8 items-center gap-1.5 rounded-md border border-slate-200 bg-white px-3 text-xs font-medium text-slate-600 transition-colors hover:text-brand-purple disabled:opacity-60'
        >
          <RefreshCw className={cn('size-3.5', isFetching && 'animate-spin')} aria-hidden />
          {t('transactionSearch.stats.retry')}
        </button>
      </div>
    )
  }

  const classes = data.classes ?? []
  const zeroRate = data.searches > 0 ? Math.round((data.zero_results / data.searches) * 100) : 0

  return (
    <div className='space-y-4'>
      <dl className='grid grid-cols-3 gap-2'>
        <Tile label={t('transactionSearch.stats.searches')} value={number(data.searches)} />
        <Tile label={t('transactionSearch.stats.zeroResults')} value={number(data.zero_results)} />
        <Tile label={t('transactionSearch.stats.zeroRate')} value={`${zeroRate}%`} tone={zeroRate >= 20 ? 'warn' : undefined} />
      </dl>

      {classes.length === 0 ? (
        <p className='rounded-md border border-dashed border-slate-300 px-4 py-6 text-center text-sm text-slate-500'>
          {t('transactionSearch.stats.empty', { days: data.days || DAYS })}
        </p>
      ) : (
        <div className='max-h-72 overflow-y-auto rounded-md border border-slate-200'>
          <table className='w-full text-sm'>
            <thead className='sticky top-0 bg-slate-50 font-display text-[10px] font-semibold uppercase tracking-[0.15em] text-slate-400'>
              <tr>
                <th scope='col' className='px-3 py-2 text-left'>
                  {t('transactionSearch.stats.class')}
                </th>
                <th scope='col' className='px-3 py-2 text-right'>
                  {t('transactionSearch.stats.searches')}
                </th>
                <th scope='col' className='px-3 py-2 text-right'>
                  {t('transactionSearch.stats.zeroResults')}
                </th>
              </tr>
            </thead>
            <tbody className='divide-y divide-slate-100'>
              {classes.map((row) => (
                <tr key={row.class}>
                  <th scope='row' className='px-3 py-2 text-left font-medium text-slate-700'>
                    {t(`transactionSearch.classes.${row.class}`, { defaultValue: row.class })}
                  </th>
                  <td className='px-3 py-2 text-right tabular-nums text-slate-900'>{number(row.searches)}</td>
                  <td className={cn('px-3 py-2 text-right tabular-nums', row.zero_results > 0 ? 'text-amber-700' : 'text-slate-400')}>
                    {number(row.zero_results)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}

function Tile({ label, value, tone }: { label: string; value: string; tone?: 'warn' }) {
  return (
    <div className='bg-slate-50 px-3 py-2.5 hud-clip-sm'>
      <dt className='font-display text-[10px] font-semibold uppercase tracking-[0.15em] text-slate-400'>{label}</dt>
      <dd className={cn('mt-0.5 font-display text-xl font-bold tabular-nums', tone === 'warn' ? 'text-amber-700' : 'text-slate-900')}>{value}</dd>
    </div>
  )
}
