import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Check, Gamepad2, Loader2, Search } from 'lucide-react'

import { hudEyebrowClass, hudInputClass, hudPrimaryButtonClass } from '@/components/Auth/hud-styles'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { useDebounce } from '@/hooks/useDebounce'
import { GAME_NAMES_PAGE_SIZE, useGameNamesPages, type GameNames } from '@/hooks/useGame'
import { useSetShowGames } from '@/hooks/useShow'
import { formatNumber } from '@/lib/format'
import { cn } from '@/lib/utils'
import type { Show } from '@/types/show'
import { useRetained } from '@/hooks/useRetained'

interface ShowGamesDialogProps {
  show: Show | null
  /** Every show, to say which others a game is already in. */
  shows: Show[]
  onOpenChange: (open: boolean) => void
}

export function ShowGamesDialog({ show, shows, onOpenChange }: ShowGamesDialogProps) {
  // Keep showing the last target while the dialog animates closed.
  const shown = useRetained(show)
  const setGames = useSetShowGames(() => onOpenChange(false))

  return (
    <Dialog open={!!show} onOpenChange={(next) => !setGames.isPending && onOpenChange(next)}>
      <DialogContent
        showCloseButton={false}
        className='flex max-h-[calc(100dvh-2rem)] flex-col gap-0 overflow-hidden rounded-xl border-slate-200 bg-white p-0 shadow-2xl sm:max-w-lg'
      >
        <div className='h-1 shrink-0 bg-linear-to-r from-brand-purple to-brand-cyan' aria-hidden />
        {shown && (
          <ShowGamesPicker
            key={shown.id}
            show={shown}
            shows={shows}
            pending={setGames.isPending}
            onCancel={() => onOpenChange(false)}
            onSave={(gameIds) => setGames.mutate({ showId: shown.id, gameIds })}
          />
        )}
      </DialogContent>
    </Dialog>
  )
}

interface ShowGamesPickerProps {
  show: Show
  shows: Show[]
  pending: boolean
  onCancel: () => void
  onSave: (gameIds: string[]) => void
}

function ShowGamesPicker({ show, shows, pending, onCancel, onSave }: ShowGamesPickerProps) {
  const { t } = useTranslation('common')
  const [selected, setSelected] = useState(() => new Set(show.games?.map((g) => g.id) ?? []))
  const [search, setSearch] = useState('')
  const query = useDebounce(search.trim(), 300)
  // Without a search the list holds only this show's games. The catalogue (1000+ games in production) is
  // fetched from the server a page at a time, and only for a search or after "show all".
  const [showAll, setShowAll] = useState(false)
  const browsing = query !== '' || showAll
  const pages = useGameNamesPages(query, browsing)
  // The saved line-up, then every game ticked in this dialog. Unticking keeps the row, so nothing vanishes
  // under the cursor, and a game picked from a search is still listed once the search is cleared.
  const [pinned, setPinned] = useState<GameNames[]>(() => (show.games ?? []).map(({ id, name }) => ({ id, name })))

  // A game can be in any number of shows; saving here leaves its other shows alone.
  const otherShowsByGame = useMemo(() => {
    const others = new Map<string, string[]>()
    for (const s of shows) {
      if (s.id === show.id) continue
      for (const g of s.games ?? []) others.set(g.id, [...(others.get(g.id) ?? []), s.name])
    }
    return others
  }, [shows, show.id])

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

  const original = new Set(show.games?.map((g) => g.id) ?? [])
  const unchanged = selected.size === original.size && [...selected].every((id) => original.has(id))

  const toggle = (game: GameNames) => {
    setSelected((prev) => {
      const next = new Set(prev)
      if (next.has(game.id)) next.delete(game.id)
      else next.add(game.id)
      return next
    })
    setPinned((prev) => (prev.some((g) => g.id === game.id) ? prev : [...prev, game]))
  }

  return (
    <>
      <div className='shrink-0 space-y-4 p-6 pb-4 sm:p-7 sm:pb-4'>
        <div className='space-y-1'>
          <p className={hudEyebrowClass}>{t('showPage.games.eyebrow')}</p>
          <DialogTitle className='font-display text-2xl font-bold leading-tight tracking-tight text-slate-900'>
            {t('showPage.games.title', { name: show.name })}
          </DialogTitle>
          <DialogDescription className='text-sm leading-relaxed text-slate-500'>
            {t('showPage.games.description')}
          </DialogDescription>
        </div>
        <div className='group relative'>
          <span className='pointer-events-none absolute inset-y-0 left-0 flex w-11 items-center justify-center text-slate-400 group-focus-within:text-brand-purple'>
            <Search className='size-4' aria-hidden />
          </span>
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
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
            <button type='button' onClick={() => setSelected(new Set())} className='font-medium text-slate-500 hover:text-rose-600'>
              {t('showPage.games.clear')}
            </button>
          )}
        </div>
      </div>

      <div className='min-h-40 flex-1 overflow-y-auto border-y border-slate-100 px-3 py-2 sm:px-4'>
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

      <div className='shrink-0 space-y-3 p-6 pt-4 sm:p-7 sm:pt-4'>
        <div className='flex flex-col-reverse gap-3 sm:flex-row sm:items-center sm:justify-between'>
          <button
            type='button'
            onClick={onCancel}
            disabled={pending}
            className='inline-flex h-10 items-center justify-center rounded-md px-3 text-sm font-medium text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-purple/40 disabled:opacity-50'
          >
            {t('showPage.games.cancel')}
          </button>
          <button
            type='button'
            onClick={() => onSave([...selected])}
            disabled={unchanged || pending}
            className={cn(hudPrimaryButtonClass, 'justify-center disabled:pointer-events-none sm:min-w-52')}
          >
            <span className='pointer-events-none absolute inset-y-0 right-0 w-1.5 bg-brand-cyan' aria-hidden />
            {pending && <Loader2 className='size-4 animate-spin' aria-hidden />}
            {pending ? t('showPage.games.saving') : t('showPage.games.save')}
          </button>
        </div>
      </div>
    </>
  )
}
