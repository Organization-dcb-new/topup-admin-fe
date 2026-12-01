import { keepPreviousData, useQuery } from '@tanstack/react-query'

import { api } from '@/api/axios'
import { PERM } from '@/constants/permissions'
import { useDebounce } from '@/hooks/useDebounce'
import { gameSearchParam } from '@/hooks/useGame'
import { usePermissions } from '@/hooks/usePermissions'
import type { Customer, CustomerListResponse } from '@/types/customer'
import type { Game, GamesResponse } from '@/types/game'
import type { Payment, PaymentResponse } from '@/types/transaction'

/** Shorter terms match too much to be useful, and every keystroke would cost a request. */
export const GLOBAL_SEARCH_MIN_LENGTH = 3

/** The palette shows a handful per kind; "see all" opens the full list. */
const RESULT_LIMIT = 5

export type GlobalSearchKind = 'transactions' | 'customers' | 'games'

export interface GlobalSearchSource<T> {
  /** The admin may search this kind at all (holds its view permission). */
  allowed: boolean
  results: T[]
  loading: boolean
  error: boolean
}

function useSource<T>(
  kind: GlobalSearchKind,
  term: string,
  allowed: boolean,
  fetchResults: (term: string) => Promise<T[]>
): GlobalSearchSource<T> {
  const enabled = allowed && term.length >= GLOBAL_SEARCH_MIN_LENGTH
  const query = useQuery({
    queryKey: ['global-search', kind, term],
    queryFn: () => fetchResults(term),
    enabled,
    // The last term's results stay up while the next term loads, instead of blinking out.
    placeholderData: keepPreviousData,
    // Typing back and forth over the same word shouldn't ask again.
    staleTime: 30_000,
    retry: false,
  })
  return {
    allowed,
    results: enabled ? (query.data ?? []) : [],
    loading: enabled && query.isFetching,
    error: enabled && query.isError,
  }
}

/**
 * Finds transactions, customers and games for the command palette with the list endpoints'
 * own search. Only kinds the admin may view are asked, so a missing permission never answers 403.
 */
export function useGlobalSearch(input: string) {
  const { can } = usePermissions()
  const typed = input.trim()
  const term = useDebounce(typed, 300)

  const transactions = useSource<Payment>('transactions', term, can(PERM.transactionView), async (search) => {
    const { data } = await api.get<PaymentResponse>('/transactions', {
      params: { page: 1, limit: RESULT_LIMIT, search },
    })
    return data.data ?? []
  })

  const customers = useSource<Customer>('customers', term, can(PERM.customerView), async (search) => {
    const { data } = await api.get<CustomerListResponse>('/customers', {
      params: { page: 1, limit: RESULT_LIMIT, search },
    })
    return data.data ?? []
  })

  const games = useSource<Game>('games', term, can(PERM.gameView), async (search) => {
    const { data } = await api.get<GamesResponse>('/games/pagination', {
      params: { page: 1, limit: RESULT_LIMIT, image: 'all', search: gameSearchParam(search) },
    })
    return data.data ?? []
  })

  return {
    /** The term the results belong to; lags the input while typing settles. */
    term,
    /** The input changed and its results aren't asked for yet. */
    settling: typed !== term && typed.length >= GLOBAL_SEARCH_MIN_LENGTH,
    transactions,
    customers,
    games,
  }
}
