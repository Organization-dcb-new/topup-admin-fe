import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Loader2 } from 'lucide-react'

import { hudEyebrowClass, hudPrimaryButtonClass } from '@/components/Auth/hud-styles'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog'
import { useSetShowGames } from '@/hooks/useShow'
import { cn } from '@/lib/utils'
import type { Show } from '@/types/show'
import { useRetained } from '@/hooks/useRetained'
import { ShowGamePicker } from './ShowGamePicker'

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
          <ShowGamesEditor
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

interface ShowGamesEditorProps {
  show: Show
  shows: Show[]
  pending: boolean
  onCancel: () => void
  onSave: (gameIds: string[]) => void
}

function ShowGamesEditor({ show, shows, pending, onCancel, onSave }: ShowGamesEditorProps) {
  const { t } = useTranslation('common')
  const [selected, setSelected] = useState(() => new Set(show.games?.map((g) => g.id) ?? []))
  const original = new Set(show.games?.map((g) => g.id) ?? [])
  const unchanged = selected.size === original.size && [...selected].every((id) => original.has(id))

  return (
    <>
      <div className='shrink-0 space-y-1 px-6 pt-6 sm:px-7 sm:pt-7'>
        <p className={hudEyebrowClass}>{t('showPage.games.eyebrow')}</p>
        <DialogTitle className='font-display text-2xl font-bold leading-tight tracking-tight text-slate-900'>
          {t('showPage.games.title', { name: show.name })}
        </DialogTitle>
        <DialogDescription className='text-sm leading-relaxed text-slate-500'>
          {t('showPage.games.description')}
        </DialogDescription>
      </div>

      <ShowGamePicker
        lineup={show.games ?? []}
        selected={selected}
        onSelectedChange={setSelected}
        shows={shows}
        showId={show.id}
        controlsClassName='shrink-0 space-y-4 px-6 pb-4 pt-4 sm:px-7'
        listClassName='min-h-40 flex-1 overflow-y-auto border-y border-slate-100 px-3 py-2 sm:px-4'
      />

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
