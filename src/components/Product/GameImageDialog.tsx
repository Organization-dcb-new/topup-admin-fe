import { useId, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Check, ImagePlus, Loader2, Package, RefreshCw, Search } from 'lucide-react'

import { FieldMessage } from '@/components/Auth/AuthPanel'
import { hudEyebrowClass, hudInputClass, hudLabelClass, hudPrimaryButtonClass } from '@/components/Auth/hud-styles'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog'
import { ImageDownloadButton } from '@/components/ui/image-download-button'
import { ImageDropzone } from '@/components/ui/image-dropzone'
import { Input } from '@/components/ui/input'
import { Segmented } from '@/components/ui/segmented'
import type { GameNames } from '@/hooks/useGame'
import { useChangeProductImageByGame, useProductsByGame } from '@/hooks/useProduct'
import { cn } from '@/lib/utils'
import type { ChangeProductImageByGamePayload, ProductListing } from '@/types/product'
import { GamePicker } from './GamePicker'
import { useRetained } from '@/hooks/useRetained'

export interface GameImageTarget {
  /** Preselected game, e.g. when opened from a product row. */
  game?: { id: string; name: string }
  /** Opened from this product's row: starts on "pick products" with it ticked. */
  productId?: string
}

interface GameImageDialogProps {
  target: GameImageTarget | null
  onOpenChange: (open: boolean) => void
  games: GameNames[]
  /** Without the game list (no game.view), only the preselected game can be used. */
  canPickGame: boolean
}

export function GameImageDialog({ target, onOpenChange, games, canPickGame }: GameImageDialogProps) {
  // Keep showing the last target while the dialog animates closed.
  const shown = useRetained(target)
  const change = useChangeProductImageByGame(() => onOpenChange(false))

  return (
    <Dialog open={!!target} onOpenChange={(next) => !change.isPending && onOpenChange(next)}>
      <DialogContent
        showCloseButton={false}
        className='max-h-[calc(100dvh-2rem)] gap-0 overflow-y-auto rounded-xl border-slate-200 bg-white p-0 shadow-2xl sm:max-w-lg'
      >
        <div className='h-1 bg-linear-to-r from-brand-purple to-brand-cyan' aria-hidden />
        {shown && (
          <GameImageForm
            key={`${shown.game?.id ?? 'new'}:${shown.productId ?? ''}`}
            initialGame={shown.game}
            initialProductId={shown.productId}
            games={games}
            canPickGame={canPickGame}
            pending={change.isPending}
            onCancel={() => onOpenChange(false)}
            onSave={(payload) => change.mutate(payload)}
          />
        )}
      </DialogContent>
    </Dialog>
  )
}

type Scope = 'all' | 'pick'

interface GameImageFormProps {
  initialGame?: { id: string; name: string }
  initialProductId?: string
  games: GameNames[]
  canPickGame: boolean
  pending: boolean
  onCancel: () => void
  onSave: (payload: ChangeProductImageByGamePayload) => void
}

