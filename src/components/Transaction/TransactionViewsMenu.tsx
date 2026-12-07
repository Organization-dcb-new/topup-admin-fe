import { useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { Bookmark, BookmarkPlus, Check, ChevronDown, Trash2 } from 'lucide-react'

import { Input } from '@/components/ui/input'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { cn } from '@/lib/utils'
import { BUILT_IN_VIEWS, deleteView, readSavedViews, saveView, type SavedView } from './transaction-search'

interface TransactionViewsMenuProps {
  /** The list's filters as a URL query, without the page; '' when nothing is filtered. */
  currentQuery: string
  onApply: (query: string) => void
  className?: string
}

/** Ready-made and saved filter sets ("views"); saved ones live in this browser only. */
export function TransactionViewsMenu({ currentQuery, onApply, className }: TransactionViewsMenuProps) {
  const { t } = useTranslation('common')
  const [open, setOpen] = useState(false)
  const [saved, setSaved] = useState<SavedView[]>(readSavedViews)
  const [name, setName] = useState('')

  const apply = (query: string) => {
    onApply(query)
    setOpen(false)
  }

  const save = (e: FormEvent) => {
    e.preventDefault()
    if (!name.trim() || !currentQuery) return
    setSaved(saveView(name, currentQuery))
    setName('')
  }

  const row = (key: string, label: string, query: string, onDelete?: () => void) => {
    const current = query === currentQuery
    return (
      <li key={key} className='group/view flex items-center gap-1'>
        <button
          type='button'
          onClick={() => apply(query)}
          className={cn(
            'flex min-w-0 flex-1 items-center justify-between gap-2 rounded px-2.5 py-1.5 text-left text-sm transition-colors',
            current ? 'bg-brand-purple/10 font-medium text-brand-purple' : 'text-slate-700 hover:bg-slate-50'
          )}
        >
          <span className='truncate'>{label}</span>
          {current && <Check className='size-3.5 shrink-0' aria-hidden />}
        </button>
        {onDelete && (
          <button
            type='button'
            onClick={onDelete}
            aria-label={t('transactionSearch.views.delete', { name: label })}
            title={t('transactionSearch.views.delete', { name: label })}
            className='grid size-7 shrink-0 place-items-center rounded text-slate-400 transition-colors hover:bg-rose-50 hover:text-rose-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-400/40'
          >
            <Trash2 className='size-3.5' aria-hidden />
          </button>
        )}
      </li>
    )
  }

  return (
    <Popover
      open={open}
      onOpenChange={(next) => {
        setOpen(next)
        // Another tab may have saved or deleted views meanwhile.
        if (next) setSaved(readSavedViews())
      }}
    >
      <PopoverTrigger asChild>
        <button
          type='button'
          className={cn(
            'inline-flex h-10 items-center justify-center gap-2 rounded-md border border-slate-200 bg-white px-3 font-display text-[11px] font-semibold uppercase tracking-[0.12em] text-slate-600 transition-colors hover:border-slate-300 hover:text-brand-purple focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-purple/40',
            className
          )}
        >
          <Bookmark className='size-3.5' aria-hidden />
          {t('transactionSearch.views.button')}
          <ChevronDown className={cn('size-3.5 text-slate-400 transition-transform', open && 'rotate-180')} aria-hidden />
        </button>
      </PopoverTrigger>
      <PopoverContent align='end' className='w-80 overflow-hidden rounded-md p-0'>
        <div className='max-h-80 overflow-y-auto p-1'>
          <p className='px-2.5 pb-1 pt-2 font-display text-[10px] font-semibold uppercase tracking-[0.2em] text-slate-400'>
            {t('transactionSearch.views.builtIn')}
          </p>
          <ul>{BUILT_IN_VIEWS.map((view) => row(view.id, t(`transactionSearch.views.${view.id}`), view.query))}</ul>

          <p className='px-2.5 pb-1 pt-3 font-display text-[10px] font-semibold uppercase tracking-[0.2em] text-slate-400'>
            {t('transactionSearch.views.saved')}
          </p>
          {saved.length > 0 ? (
            <ul>{saved.map((view) => row(`saved:${view.name}`, view.name, view.query, () => setSaved(deleteView(view.name))))}</ul>
          ) : (
            <p className='px-2.5 pb-2 text-xs text-slate-500'>{t('transactionSearch.views.noneSaved')}</p>
          )}
        </div>

        <form noValidate onSubmit={save} className='space-y-2 border-t border-slate-100 bg-slate-50/80 p-3'>
          <label htmlFor='transaction-view-name' className='block text-xs font-medium text-slate-700'>
            {t('transactionSearch.views.saveCurrent')}
          </label>
          <div className='flex gap-2'>
            <Input
              id='transaction-view-name'
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder={t('transactionSearch.views.namePlaceholder')}
              maxLength={60}
              disabled={!currentQuery}
              className='h-9 bg-white text-sm'
            />
            <button
              type='submit'
              disabled={!currentQuery || !name.trim()}
              className='inline-flex h-9 shrink-0 items-center gap-1.5 rounded-md bg-brand-purple px-3 text-xs font-semibold text-white transition-opacity hover:opacity-90 disabled:opacity-40'
            >
              <BookmarkPlus className='size-3.5' aria-hidden />
              {t('transactionSearch.views.save')}
            </button>
          </div>
          {!currentQuery && <p className='text-[11px] leading-relaxed text-slate-500'>{t('transactionSearch.views.nothingToSave')}</p>}
        </form>
      </PopoverContent>
    </Popover>
  )
}
