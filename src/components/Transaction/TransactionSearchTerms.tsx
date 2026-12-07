import { useTranslation } from 'react-i18next'
import { CornerDownLeft, Info, X } from 'lucide-react'

import { cn } from '@/lib/utils'
import type { SearchTerm } from '@/types/transaction'
import { termLabel, termTitle } from './transaction-search'

interface TransactionSearchTermsProps {
  /** `meta.search.terms`; older backends don't send them and nothing shows. */
  terms: SearchTerm[] | undefined
  onRemove: (term: SearchTerm) => void
  /** The terms belong to the previous search while the next one loads. */
  stale?: boolean
  /** Exactly one transaction matched on a unique identifier: say that Enter opens it. */
  jumpReady?: boolean
  className?: string
}

/** What the backend understood in the search box, one removable chip per term. */
export function TransactionSearchTerms({ terms, onRemove, stale, jumpReady, className }: TransactionSearchTermsProps) {
  const { t, i18n } = useTranslation('common')
  const chips = (terms ?? []).filter((term) => term.type !== 'incomplete')
  const incomplete = (terms ?? []).filter((term) => term.type === 'incomplete')
  if (chips.length === 0 && incomplete.length === 0 && !jumpReady) return null
  const language = i18n.resolvedLanguage ?? 'en'

  return (
    <div className={cn('space-y-1.5 transition-opacity duration-300', stale && 'opacity-60', className)}>
      {(chips.length > 0 || jumpReady) && (
        <ul className='flex flex-wrap items-center gap-1.5' aria-label={t('transactionSearch.termsLabel')}>
          {chips.map((term, index) => {
            const label = termLabel(term, t, language)
            return (
              <li
                key={`${term.type}-${term.value}-${index}`}
                title={termTitle(term, t)}
                className='inline-flex max-w-full items-center gap-1 bg-brand-purple/10 py-0.5 pl-2 pr-0.5 text-xs font-medium text-brand-purple hud-clip-sm animate-in fade-in duration-200'
              >
                <span className='truncate'>{label}</span>
                <button
                  type='button'
                  onClick={() => onRemove(term)}
                  aria-label={t('transactionSearch.removeTerm', { label })}
                  title={t('transactionSearch.removeTerm', { label })}
                  className='grid size-5 shrink-0 place-items-center rounded-sm text-brand-purple/70 transition-colors hover:bg-brand-purple/15 hover:text-brand-purple focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-purple/40'
                >
                  <X className='size-3' aria-hidden />
                </button>
              </li>
            )
          })}
          {jumpReady && (
            <li className='inline-flex items-center gap-1.5 px-1 text-[11px] text-slate-500'>
              <CornerDownLeft className='size-3' aria-hidden />
              {t('transactionSearch.jumpHint')}
            </li>
          )}
        </ul>
      )}
      {incomplete.map((term, index) => (
        <p key={`${term.value}-${index}`} className='flex items-start gap-1.5 text-xs leading-relaxed text-amber-700'>
          <Info className='mt-px size-3.5 shrink-0' aria-hidden />
          {term.value === 'email' ? t('transactionSearch.incomplete.email') : t('transactionSearch.incomplete.other')}
        </p>
      ))}
    </div>
  )
}