function GameImageForm({ initialGame, initialProductId, games, canPickGame, pending, onCancel, onSave }: GameImageFormProps) {
  const { t } = useTranslation('common')
  const ids = useId()
  const [gameId, setGameId] = useState(initialGame?.id ?? '')
  const [scope, setScope] = useState<Scope>(initialProductId ? 'pick' : 'all')
  const [picked, setPicked] = useState<Set<string>>(() => new Set(initialProductId ? [initialProductId] : []))
  const [image, setImage] = useState('')
  const [uploading, setUploading] = useState(false)
  const [submitted, setSubmitted] = useState(false)
  const productsQuery = useProductsByGame(gameId, !!gameId)
  const products = useMemo(() => productsQuery.data ?? [], [productsQuery.data])
  const gameName = games.find((g) => g.id === gameId)?.name ?? initialGame?.name

  // Only products still listed under this game count; a stale tick never reaches the request.
  const pickedIds = products.filter((p) => picked.has(p.id)).map((p) => p.id)
  const targets = scope === 'all' ? products : products.filter((p) => picked.has(p.id))
  const current = currentImageOf(targets)

  const submit = () => {
    setSubmitted(true)
    if (!gameId || !image || uploading) return
    // A tick from the product row only counts once the list is in.
    if (scope === 'pick' && (productsQuery.isLoading || pickedIds.length === 0)) return
    onSave(scope === 'pick' ? { game_id: gameId, image, product_ids: pickedIds } : { game_id: gameId, image })
  }

  return (
    <form
      noValidate
      onSubmit={(e) => {
        e.preventDefault()
        submit()
      }}
      className='space-y-6 p-6 sm:p-7'
    >
      <div className='flex items-start gap-4'>
        <span className='grid size-12 shrink-0 place-items-center bg-linear-to-br from-brand-purple to-brand-cyan text-white hud-clip-sm'>
          <ImagePlus className='size-5' aria-hidden />
        </span>
        <div className='min-w-0 space-y-1'>
          <p className={hudEyebrowClass}>{t('productsPage.gameImage.eyebrow')}</p>
          <DialogTitle className='font-display text-2xl font-bold leading-tight tracking-tight text-slate-900'>
            {t('productsPage.gameImage.title')}
          </DialogTitle>
          <DialogDescription className='text-sm leading-relaxed text-slate-500'>{t('productsPage.gameImage.description')}</DialogDescription>
        </div>
      </div>

      <div className='space-y-2'>
        <label htmlFor={`${ids}-game`} className={hudLabelClass}>{t('productsPage.gameImage.game')}</label>
        {canPickGame ? (
          <GamePicker
            id={`${ids}-game`}
            games={games}
            value={gameId}
            by='id'
            onChange={(game) => {
              const next = game?.id ?? ''
              if (next !== gameId) setPicked(new Set())
              setGameId(next)
            }}
            placeholder={t('productsPage.gameImage.gamePlaceholder')}
            invalid={submitted && !gameId}
          />
        ) : (
          <p id={`${ids}-game`} className='flex h-10 items-center rounded-md border border-slate-200 bg-slate-50 px-3 text-sm font-medium text-slate-700'>
            {gameName ?? '—'}
          </p>
        )}
        {submitted && !gameId && <FieldMessage tone='error'>{t('productsPage.gameImage.errors.game')}</FieldMessage>}
      </div>

      {gameId && (
        <div className='space-y-3'>
          <div className='flex flex-wrap items-center justify-between gap-2'>
            <p className={hudLabelClass}>{t('productsPage.gameImage.scope')}</p>
            <Segmented
              value={scope}
              onChange={setScope}
              label={t('productsPage.gameImage.scope')}
              options={[
                { value: 'all', label: t('productsPage.gameImage.scopeOptions.all') },
                { value: 'pick', label: t('productsPage.gameImage.scopeOptions.pick') },
              ]}
            />
          </div>
          {scope === 'pick' ? (
            <ProductChecklist
              products={products}
              initiallyPicked={initialProductId}
              picked={picked}
              onPickedChange={setPicked}
              loading={productsQuery.isLoading}
              error={productsQuery.isError}
              refetching={productsQuery.isFetching}
              onRetry={() => void productsQuery.refetch()}
              invalid={submitted && !productsQuery.isLoading && pickedIds.length === 0}
            />
          ) : (
            <p className='text-xs text-slate-500'>
              {productsQuery.isLoading
                ? t('productsPage.gameImage.counting')
                : t('productsPage.gameImage.affects', { count: products.length })}
            </p>
          )}
        </div>
      )}

      <div className='grid gap-5 sm:grid-cols-[minmax(0,1fr)_9rem]'>
        <div className='space-y-2'>
          <p id={`${ids}-image`} className={hudLabelClass}>{t('productsPage.gameImage.image')}</p>
          <ImageDropzone
            value={image}
            downloadName={gameName}
            onChange={setImage}
            onUploadingChange={setUploading}
            aspectClassName='aspect-square'
            fit='contain'
            labelledBy={`${ids}-image`}
            hint={t('imageDropzone.hints.icon')}
            error={submitted && !image ? t('productsPage.gameImage.errors.image') : undefined}
          />
        </div>
        <div className='space-y-2'>
          <p className={hudLabelClass}>{t('productsPage.gameImage.current')}</p>
          <div className='relative grid aspect-square place-items-center overflow-hidden rounded-lg border border-dashed border-slate-200 bg-slate-50'>
            {current.kind === 'one' && current.url ? (
              <>
                <img src={current.url} alt='' className='size-full object-contain p-3' />
                <ImageDownloadButton url={current.url} name={gameName} variant='overlay' className='absolute right-2 top-2' />
              </>
            ) : (
              <span className='px-3 text-center text-xs text-slate-400'>
                {!gameId
                  ? t('productsPage.gameImage.pickFirst')
                  : current.kind === 'mixed'
                    ? t('productsPage.gameImage.mixed')
                    : current.kind === 'none' && scope === 'pick'
                      ? t('productsPage.gameImage.pickProductsFirst')
                      : t('productsPage.gameImage.noCurrent')}
              </span>
            )}
          </div>
        </div>
      </div>

      <div className='flex flex-col-reverse gap-3 border-t border-slate-100 pt-5 sm:flex-row sm:items-center sm:justify-between'>
        <button
          type='button'
          onClick={onCancel}
          disabled={pending}
          className='inline-flex h-10 items-center justify-center rounded-md px-3 text-sm font-medium text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-purple/40 disabled:opacity-50'
        >
          {t('productsPage.gameImage.cancel')}
        </button>
        <button type='submit' disabled={pending || uploading} className={cn(hudPrimaryButtonClass, 'justify-center sm:min-w-52')}>
          <span className='pointer-events-none absolute inset-y-0 right-0 w-1.5 bg-brand-cyan' aria-hidden />
          {pending && <Loader2 className='size-4 animate-spin' aria-hidden />}
          {pending ? t('productsPage.gameImage.saving') : t('productsPage.gameImage.save')}
        </button>
      </div>
    </form>
  )
}

