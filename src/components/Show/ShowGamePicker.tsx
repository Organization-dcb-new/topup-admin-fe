import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Check, Gamepad2, Loader2, Search } from 'lucide-react'

import { hudInputClass } from '@/components/Auth/hud-styles'
import { Input } from '@/components/ui/input'
import { useDebounce } from '@/hooks/useDebounce'
import { GAME_NAMES_PAGE_SIZE, useGameNamesPages, type GameNames } from '@/hooks/useGame'
import { formatNumber } from '@/lib/format'
import { cn } from '@/lib/utils'
import type { Show } from '@/types/show'

interface ShowGamePickerProps {
  /** The games listed before any search: the show's saved line-up (none for a new show). */
  lineup: GameNames[]
  selected: Set<string>
  onSelectedChange: (next: Set<string>) => void
  /** Every show, to say which others a game is already in. */
  shows: Show[]
  /** The show being edited, left out of the "Also in" note. */
  showId?: string
  /** The search box and the selected count. */
  controlsClassName?: string
  /** The scrolling list of games. */
  listClassName?: string
}

/**
 * Ticks games for a show without loading the catalogue (1000+ games in production). Without a
 * search it lists only the line-up; a search or "show all" reads the server a page at a time.
 */
export function ShowGamePicker({
  lineup,
  selected,
  onSelectedChange,
  shows,
  showId,
  controlsClassName,
  listClassName,
}: ShowGamePickerProps) {
  const { t } = useTranslation('common')
  const [search, setSearch] = useState('')
  const query = useDebounce(search.trim(), 300)
  const [showAll, setShowAll] = useState(false)
  const browsing = query !== '' || showAll
  const pages = useGameNamesPages(query, browsing)
  // The line-up, then every game ticked here. Unticking keeps the row, so nothing vanishes under the
  // cursor, and a game picked from a search is still listed once the search is cleared.
  const [pinned, setPinned] = useState<GameNames[]>(() => lineup.map(({ id, name }) => ({ id, name })))

  // A game can be in any number of shows; saving one leaves its other shows alone.
  const otherShowsByGame = useMemo(() => {
    const others = new Map<string, string[]>()
    for (const s of shows) {
      if (s.id === showId) continue
      for (const g of s.games ?? []) others.set(g.id, [...(others.get(g.id) ?? []), s.name])
    }
    return others
  }, [shows, showId])

  // Pages are offsets, so a game added between two loads can come twice; keep its first row.
  const loaded = useMemo(() => {
    const byId = new Map<string, GameNames>()
    for (const page of pages.data?.pages ?? []) for (const g of page.names) if (!byId.has(g.id)) byId.set(g.id, g)
    return [...byId.values()]
  }, [pages.data])
  const total = pages.data?.pages.at(-1)?.total ?? 0
  const rows = browsing ? loaded : pinned
  const remaining = Math.max(total - loaded.length, 0)
  const firstLoad = browsing && pages.isPending
  const searching = search.trim() !== query || (pages.isFetching && !pages.isFetchingNextPage)

  const toggle = (game: GameNames) => {
    const next = new Set(selected)
    if (next.has(game.id)) next.delete(game.id)
    else next.add(game.id)
    onSelectedChange(next)
    setPinned((prev) => (prev.some((g) => g.id === game.id) ? prev : [...prev, game]))
  }

  return (
    <>
      <div className={controlsClassName}>
        <div className='group relative'>
          <span className='pointer-events-none absolute inset-y-0 left-0 flex w-11 items-center justify-center text-slate-400 group-focus-within:text-brand-purple'>
            <Search className='size-4' aria-hidden />
          </span>
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            // Inside the add-show form, Enter here would submit the form.
            onKeyDown={(e) => e.key === 'Enter' && e.preventDefault()}
            placeholder={t('showPage.games.searchPlaceholder')}
            aria-label={t('showPage.games.searchPlaceholder')}
            autoComplete='off'
            className={cn(hudInputClass, 'pl-11 pr-11')}
          />
          {searching && search.trim() !== '' && (
            <span className='pointer-events-none absolute inset-y-0 right-0 flex w-11 items-center justify-center text-slate-400'>
              <Loader2 className='size-4 animate-spin' aria-hidden />
            </span>
          )}
        </div>
        <div className='flex items-center justify-between text-xs text-slate-500'>
          <span>{t('showPage.games.selected', { count: selected.size })}</span>
          {selected.size > 0 && (
            <button type='button' onClick={() => onSelectedChange(new Set())} className='font-medium text-slate-500 hover:text-rose-600'>
              {t('showPage.games.clear')}
            </button>
          )}
        </div>
      </div>

      <div className={listClassName}>
        <ul aria-label={t('showPage.games.listLabel')}>
          {firstLoad && !pages.isError ? (
            <li className='flex items-center justify-center gap-2 py-10 text-sm text-slate-500'>
              <Loader2 className='size-4 animate-spin' aria-hidden />
              {t('showPage.games.loading')}
            </li>
          ) : browsing && pages.isError && !pages.data ? (
            <li className='flex flex-col items-center gap-2 py-10 text-center text-sm text-slate-500'>
              {t('showPage.games.loadError')}
              <button
                type='button'
                onClick={() => void pages.refetch()}
                className='font-medium text-brand-purple hover:underline'
              >
                {t('showPage.games.retry')}
              </button>
            </li>
          ) : rows.length === 0 ? (
            <li className='py-10 text-center text-sm text-slate-500'>
              {!browsing
                ? t('showPage.games.lineupEmpty')
                : query
                  ? t('showPage.games.noMatch')
                  : t('showPage.games.noGames')}
            </li>
          ) : (
            rows.map((game) => {
              const checked = selected.has(game.id)
              const others = otherShowsByGame.get(game.id)?.join(', ')
              return (
                <li key={game.id}>
                  <label
                    className={cn(
                      'relative flex cursor-pointer items-center gap-3 rounded-md px-3 py-2 transition-colors has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-brand-purple/40',
                      checked ? 'bg-brand-purple/[0.06]' : 'hover:bg-slate-50'
                    )}
                  >
                    {/* relative on the label keeps this absolutely placed input inside its row: focusing it
                        then scrolls the list, not the whole dialog. */}
                    <input type='checkbox' checked={checked} onChange={() => toggle(game)} className='sr-only' />
                    <span
                      className={cn(
                        'grid size-5 shrink-0 place-items-center rounded border transition-colors',
                        checked ? 'border-brand-purple bg-brand-purple text-white' : 'border-slate-300 bg-white'
                      )}
                      aria-hidden
                    >
                      {checked && <Check className='size-3.5' strokeWidth={3} />}
                    </span>
                    <Gamepad2 className={cn('size-4 shrink-0', checked ? 'text-brand-purple' : 'text-slate-300')} aria-hidden />
                    <span className='min-w-0 flex-1 truncate text-sm text-slate-800'>{game.name}</span>
                    {others && (
                      <span className='max-w-[45%] shrink-0 truncate text-[11px] text-slate-400' title={others}>
                        {t('showPage.games.alsoIn', { name: others })}
                      </span>
                    )}
                  </label>
                </li>
              )
            })
          )}
        </ul>

        {!browsing ? (
          <div className='pb-1 pt-2'>
            <button
              type='button'
              onClick={() => setShowAll(true)}
              className='w-full rounded-md border border-dashed border-slate-300 px-3 py-2.5 text-sm font-medium text-slate-600 transition-colors hover:border-brand-purple/50 hover:bg-brand-purple/[0.04] hover:text-brand-purple focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-purple/40'
            >
              {t('showPage.games.showAll')}
            </button>
          </div>
        ) : (
          !firstLoad && (
            <div className='flex flex-wrap items-center justify-between gap-x-3 gap-y-2 px-3 pb-1 pt-3 text-xs text-slate-500'>
              {rows.length > 0 && (
                <span>{t('showPage.games.showing', { shown: formatNumber(rows.length), total: formatNumber(total) })}</span>
              )}
              <div className='ml-auto flex items-center gap-3'>
                {showAll && !query && (
                  <button type='button' onClick={() => setShowAll(false)} className='font-medium text-slate-500 hover:text-slate-900'>
                    {t('showPage.games.showLineup')}
                  </button>
                )}
                {remaining > 0 && (
                  <button
                    type='button'
                    onClick={() => void pages.fetchNextPage()}
                    disabled={pages.isFetchingNextPage}
                    className='inline-flex items-center gap-1.5 rounded-md border border-slate-200 px-3 py-1.5 font-medium text-brand-purple transition-colors hover:border-brand-purple/40 hover:bg-brand-purple/[0.06] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-purple/40 disabled:opacity-60'
                  >
                    {pages.isFetchingNextPage && <Loader2 className='size-3.5 animate-spin' aria-hidden />}
                    {t('showPage.games.loadMore', { amount: formatNumber(Math.min(GAME_NAMES_PAGE_SIZE, remaining)) })}
                  </button>
                )}
              </div>
            </div>
          )
        )}
      </div>
    </>
  )
}
