import { useEffect, useRef, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { useQueryClient } from '@tanstack/react-query'
import { format } from 'date-fns'
import { useTranslation } from 'react-i18next'
import { CalendarX, ChartColumn, FileDown, ReceiptText, RefreshCw, RotateCcw } from 'lucide-react'

import { AuthAlert } from '@/components/Auth/AuthPanel'
import { Can } from '@/components/Auth/Can'
import { hudEyebrowClass } from '@/components/Auth/hud-styles'
import { DashboardLayout } from '@/components/Layout/dashboard-layout'
import { HudPagination } from '@/components/Layout/hud-pagination'
import { TransactionExportDialog } from '@/components/Transaction/TransactionExportDialog'
import { TransactionFilterBar } from '@/components/Transaction/TransactionFilterBar'
import { TransactionList } from '@/components/Transaction/TransactionList'
import { TransactionSearchStatsDialog } from '@/components/Transaction/TransactionSearchStatsDialog'
import { TransactionStats } from '@/components/Transaction/TransactionStats'
import { computeStats } from '@/components/Transaction/transaction-meta'
import {
  EMPTY_FILTERS,
  advancedCount,
  filterQuery,
  filtersFromParams,
  filtersToParams,
  hasAnyFilter,
  pageFromParams,
  removeSearchTokens,
  toListQuery,
  withFilterParams,
  type TransactionFilterState,
} from '@/components/Transaction/transaction-filters'
import { rememberSearch } from '@/components/Transaction/transaction-search'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { PERM } from '@/constants/permissions'
import { useDebounce, useFlushableDebounce } from '@/hooks/useDebounce'
import { transactionsQueryOptions, useGetTransactions } from '@/hooks/useTransaction'
import { usePageActions } from '@/hooks/useUrlIntent'
import { cn } from '@/lib/utils'
import type { SearchTerm } from '@/types/transaction'

const PAGE_SIZE = 20
/** Auto-refresh choices; 0 turns it off. */
const REFRESH_OPTIONS = [
  { ms: 0, key: 'off' },
  { ms: 10_000, key: 's10' },
  { ms: 30_000, key: 's30' },
  { ms: 60_000, key: 'm1' },
] as const
/** Typed values settle this long before they reach the backend. */
const TYPING_DEBOUNCE_MS = 250
/** Auto refresh holds off this long after the last keystroke in the search box. */
const TYPING_PAUSE_MS = 3_000
/** Enter reuses list results this fresh instead of asking again. */
const JUMP_FRESH_MS = 10_000

/** Filters changed by typing (or by picking a range, two clicks) keep one history entry instead of one per change. */
const TYPED_FILTERS: (keyof TransactionFilterState)[] = ['search', 'priceAbove', 'priceBelow', 'price', 'range']

export default function TransactionPage() {
  const { t, i18n } = useTranslation('common')
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  // Filters live in the URL, so a reload, Back and a shared link all show the same list; the command
  // palette's "see all results" lands here with `?search=`.
  const [params, setParams] = useSearchParams()
  const filters = filtersFromParams(params)
  const page = pageFromParams(params)
  const [advancedOpen, setAdvancedOpen] = useState(() => advancedCount(filters) > 0)
  const [refreshMs, setRefreshMs] = useState(10_000)
  const [exportOpen, setExportOpen] = useState(false)
  const [exportSession, setExportSession] = useState(0)
  const [statsOpen, setStatsOpen] = useState(false)
  // The backend's keyset cursor for one page of one filter set; see goToPage.
  const [cursorAt, setCursorAt] = useState<{ key: string; cursor: string } | null>(null)
  const searchInputRef = useRef<HTMLInputElement>(null)

  // Typed values settle before they reach the backend.
  const [search, flushSearch] = useFlushableDebounce(filters.search, TYPING_DEBOUNCE_MS)
  const priceAbove = useDebounce(filters.priceAbove, TYPING_DEBOUNCE_MS)
  const priceBelow = useDebounce(filters.priceBelow, TYPING_DEBOUNCE_MS)
  const price = useDebounce(filters.price, TYPING_DEBOUNCE_MS)
  const settled = { ...filters, search, priceAbove, priceBelow, price }
  // Trails the box by a few seconds. While the two differ the admin is typing, and an auto refresh
  // would only redraw the list under their hands.
  const lingering = useDebounce(filters.search, TYPING_PAUSE_MS)
  const typing = lingering !== filters.search

  const listKey = filtersToParams(settled).toString()
  const cursor = cursorAt?.key === `${listKey}#${page}` ? cursorAt.cursor : undefined
  const query = toListQuery(settled, page, PAGE_SIZE, cursor)

  const { data, isLoading, isError, isFetching, isPlaceholderData, refetch, dataUpdatedAt } = useGetTransactions(
    query,
    typing ? false : refreshMs || false
  )
  const rows = data?.data ?? []
  const total = data?.meta?.total_data ?? 0
  const searchMeta = data?.meta?.search
  const filtered = hasAnyFilter(filters)
  const locale = i18n.resolvedLanguage
  const listSearch = params.toString()
  const searchSettled = search === filters.search
  const highlight = searchMeta?.terms?.find(
    (term) => term.type === 'identifier' && term.kinds?.includes('payment_number_part')
  )?.value
  const outsideRange = searchMeta?.outside_range ?? 0
  const suggestion = searchMeta?.suggestion

  // A search the admin stayed on is worth offering again.
  useEffect(() => {
    rememberSearch(lingering)
  }, [lingering])

  // Any filter change starts from the first page again.
  const update = (patch: Partial<TransactionFilterState>, replace = false) =>
    setParams((prev) => withFilterParams(prev, { ...filtersFromParams(prev), ...patch }), { replace })
  const change = (patch: Partial<TransactionFilterState>) =>
    update(
      patch,
      Object.keys(patch).every((key) => TYPED_FILTERS.includes(key as keyof TransactionFilterState))
    )
  const reset = () => setParams((prev) => withFilterParams(prev, EMPTY_FILTERS))
  const applyView = (viewQuery: string) =>
    setParams((prev) => withFilterParams(prev, filtersFromParams(new URLSearchParams(viewQuery))))
  const removeTerm = (term: SearchTerm) => update({ search: removeSearchTokens(filters.search, term.tokens ?? []) })

  const goToPage = (next: number) => {
    // Only the very next page of what is on screen goes by the backend's cursor, which keeps it steady
    // while new payments arrive; any other jump goes by page number.
    const nextCursor = next === page + 1 && !isPlaceholderData ? data?.meta?.next_cursor : undefined
    setCursorAt(nextCursor ? { key: `${listKey}#${next}`, cursor: nextCursor } : null)
    setParams((prev) => withFilterParams(prev, filtersFromParams(prev), next))
  }

  /** Enter: when the search found exactly one transaction by a unique identifier, open it. */
  const submitSearch = async () => {
    const text = filters.search
    if (!text.trim()) return
    rememberSearch(text)
    flushSearch()
    // The very request the list makes for this text once it settles, so both share one answer.
    const exact = text.trim() === search.trim() ? query : { ...query, search: text.trim(), cursor: undefined }
    try {
      const res = await queryClient.fetchQuery({ ...transactionsQueryOptions(exact), staleTime: JUMP_FRESH_MS })
      const target = res.meta?.search?.jump_to
      // The admin may have typed on while it loaded; the answer only counts for the text Enter was pressed on.
      if (target && searchInputRef.current?.value === text) {
        navigate(`/transactions/${target}`, { state: { search: listSearch } })
      }
    } catch {
      // The list's own query shows the failure.
    }
  }

  const openExport = () => {
    setExportSession((n) => n + 1)
    setExportOpen(true)
  }
  usePageActions({ export: { permission: PERM.transactionExport, run: openExport } })

  return (
    <DashboardLayout>
      <div className='mx-auto max-w-6xl space-y-6'>
        <header className='flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between'>
          <div className='min-w-0 space-y-1'>
            <p className={hudEyebrowClass}>{t('transactionPage.eyebrow')}</p>
            <h1 className='font-display text-3xl font-bold tracking-tight text-slate-900'>{t('transactionPage.title')}</h1>
            <p className='max-w-2xl text-sm leading-relaxed text-slate-500'>{t('transactionPage.subtitle')}</p>
          </div>
          <div className='flex flex-wrap items-center gap-2 lg:shrink-0 lg:flex-nowrap'>
            {dataUpdatedAt > 0 && (
              <span className='mr-1 font-display text-[10px] font-semibold uppercase tracking-[0.15em] text-slate-400'>
                {t('transactionPage.updatedAt', { time: format(dataUpdatedAt, 'HH:mm:ss') })}
              </span>
            )}
            <Select value={String(refreshMs)} onValueChange={(v) => setRefreshMs(Number(v))}>
              <SelectTrigger aria-label={t('transactionPage.autoRefresh')} className='h-9 w-auto min-w-36 bg-white text-sm'>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {REFRESH_OPTIONS.map((option) => (
                  <SelectItem key={option.ms} value={String(option.ms)}>
                    {t(`transactionPage.autoRefreshOption.${option.key}`)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <button
              type='button'
              onClick={() => void refetch()}
              disabled={isFetching}
              aria-label={t('transactionPage.refresh')}
              title={t('transactionPage.refresh')}
              className='grid size-9 place-items-center rounded-md border border-slate-200 bg-white text-slate-600 transition-colors hover:text-brand-purple disabled:opacity-60'
            >
              <RefreshCw className={cn('size-4', isFetching && 'animate-spin')} aria-hidden />
            </button>
            <button
              type='button'
              onClick={() => setStatsOpen(true)}
              aria-label={t('transactionSearch.stats.open')}
              title={t('transactionSearch.stats.open')}
              className='grid size-9 place-items-center rounded-md border border-slate-200 bg-white text-slate-600 transition-colors hover:text-brand-purple'
            >
              <ChartColumn className='size-4' aria-hidden />
            </button>
            <Can permission={PERM.transactionExport}>
              <button
                type='button'
                onClick={openExport}
                className='inline-flex h-9 items-center gap-2 bg-brand-purple px-4 font-display text-[11px] font-bold uppercase tracking-[0.18em] text-white transition-opacity hud-clip-sm hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-purple/40 focus-visible:ring-offset-2'
              >
                <FileDown className='size-4' aria-hidden />
                {t('transactionPage.exportButton')}
              </button>
            </Can>
          </div>
        </header>

        <TransactionFilterBar
          value={filters}
          onChange={change}
          onReset={reset}
          advancedOpen={advancedOpen}
          onAdvancedOpenChange={setAdvancedOpen}
          onSubmitSearch={() => void submitSearch()}
          searchInputRef={searchInputRef}
          terms={searchMeta?.terms}
          termsStale={isPlaceholderData || !searchSettled}
          onRemoveTerm={removeTerm}
          jumpReady={!!searchMeta?.jump_to && !isPlaceholderData && searchSettled}
          viewQuery={filterQuery(params)}
          onApplyView={applyView}
        />

        {(isLoading || data) && <TransactionStats stats={computeStats(data?.meta, rows)} loading={isLoading} />}

        {isError && (
          <div className='space-y-3'>
            <AuthAlert>{t('transactionPage.loadError')}</AuthAlert>
            <button
              type='button'
              onClick={() => void refetch()}
              className='inline-flex h-9 items-center gap-2 rounded-md border border-slate-200 bg-white px-3 text-sm font-medium text-slate-600 transition-colors hover:text-brand-purple'
            >
              <RefreshCw className='size-4' aria-hidden />
              {t('transactionPage.retry')}
            </button>
          </div>
        )}

        {isLoading ? (
          <div className='h-[28rem] animate-pulse bg-slate-200/60 hud-clip' aria-hidden />
        ) : rows.length > 0 ? (
          <section className='space-y-2' aria-label={t('transactionPage.listLabel')}>
            <p className='font-display text-[10px] font-semibold uppercase tracking-[0.15em] text-slate-400'>
              {t('transactionPage.range', {
                from: ((page - 1) * PAGE_SIZE + 1).toLocaleString(locale),
                to: Math.min(page * PAGE_SIZE, total).toLocaleString(locale),
                total: total.toLocaleString(locale),
              })}
            </p>
            <div className={cn('bg-slate-200/80 p-px transition-opacity duration-300 hud-clip', isPlaceholderData && 'opacity-60')}>
              <TransactionList
                rows={rows}
                busy={isFetching}
                searching={!!search.trim()}
                highlight={highlight}
                listSearch={listSearch}
              />
            </div>
          </section>
        ) : (
          !isError && (
            <div className='grid place-items-center rounded-xl border border-dashed border-slate-300 bg-white px-6 py-16 text-center'>
              <span className='mb-4 grid size-14 place-items-center bg-linear-to-br from-brand-purple to-brand-cyan text-white hud-clip-sm'>
                <ReceiptText className='size-6' aria-hidden />
              </span>
              <h2 className='font-display text-xl font-bold text-slate-900'>
                {filtered ? t('transactionPage.noMatchTitle') : t('transactionPage.emptyTitle')}
              </h2>
              <p className='mt-1 max-w-sm text-sm text-slate-500'>{filtered ? t('transactionPage.noMatchBody') : t('transactionPage.emptyBody')}</p>
              {filtered && (outsideRange > 0 || suggestion?.search) && (
                <div className='mt-5 flex flex-col items-center gap-2'>
                  {outsideRange > 0 && (
                    <p className='flex flex-wrap items-center justify-center gap-x-2 gap-y-1 text-sm text-slate-600'>
                      {t('transactionSearch.outsideRange', { count: outsideRange, formatted: outsideRange.toLocaleString(locale) })}
                      <button
                        type='button'
                        onClick={() => update({ range: undefined })}
                        className='inline-flex h-8 items-center gap-1.5 rounded-md bg-brand-purple/10 px-3 text-sm font-medium text-brand-purple transition-colors hover:bg-brand-purple/15'
                      >
                        <CalendarX className='size-4' aria-hidden />
                        {t('transactionSearch.clearDates')}
                      </button>
                    </p>
                  )}
                  {suggestion?.search && (
                    <p className='text-sm text-slate-600'>
                      {t('transactionSearch.didYouMean')}{' '}
                      <button
                        type='button'
                        onClick={() => update({ search: suggestion.search })}
                        className='font-semibold text-brand-purple underline decoration-brand-purple/30 underline-offset-2 transition-colors hover:decoration-brand-purple'
                      >
                        {suggestion.game || suggestion.search}
                      </button>
                    </p>
                  )}
                </div>
              )}
              {filtered && (
                <button
                  type='button'
                  onClick={reset}
                  className='mt-5 inline-flex h-9 items-center gap-2 rounded-md px-3 text-sm font-medium text-brand-purple transition-colors hover:bg-brand-purple/10'
                >
                  <RotateCcw className='size-4' aria-hidden />
                  {t('transactionPage.filters.reset')}
                </button>
              )}
            </div>
          )
        )}

        <HudPagination page={page} totalPages={data?.meta?.total_page ?? 1} onChange={goToPage} />
      </div>

      <TransactionExportDialog
        open={exportOpen}
        onOpenChange={setExportOpen}
        session={exportSession}
        defaults={{ range: filters.range, status: filters.status, paymentMethodId: filters.paymentMethodId }}
        hasUnsupportedFilters={!!(filters.search.trim() || filters.gameId || filters.priceAbove || filters.priceBelow || filters.price || filters.noCallback)}
      />
      <TransactionSearchStatsDialog open={statsOpen} onOpenChange={setStatsOpen} />
    </DashboardLayout>
  )
}