type CurrentImage = { kind: 'none' } | { kind: 'one'; url: string } | { kind: 'mixed' }

/** What the targeted products show now: nothing targeted, one shared image (maybe none), or a mix. */
function currentImageOf(products: ProductListing[]): CurrentImage {
  if (products.length === 0) return { kind: 'none' }
  const urls = new Set(products.map((p) => p.image?.trim() ?? ''))
  return urls.size === 1 ? { kind: 'one', url: [...urls][0] } : { kind: 'mixed' }
}

interface ProductChecklistProps {
  products: ProductListing[]
  /** The product the dialog was opened for; listed first so it isn't buried in a long list. */
  initiallyPicked?: string
  picked: Set<string>
  onPickedChange: (next: Set<string>) => void
  loading: boolean
  error: boolean
  refetching: boolean
  onRetry: () => void
  invalid: boolean
}

function ProductChecklist({ products, initiallyPicked, picked, onPickedChange, loading, error, refetching, onRetry, invalid }: ProductChecklistProps) {
  const { t } = useTranslation('common')
  const [search, setSearch] = useState('')

  // Sorted by where the dialog started, not by live ticks, so rows never jump under the cursor.
  const rows = useMemo(() => {
    if (!initiallyPicked) return products
    const first = products.filter((p) => p.id === initiallyPicked)
    return [...first, ...products.filter((p) => p.id !== initiallyPicked)]
  }, [products, initiallyPicked])

  const query = search.trim().toLowerCase()
  const visible = query ? rows.filter((p) => p.name.toLowerCase().includes(query)) : rows
  const count = rows.filter((p) => picked.has(p.id)).length
  const allVisiblePicked = visible.length > 0 && visible.every((p) => picked.has(p.id))

  const toggle = (id: string) => {
    const next = new Set(picked)
    if (next.has(id)) next.delete(id)
    else next.add(id)
    onPickedChange(next)
  }
  const pickVisible = () => {
    const next = new Set(picked)
    for (const p of visible) next.add(p.id)
    onPickedChange(next)
  }

  return (
    <div className='space-y-2'>
      {rows.length > 6 && (
        <div className='group relative'>
          <span className='pointer-events-none absolute inset-y-0 left-0 flex w-11 items-center justify-center text-slate-400 group-focus-within:text-brand-purple'>
            <Search className='size-4' aria-hidden />
          </span>
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={t('productsPage.gameImage.searchPlaceholder')}
            aria-label={t('productsPage.gameImage.searchPlaceholder')}
            autoComplete='off'
            className={cn(hudInputClass, 'pl-11')}
          />
        </div>
      )}
      <div className='flex items-center justify-between gap-3 text-xs text-slate-500'>
        <span>{t('productsPage.gameImage.selected', { count })}</span>
        <div className='flex items-center gap-3'>
          {!allVisiblePicked && visible.length > 0 && (
            <button type='button' onClick={pickVisible} className='font-medium hover:text-brand-purple'>
              {query ? t('productsPage.gameImage.selectShown') : t('productsPage.gameImage.selectAll')}
            </button>
          )}
          {count > 0 && (
            <button type='button' onClick={() => onPickedChange(new Set())} className='font-medium hover:text-rose-600'>
              {t('productsPage.gameImage.clear')}
            </button>
          )}
        </div>
      </div>

      <ul
        className={cn(
          'max-h-64 overflow-y-auto rounded-lg border px-1.5 py-1.5',
          invalid ? 'border-rose-300' : 'border-slate-200'
        )}
        aria-label={t('productsPage.gameImage.listLabel')}
      >
        {loading ? (
          <li className='flex items-center justify-center gap-2 py-8 text-sm text-slate-500'>
            <Loader2 className='size-4 animate-spin' aria-hidden />
            {t('productsPage.gameImage.loading')}
          </li>
        ) : error ? (
          <li className='space-y-3 py-8 text-center'>
            <p className='text-sm text-rose-600'>{t('productsPage.gameImage.loadError')}</p>
            <button
              type='button'
              onClick={onRetry}
              disabled={refetching}
              className='inline-flex h-8 items-center gap-1.5 rounded-md border border-slate-200 bg-white px-3 text-xs font-medium text-slate-600 hover:text-brand-purple disabled:opacity-60'
            >
              <RefreshCw className={cn('size-3.5', refetching && 'animate-spin')} aria-hidden />
              {t('productsPage.gameImage.retry')}
            </button>
          </li>
        ) : visible.length === 0 ? (
          <li className='py-8 text-center text-sm text-slate-500'>
            {rows.length ? t('productsPage.gameImage.noMatch') : t('productsPage.gameImage.empty')}
          </li>
        ) : (
          visible.map((p) => {
            const checked = picked.has(p.id)
            const src = p.image?.trim()
            return (
              <li key={p.id}>
                <label
                  className={cn(
                    'relative flex cursor-pointer items-center gap-3 rounded-md px-2.5 py-1.5 transition-colors has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-brand-purple/40',
                    checked ? 'bg-brand-purple/[0.06]' : 'hover:bg-slate-50'
                  )}
                >
                  {/* relative on the label keeps this absolutely placed input inside its row: focusing it
                      then scrolls the list, not the whole dialog. */}
                  <input type='checkbox' checked={checked} onChange={() => toggle(p.id)} className='sr-only' />
                  <span
                    className={cn(
                      'grid size-5 shrink-0 place-items-center rounded border transition-colors',
                      checked ? 'border-brand-purple bg-brand-purple text-white' : 'border-slate-300 bg-white'
                    )}
                    aria-hidden
                  >
                    {checked && <Check className='size-3.5' strokeWidth={3} />}
                  </span>
                  <span className='grid size-8 shrink-0 place-items-center overflow-hidden rounded border border-slate-200 bg-slate-50'>
                    {src ? (
                      <img src={src} alt='' loading='lazy' className='size-full object-contain' />
                    ) : (
                      <Package className='size-3.5 text-slate-300' aria-hidden />
                    )}
                  </span>
                  <span className='min-w-0 flex-1 truncate text-sm text-slate-800'>{p.name}</span>
                </label>
              </li>
            )
          })
        )}
      </ul>
      {invalid ? (
        <FieldMessage tone='error'>{t('productsPage.gameImage.errors.products')}</FieldMessage>
      ) : (
        count > 0 && <p className='text-xs text-slate-500'>{t('productsPage.gameImage.affectsPicked', { count })}</p>
      )}
    </div>
  )
}
