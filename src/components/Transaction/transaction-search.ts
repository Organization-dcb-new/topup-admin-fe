import { format } from 'date-fns'
import { enUS, id as idLocale } from 'date-fns/locale'
import type { TFunction } from 'i18next'

import { fromDay } from '@/components/Cashflow/cashflow-meta'
import { formatCurrency } from '@/lib/format'
import type { SearchTerm } from '@/types/transaction'
import { EMPTY_FILTERS, filtersToParams } from './transaction-filters'

/** A column the search matched on, e.g. `email` → "Buyer email"; unknown keys read as they come. */
export function matchLabel(key: string, t: TFunction) {
  return t(`transactionSearch.match.${key}`, { defaultValue: key })
}

/** "Buyer email · Player ID" for a row's `matched_by`; '' when there is nothing to say. */
export function matchedByText(keys: string[] | undefined, t: TFunction) {
  if (!keys?.length) return ''
  return [...new Set(keys)].map((key) => matchLabel(key, t)).join(' · ')
}

const AMOUNT_OPS: Record<string, string> = { '>=': '≥', '<=': '≤', '>': '>', '<': '<' }

function dayLabel(day: string, language: string) {
  const date = fromDay(day)
  return date ? format(date, 'd MMM yyyy', { locale: language.startsWith('id') ? idLocale : enUS }) : day
}

/** The readable chip text for one understood search term, e.g. "Status: Paid" or "Amount ≥ Rp 50,000". */
export function termLabel(term: SearchTerm, t: TFunction, language: string) {
  const value = term.value ?? ''
  switch (term.type) {
    case 'identifier': {
      const fields = (term.kinds ?? []).map((kind) => matchLabel(kind, t))
      const field =
        fields.length === 0
          ? t('transactionSearch.term.identifier')
          : fields.length <= 2
            ? fields.join(' / ')
            : `${fields.slice(0, 2).join(' / ')} / …`
      return `${field}: ${value}`
    }
    case 'status':
      return t('transactionSearch.term.status', { value: t(`paymentStatus.${value}`, { defaultValue: value }) })
    case 'order_status':
      return value === 'FULFILMENT_FAILED'
        ? t('transactionSearch.term.notDelivered')
        : t('transactionSearch.term.orderStatus', {
            value: t(`transactionDetailPage.orderStatus.${value}`, { defaultValue: value }),
          })
    case 'method':
      return t('transactionSearch.term.method', { value })
    case 'date': {
      if (term.name && term.name !== 'range') {
        const named = t(`transactionSearch.dateName.${term.name}`, { defaultValue: '' })
        if (named) return t('transactionSearch.term.date', { value: named })
      }
      const [start, end] = value.split('..')
      const days = !end || start === end ? dayLabel(start, language) : `${dayLabel(start, language)} – ${dayLabel(end, language)}`
      return t('transactionSearch.term.date', { value: days })
    }
    case 'amount': {
      const amount = Number(value)
      const shown = Number.isFinite(amount) ? formatCurrency(amount) : value
      const op = term.op && AMOUNT_OPS[term.op]
      return op ? t('transactionSearch.term.amountCompare', { op, value: shown }) : t('transactionSearch.term.amount', { value: shown })
    }
    case 'no_callback':
      return t('transactionSearch.term.noCallback')
    case 'text':
      return t('transactionSearch.term.text', { value })
    default:
      return value || term.tokens?.join(' ') || term.type
  }
}

/** The full list of columns an identifier was tried on, for a chip's tooltip. */
export function termTitle(term: SearchTerm, t: TFunction) {
  if (term.type !== 'identifier' || !term.kinds?.length) return undefined
  return term.kinds.map((kind) => matchLabel(kind, t)).join(', ')
}

/**
 * Where `fragment` sits in `text`, ignoring case and dashes, so "k7q9x2" is found in "PG-261207-K7Q9X2MD".
 * Returns [start, end) in `text`, or null when it isn't there.
 */
