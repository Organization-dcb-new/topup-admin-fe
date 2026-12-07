import { useId, useRef, useState, type KeyboardEvent, type Ref } from 'react'
import { useTranslation } from 'react-i18next'
import { History, Search } from 'lucide-react'

import { hudInputClass } from '@/components/Auth/hud-styles'
import { Input } from '@/components/ui/input'
import { Popover, PopoverAnchor, PopoverContent } from '@/components/ui/popover'
import { cn } from '@/lib/utils'
import { clearRecentSearches, readRecentSearches } from './transaction-search'

interface TransactionSearchBoxProps {
  value: string
  onChange: (text: string) => void
  /** Enter, when no recent search is picked. */
  onSubmit: () => void
  inputRef?: Ref<HTMLInputElement>
}

/**
 * The list's one search box. While it is empty and focused it offers the admin's recent searches
 * (arrow keys and Enter pick one) and a short guide to what it understands. The panel opens in a
 * portal: the filter bar's clipped corners would cut it off.
 */
export function TransactionSearchBox({ value, onChange, onSubmit, inputRef }: TransactionSearchBoxProps) {
  const { t } = useTranslation('common')
  const ids = useId()
  const anchorRef = useRef<HTMLDivElement>(null)
  const [open, setOpen] = useState(false)
  const [recent, setRecent] = useState<string[]>([])
  const [active, setActive] = useState(-1)
  const showPanel = open && !value.trim()
  const activeId = showPanel && active >= 0 && active < recent.length ? `${ids}-recent-${active}` : undefined

  const pick = (text: string) => {
    onChange(text)
    setActive(-1)
  }

  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (showPanel && recent.length > 0 && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) {
      e.preventDefault()
      const last = recent.length - 1
      const down = e.key === 'ArrowDown'
      setActive((current) => (down ? (current >= last ? 0 : current + 1) : current <= 0 ? last : current - 1))
      return
    }
    if (e.key === 'Escape' && showPanel) {
      setOpen(false)
      return
    }
    if (e.key === 'Enter') {
      e.preventDefault()
      if (activeId) pick(recent[active])
      else onSubmit()
    }
  }

  return (
    <Popover open={showPanel} onOpenChange={(next) => !next && setOpen(false)}>
      <PopoverAnchor asChild>
        <div ref={anchorRef} className='group relative'>
          <span className='pointer-events-none absolute inset-y-0 left-0 flex w-10 items-center justify-center text-slate-400 group-focus-within:text-brand-purple'>
            <Search className='size-4' aria-hidden />
          </span>
          <Input
            ref={inputRef}
            value={value}
            onChange={(e) => {
              onChange(e.target.value)
              setActive(-1)
              setOpen(true)
            }}
            onFocus={() => {
              setRecent(readRecentSearches())
              setActive(-1)
              setOpen(true)
            }}
            onBlur={() => setOpen(false)}
            onKeyDown={onKeyDown}
            role='combobox'
            aria-expanded={showPanel}
            aria-controls={showPanel ? `${ids}-panel` : undefined}
            aria-autocomplete='list'
            aria-activedescendant={activeId}
            placeholder={t('transactionPage.filters.searchPlaceholder')}
            aria-label={t('transactionPage.filters.searchPlaceholder')}
            title={t('transactionPage.filters.searchHint')}
            autoComplete='off'
            spellCheck={false}
            className={cn(hudInputClass, 'h-10 bg-white pl-10 text-sm')}
          />
        </div>
      </PopoverAnchor>

      <PopoverContent
        id={`${ids}-panel`}
        align='start'
        // Focus stays in the box; clicks inside the panel must not blur it either, or it closes before they land.
        onOpenAutoFocus={(e) => e.preventDefault()}
        onCloseAutoFocus={(e) => e.preventDefault()}
        onInteractOutside={(e) => {
          if (anchorRef.current?.contains(e.target as Node)) e.preventDefault()
        }}
        onMouseDown={(e) => e.preventDefault()}
        className='w-(--radix-popover-trigger-width) min-w-64 overflow-hidden rounded-md border-slate-200 p-0 shadow-lg'
      >
        {recent.length > 0 && (
          <div className='border-b border-slate-100 p-1'>
            <div className='flex items-center justify-between px-2.5 pb-1 pt-1.5'>
              <span className='font-display text-[10px] font-semibold uppercase tracking-[0.2em] text-slate-400'>
                {t('transactionSearch.recent.title')}
              </span>
              <button
                type='button'
                tabIndex={-1}
                onClick={() => {
                  clearRecentSearches()
                  setRecent([])
                  setActive(-1)
                }}
                className='rounded px-1.5 py-0.5 text-[11px] font-medium text-slate-400 transition-colors hover:bg-rose-50 hover:text-rose-600'
              >
                {t('transactionSearch.recent.clear')}
              </button>
            </div>
            <ul role='listbox' aria-label={t('transactionSearch.recent.title')}>
              {recent.map((text, index) => (
                <li key={text} id={`${ids}-recent-${index}`} role='option' aria-selected={index === active}>
                  <button
                    type='button'
                    tabIndex={-1}
                    onClick={() => pick(text)}
                    className={cn(
                      'flex w-full items-center gap-2.5 rounded px-2.5 py-1.5 text-left text-sm transition-colors',
                      index === active ? 'bg-brand-purple/10 text-brand-purple' : 'text-slate-700 hover:bg-slate-50'
                    )}
                  >
                    <History className='size-3.5 shrink-0 text-slate-400' aria-hidden />
                    <span className='min-w-0 flex-1 truncate'>{text}</span>
                  </button>
                </li>
              ))}
            </ul>
          </div>
        )}
        <p className='px-3.5 py-2.5 text-xs leading-relaxed text-slate-500'>{t('transactionPage.filters.searchHint')}</p>
      </PopoverContent>
    </Popover>
  )
}
