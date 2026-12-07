import type { DateRange } from 'react-day-picker'

import { fromDay, toDay } from '@/components/Cashflow/cashflow-meta'
import { TRANSACTION_SEARCH_PARAM } from '@/hooks/useTransaction'
import type { TransactionListFilters } from '@/types/transaction'
import { PAYMENT_STATUSES, wibDayBoundaryAsUtc } from './transaction-meta'

export interface TransactionFilterState {
  search: string
  /** '' means every status. */
  status: string
  range: DateRange | undefined
  gameId: string
  paymentMethodId: string
  priceAbove: string
  priceBelow: string
  price: string
  /** Only paid Paylabs payments whose callback never came. */
  noCallback: boolean
}

export const EMPTY_FILTERS: TransactionFilterState = {
  search: '',
  status: '',
  range: undefined,
  gameId: '',
  paymentMethodId: '',
  priceAbove: '',
  priceBelow: '',
  price: '',
  noCallback: false,
}

/** Filters tucked into the "more filters" panel; counted so the toggle can show how many are on. */
export function advancedCount(f: TransactionFilterState) {
  return [f.gameId, f.paymentMethodId, f.priceAbove, f.priceBelow, f.price, f.noCallback].filter(Boolean).length
}

export function hasAnyFilter(f: TransactionFilterState) {
  return !!(f.search.trim() || f.status || f.range?.from || advancedCount(f))
}

/** Calendar days → the UTC wall times the backend compares against. */
export function rangeToQuery(range: DateRange | undefined) {
  if (!range?.from) return { startDate: undefined, endDate: undefined }
  return {
    startDate: wibDayBoundaryAsUtc(range.from, 'start'),
    endDate: wibDayBoundaryAsUtc(range.to ?? range.from, 'end'),
  }
}

export function toListQuery(f: TransactionFilterState, page: number, limit: number, cursor?: string): TransactionListFilters {
  return {
    page,
    limit,
    search: f.search.trim(),
    status: f.status || undefined,
    gameId: f.gameId || undefined,
    paymentMethodId: f.paymentMethodId || undefined,
    priceAbove: f.priceAbove || undefined,
    priceBelow: f.priceBelow || undefined,
    price: f.price || undefined,
    noCallback: f.noCallback || undefined,
    cursor,
    ...rangeToQuery(f.range),
  }
}

/*
 * The page keeps its filters in the URL, so a reload, Back and a shared link all show the same list.
 * Defaults stay out of it: an unfiltered first page is plain `/transactions`.
 */
const PARAM = {
  search: TRANSACTION_SEARCH_PARAM,
  status: 'status',
  from: 'from',
  to: 'to',
  gameId: 'game',
  paymentMethodId: 'method',
  priceAbove: 'min',
  priceBelow: 'max',
  price: 'amount',
  noCallback: 'no_callback',
  page: 'page',
} as const

/** Every URL param the filters own; anything else in the URL (e.g. `?action=export`) is left alone. */
const FILTER_PARAMS = Object.values(PARAM).filter((name) => name !== PARAM.page)

const amountParam = (value: string | null) => (value && /^\d+$/.test(value) ? value : '')

export function filtersFromParams(params: URLSearchParams): TransactionFilterState {
  const status = params.get(PARAM.status) ?? ''
  const from = fromDay(params.get(PARAM.from))
  return {
    search: params.get(PARAM.search) ?? '',
    status: (PAYMENT_STATUSES as string[]).includes(status) ? status : '',
    range: from ? { from, to: fromDay(params.get(PARAM.to)) } : undefined,
    gameId: params.get(PARAM.gameId)?.trim() ?? '',
    paymentMethodId: params.get(PARAM.paymentMethodId)?.trim() ?? '',
    priceAbove: amountParam(params.get(PARAM.priceAbove)),
    priceBelow: amountParam(params.get(PARAM.priceBelow)),
    price: amountParam(params.get(PARAM.price)),
    noCallback: ['1', 'true'].includes(params.get(PARAM.noCallback) ?? ''),
  }
}

export function pageFromParams(params: URLSearchParams) {
  return Math.max(1, Math.floor(Number(params.get(PARAM.page))) || 1)
}

/** The filters as URL params, defaults left out; `page` only past the first. */
export function filtersToParams(f: TransactionFilterState, page = 1) {
  const out = new URLSearchParams()
  const set = (name: string, value: string | undefined) => {
    if (value) out.set(name, value)
  }
  set(PARAM.search, f.search)
  set(PARAM.status, f.status)
  set(PARAM.from, f.range?.from && toDay(f.range.from))
  set(PARAM.to, f.range?.from && f.range.to && toDay(f.range.to))
  set(PARAM.gameId, f.gameId)
  set(PARAM.paymentMethodId, f.paymentMethodId)
  set(PARAM.priceAbove, f.priceAbove)
  set(PARAM.priceBelow, f.priceBelow)
  set(PARAM.price, f.price)
  set(PARAM.noCallback, f.noCallback ? '1' : undefined)
  if (page > 1) out.set(PARAM.page, String(page))
  return out
}

/** `prev` with its filter params replaced by these; params the filters don't own are kept. */
export function withFilterParams(prev: URLSearchParams, f: TransactionFilterState, page = 1) {
  const next = new URLSearchParams(prev)
  for (const name of [...FILTER_PARAMS, PARAM.page]) next.delete(name)
  for (const [name, value] of filtersToParams(f, page)) next.set(name, value)
  return next
}

/** The filter part of a URL query, without the page: what a saved view stores. */
export function filterQuery(params: URLSearchParams) {
  return filtersToParams(filtersFromParams(params)).toString()
}

function escapeRegExp(value: string) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

/**
 * The search text without one term: each of its tokens is deleted once, as a whole word (exact case
 * first, then any case), and the spaces left behind are tidied. Tokens no longer in the text are skipped.
 */
export function removeSearchTokens(text: string, tokens: string[]) {
  let out = text
  for (const token of tokens) {
    if (!token.trim()) continue
    const pattern = `(^|\\s)${escapeRegExp(token)}(?=\\s|$)`
    const exact = new RegExp(pattern)
    out = exact.test(out) ? out.replace(exact, '$1') : out.replace(new RegExp(pattern, 'i'), '$1')
  }
  return out.replace(/\s+/g, ' ').trim()
}
