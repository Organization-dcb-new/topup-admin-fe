import { api } from '@/api/axios'
import type { OrderItemListResponse, OrderSort } from '@/types/order-item'
import { keepPreviousData, useQuery, useQueryClient } from '@tanstack/react-query'

export const orderItemsQueryKey = ['order-items'] as const

async function fetchOrderItems(page: number, limit: number, search: string, signal?: AbortSignal): Promise<OrderItemListResponse> {
  const { data } = await api.get('/orders/order-item', { params: { page, limit, ...(search && { search }) }, signal })
  return data
}

function newestFirst(res: OrderItemListResponse): OrderItemListResponse {
  return { ...res, data: [...(res.data ?? [])].reverse() }
}

/**
 * Order items, newest first by default. The API only returns them oldest first, so "newest" reads
 * the pages from the end (a one-row request learns the total) and reverses each page. `search` uses
 * the transaction list's search language; the backend matches an item through its order's payment.
 */
export function useGetOrderItems(page: number, limit: number, sort: OrderSort, search = '') {
  const queryClient = useQueryClient()
  const newest = sort === 'newest'

  const total = useQuery({
    queryKey: [...orderItemsQueryKey, 'total', search],
    queryFn: async ({ signal }) => (await fetchOrderItems(1, 1, search, signal)).meta?.total_data ?? 0,
    enabled: newest,
    staleTime: 30_000,
    // The last search's total stays up while the next one loads, so the list dims instead of blinking out.
    placeholderData: keepPreviousData,
    // The /orders group allows 30 requests a minute; don't spend them on retries.
    retry: 1,
  })
  const newestPages = total.data !== undefined ? Math.max(1, Math.ceil(total.data / limit)) : undefined
  // A page counted from the end needs this search's own total; the previous one would ask for the wrong page.
  const totalReady = newestPages !== undefined && !total.isPlaceholderData
  const apiPage = newest ? (totalReady ? Math.max(1, newestPages - page + 1) : undefined) : page

  const list = useQuery({
    queryKey: [...orderItemsQueryKey, 'page', apiPage, limit, search],
    queryFn: ({ signal }) => fetchOrderItems(apiPage ?? 1, limit, search, signal),
    enabled: apiPage !== undefined,
    // Keep the current page on screen while the next one loads.
    placeholderData: keepPreviousData,
    select: newest ? newestFirst : undefined,
    retry: 1,
  })

  return {
    rows: list.data?.data ?? [],
    total: newest ? total.data : list.data?.meta?.total_data,
    totalPages: newest ? newestPages : list.data?.meta?.total_page,
    /** How the backend read the search; older backends do not send it. */
    terms: list.data?.meta?.search?.terms,
    isLoading: (newest && total.isLoading) || list.isLoading,
    isError: total.isError || list.isError,
    isFetching: total.isFetching || list.isFetching,
    isPlaceholderData: list.isPlaceholderData,
    refetch: () => queryClient.invalidateQueries({ queryKey: orderItemsQueryKey }),
  }
}