export function findFragment(text: string, fragment: string): [number, number] | null {
  const needle = fragment.replace(/-/g, '').toLowerCase()
  if (!needle) return null
  const positions: number[] = []
  let haystack = ''
  for (let i = 0; i < text.length; i++) {
    if (text[i] === '-') continue
    positions.push(i)
    haystack += text[i].toLowerCase()
  }
  const at = haystack.indexOf(needle)
  if (at < 0) return null
  return [positions[at], positions[at + needle.length - 1] + 1]
}

/*
 * Recent searches and saved views live in this browser only (localStorage). Storage can be full or
 * switched off (private windows); then these features just stay empty.
 */

const RECENT_KEY = 'pg_admin_tx_recent_searches'
const RECENT_MAX = 8
const VIEWS_KEY = 'pg_admin_tx_views'
const VIEWS_MAX = 20

function readList<T>(key: string, valid: (item: unknown) => item is T): T[] {
  try {
    const stored: unknown = JSON.parse(localStorage.getItem(key) ?? '[]')
    return Array.isArray(stored) ? stored.filter(valid) : []
  } catch {
    return []
  }
}

function writeList(key: string, list: unknown[]) {
  try {
    localStorage.setItem(key, JSON.stringify(list))
  } catch {
    /* ignore */
  }
}

const isString = (item: unknown): item is string => typeof item === 'string'

/** Searches the admin ran here, newest first. */
export function readRecentSearches() {
  return readList(RECENT_KEY, isString).slice(0, RECENT_MAX)
}

/**
 * A search that holds a buyer's data: an email, or a long run of digits (a phone number, player ID,
 * RRN). These are looked up once and are personal data, so they never go into this browser's
 * history; searches of words and filters ("gagal hari ini", "mobile legends") do.
 */
const PERSONAL_SEARCH = /@|\d[\d\s.-]{5,}\d/

/** Puts a search at the top of the recent list; one-letter searches aren't worth keeping. */
export function rememberSearch(text: string) {
  const search = text.trim().replace(/\s+/g, ' ')
  if (search.length < 2 || PERSONAL_SEARCH.test(search)) return
  const rest = readRecentSearches().filter((item) => item.toLowerCase() !== search.toLowerCase())
  writeList(RECENT_KEY, [search, ...rest].slice(0, RECENT_MAX))
}

export function clearRecentSearches() {
  writeList(RECENT_KEY, [])
}

/** A view the admin saved: a name and the list's filter query (`search=…&status=…`), without the page. */
export interface SavedView {
  name: string
  query: string
}

const isSavedView = (item: unknown): item is SavedView =>
  !!item && typeof (item as SavedView).name === 'string' && typeof (item as SavedView).query === 'string'

export function readSavedViews() {
  return readList(VIEWS_KEY, isSavedView)
}

/** Saves under `name`, replacing a view of the same name; returns the new list. */
export function saveView(name: string, query: string) {
  const trimmed = name.trim()
  const rest = readSavedViews().filter((view) => view.name.toLowerCase() !== trimmed.toLowerCase())
  const next = [{ name: trimmed, query }, ...rest].slice(0, VIEWS_MAX)
  writeList(VIEWS_KEY, next)
  return next
}

export function deleteView(name: string) {
  const next = readSavedViews().filter((view) => view.name !== name)
  writeList(VIEWS_KEY, next)
  return next
}

/** Views every admin has; the searches rely on words the backend's search understands. */
export const BUILT_IN_VIEWS = [
  { id: 'notDelivered', query: filtersToParams({ ...EMPTY_FILTERS, search: 'belum terkirim' }).toString() },
  { id: 'failedToday', query: filtersToParams({ ...EMPTY_FILTERS, search: 'gagal hari ini' }).toString() },
  { id: 'noCallback', query: filtersToParams({ ...EMPTY_FILTERS, noCallback: true }).toString() },
] as const
