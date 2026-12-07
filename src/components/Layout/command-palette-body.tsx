import { useState, type ElementType, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Command as CommandPrimitive, defaultFilter } from 'cmdk'
import { CornerDownLeft, Loader2 } from 'lucide-react'
import {
  PiArrowRightDuotone,
  PiMagnifyingGlassDuotone,
  PiPasswordDuotone,
  PiReceiptDuotone,
  PiSignOutDuotone,
  PiTranslateDuotone,
} from 'react-icons/pi'

import { GameThumb } from '@/components/Games/GameParts'
import { PaymentStatusChip } from '@/components/Transaction/TransactionParts'
import { formatChannel } from '@/components/Transaction/transaction-meta'
import { matchedByText } from '@/components/Transaction/transaction-search'
import { MENU_KEYWORDS, PAGE_ACTIONS } from '@/constants/command-palette'
import type { SidebarMenu, SidebarSection } from '@/constants/sidebar-menu'
import { GLOBAL_SEARCH_MIN_LENGTH, useGlobalSearch, type GlobalSearchSource } from '@/hooks/useGlobalSearch'
import { useLanguageSwitch } from '@/hooks/useLanguageSwitch'
import { usePermissions } from '@/hooks/usePermissions'
import { TRANSACTION_SEARCH_PARAM } from '@/hooks/useTransaction'
import { intentPath } from '@/hooks/useUrlIntent'
import i18n from '@/i18n'
import { SIDEBAR_I18N_KEY_BY_TEXT } from '@/i18n/sidebar-label-keys'
import { formatBackendDateTime } from '@/lib/backend-datetime'
import { formatCurrency } from '@/lib/format'
import { cn } from '@/lib/utils'
import type { Customer } from '@/types/customer'
import type { Game, GameStatus } from '@/types/game'
import type { Payment } from '@/types/transaction'
import { useSidebarCopy } from './sidebar-nav'

/**
 * cmdk's fuzzy score runs 0–1. Around 0.1 it is letters found out of order ("otp" in "stop"); a
 * real abbreviation like "kat prod" for "Kategori produk" scores well above.
 */
const MIN_SCORE = 0.12
/** In a several-word search every word must hit something clearly, not by a stray letter. */
const MIN_WORD_SCORE = 0.2
/** A hit on the name beats the same hit on a synonym. */
const KEYWORD_WEIGHT = 0.9

export type AccountDialog = 'password' | 'logout'

interface Entry {
  /** cmdk's id for the row; unique across the whole list. */
  value: string
  label: string
  /** Where it lives, e.g. the sidebar group. */
  trail?: string
  icon: ElementType
  /** What else finds it: names in the other language, its group, synonyms. */
  keywords: string[]
  run: () => void
}

interface DataRow {
  value: string
  to: string
  content: ReactNode
}

/** One kind of record the palette can find, e.g. transactions. */
interface DataKind {
  heading: string
  source: GlobalSearchSource<unknown>
  /** The full list, filtered by the same term. */
  seeAll: string
  rows: DataRow[]
}

const seeAllValue = (to: string) => `see-all:${to}`

interface MenuPage {
  path: string
  item: SidebarMenu
  group?: SidebarMenu
}

function menuPages(sections: SidebarSection[]): MenuPage[] {
  return sections.flatMap((section) =>
    section.menus.flatMap((menu): MenuPage[] => {
      if (menu.children?.length) {
        return menu.children.flatMap((child) => (child.path ? [{ path: child.path, item: child, group: menu }] : []))
      }
      return menu.path ? [{ path: menu.path, item: menu }] : []
    })
  )
}

/** A text in both languages, so an admin finds "Pesanan" by typing "orders" and the other way round. */
function bothLanguages(key: string) {
  return [i18n.getFixedT('en', 'common')(key), i18n.getFixedT('id', 'common')(key)]
}

/** Menu copy is fixed Indonesian; a label without an i18n key is the same in both. */
function menuNames(original: string) {
  const key = SIDEBAR_I18N_KEY_BY_TEXT[original]
  return key ? [original, ...bothLanguages(key)] : [original]
}

/**
 * Each text is scored on its own: run together, a long synonym list fuzzy-matches nearly anything
 * ("budi" in "tambah buat baru add new"). Several words may each hit a different text, so
 * "tambah admin" finds "Add user" through its page's synonyms.
 */
function matchScore(entry: Entry, search: string) {
  const best = (term: string) =>
    Math.max(defaultFilter(entry.label, term), ...entry.keywords.map((keyword) => defaultFilter(keyword, term) * KEYWORD_WEIGHT))
  const whole = best(search)
  const words = search.split(/\s+/)
  if (words.length < 2) return whole
  const perWord = words.map(best)
  if (perWord.some((score) => score < MIN_WORD_SCORE)) return whole
  return Math.max(whole, (perWord.reduce((sum, score) => sum + score, 0) / perWord.length) * KEYWORD_WEIGHT)
}

function rank(entries: Entry[], search: string) {
  return entries
    .map((entry) => ({ entry, score: matchScore(entry, search) }))
    .filter(({ score }) => score >= MIN_SCORE)
    .sort((a, b) => b.score - a.score)
    .map(({ entry }) => entry)
}

interface PaletteBodyProps {
  sections: SidebarSection[]
  /** Recently opened menu paths, newest first. */
  recent: string[]
  activePath: string | undefined
  onNavigate: (to: string) => void
  onAccountDialog: (dialog: AccountDialog) => void
  onClose: () => void
}

/** Mounted only while the palette is open, so every opening starts from an empty search. */
export function PaletteBody({ sections, recent, activePath, onNavigate, onAccountDialog, onClose }: PaletteBodyProps) {
  const { t } = useTranslation('common')
  const tr = useSidebarCopy()
  const { can } = usePermissions()
  const { active, changeLanguage } = useLanguageSwitch()
  const [query, setQuery] = useState('')
  const [selected, setSelected] = useState('')
  const typed = query.trim()
  const search = useGlobalSearch(query)

  const pages = menuPages(sections)
  const pageByPath = new Map(pages.map((page) => [page.path, page]))

  const pageEntry = ({ path, item, group }: MenuPage, valuePrefix = 'page'): Entry => ({
    value: `${valuePrefix}:${path}`,
    label: tr(item.label),
    trail: group ? tr(group.label) : undefined,
    icon: item.icon,
    keywords: [...menuNames(item.label), ...(group ? menuNames(group.label) : []), ...(MENU_KEYWORDS[path] ?? [])],
    run: () => onNavigate(path),
  })

  const pageEntries = pages.map((page) => pageEntry(page))

  const recentEntries = recent
    .filter((path) => path !== activePath)
    .flatMap((path) => {
      const page = pageByPath.get(path)
      return page ? [pageEntry(page, 'recent')] : []
    })
    .slice(0, 5)

  // `can` passes on any one code; an action needs all of its codes.
  const actionEntries: Entry[] = PAGE_ACTIONS.filter((action) => action.permissions.every((code) => can(code))).map((action) => {
    const page = pageByPath.get(action.page)
    const key = `commandPalette.actions.${action.labelKey}`
    return {
      value: `action:${action.id}`,
      label: t(key),
      trail: page ? tr(page.item.label) : undefined,
      icon: action.icon,
      keywords: [
        ...bothLanguages(key),
        ...action.keywords,
        ...(page ? menuNames(page.item.label) : []),
        ...(MENU_KEYWORDS[action.page] ?? []),
      ],
      run: () => onNavigate(action.to),
    }
  })

  const accountEntries: Entry[] = [
    {
      value: 'account:language',
      label: t('commandPalette.actions.switchLanguage'),
      icon: PiTranslateDuotone,
      keywords: [
        ...bothLanguages('commandPalette.actions.switchLanguage'),
        'bahasa',
        'language',
        'english',
        'inggris',
        'indonesia',
      ],
      run: () => {
        onClose()
        changeLanguage(active === 'en' ? 'id' : 'en')
      },
    },
    {
      value: 'account:password',
      label: t('commandPalette.actions.changePassword'),
      icon: PiPasswordDuotone,
      keywords: [...bothLanguages('commandPalette.actions.changePassword'), 'password', 'sandi', 'kata sandi'],
      run: () => onAccountDialog('password'),
    },
    {
      value: 'account:logout',
      label: t('commandPalette.actions.logout'),
      icon: PiSignOutDuotone,
      keywords: [...bothLanguages('commandPalette.actions.logout'), 'logout', 'keluar', 'sign out', 'log out'],
      run: () => onAccountDialog('logout'),
    },
  ]

  const searching = typed.length > 0
  const entryGroups = [
    { heading: t('commandPalette.groups.recent'), entries: searching ? [] : recentEntries },
    { heading: t('commandPalette.groups.pages'), entries: searching ? rank(pageEntries, typed) : pageEntries },
    { heading: t('commandPalette.groups.actions'), entries: searching ? rank(actionEntries, typed) : actionEntries },
    { heading: t('commandPalette.groups.account'), entries: searching ? rank(accountEntries, typed) : accountEntries },
  ].filter(({ entries }) => entries.length > 0)

  const kinds: DataKind[] = [
    {
      heading: tr('Transaksi'),
      source: search.transactions,
      seeAll: intentPath('/transactions', { [TRANSACTION_SEARCH_PARAM]: typed }),
      rows: search.transactions.results.map((payment) => ({
        value: `tx:${payment.id}`,
        to: `/transactions/${payment.id}`,
        content: <TransactionRow payment={payment} />,
      })),
    },
    {
      heading: tr('Pelanggan'),
      source: search.customers,
      seeAll: intentPath('/customers', { q: typed }),
      rows: search.customers.results.map((customer) => ({
        value: `customer:${customer.id}`,
        to: `/customers/${customer.id}`,
        content: <CustomerRow customer={customer} />,
      })),
    },
    {
      heading: tr('Game'),
      source: search.games,
      seeAll: intentPath('/games', { q: typed }),
      rows: search.games.results.map((game) => ({
        value: `game:${game.id}`,
        to: `/games/${game.id}`,
        content: <GameRow game={game} />,
      })),
    },
  ]
  const searchable = kinds.filter(({ source }) => source.allowed)
  const targets = searchable.map(({ heading }) => heading).join(', ')
  const dataReady = typed.length >= GLOBAL_SEARCH_MIN_LENGTH
  const dataGroups = dataReady ? searchable.filter(({ rows }) => rows.length > 0) : []
  const dataBusy = dataReady && (search.settling || searchable.some(({ source }) => source.loading))
  const failed = dataReady ? searchable.filter(({ source }) => source.error) : []
  const nothing = searching && !dataBusy && entryGroups.length + dataGroups.length === 0

  // Left alone, cmdk keeps pointing at a row that went away (the last search's results), and Enter
  // does nothing; the first row takes over instead.
  const values = [
    ...entryGroups.flatMap(({ entries }) => entries.map((entry) => entry.value)),
    ...dataGroups.flatMap(({ rows, seeAll }) => [...rows.map((row) => row.value), seeAllValue(seeAll)]),
  ]
  const current = values.includes(selected) ? selected : (values[0] ?? '')

  return (
    <CommandPrimitive
      shouldFilter={false}
      loop
      value={current}
      onValueChange={setSelected}
      label={t('commandPalette.title')}
      className='flex min-h-0 flex-col'
    >
      <div className='flex items-center gap-3 border-b border-slate-100 px-4'>
        <PiMagnifyingGlassDuotone className='size-5 shrink-0 text-brand-purple' aria-hidden />
        <CommandPrimitive.Input
          value={query}
          onValueChange={setQuery}
          placeholder={t(searchable.length ? 'commandPalette.placeholder' : 'commandPalette.placeholderMenusOnly')}
          className='h-14 min-w-0 flex-1 bg-transparent text-[15px] text-slate-900 outline-none placeholder:text-slate-400'
        />
        {dataBusy && <Loader2 className='size-4 shrink-0 animate-spin text-brand-purple' aria-hidden />}
        <button
          type='button'
          onClick={onClose}
          className='hidden shrink-0 rounded border border-slate-200 bg-slate-50 px-1.5 py-0.5 font-display text-[10px] font-semibold uppercase tracking-wider text-slate-500 transition-colors hover:text-slate-900 sm:block'
        >
          Esc
        </button>
      </div>

      <CommandPrimitive.List className='max-h-[min(60vh,30rem)] scroll-py-2 overflow-y-auto overscroll-contain p-2'>
        {entryGroups.map(({ heading, entries }) => (
          <PaletteGroup key={heading} heading={heading}>
            {entries.map((entry) => (
              <EntryItem key={entry.value} entry={entry} />
            ))}
          </PaletteGroup>
        ))}

        {dataGroups.map(({ heading, rows, seeAll }) => (
          <PaletteGroup key={heading} heading={heading}>
            {rows.map((row) => (
              <PaletteItem key={row.value} value={row.value} onSelect={() => onNavigate(row.to)}>
                {row.content}
              </PaletteItem>
            ))}
            <PaletteItem value={seeAllValue(seeAll)} onSelect={() => onNavigate(seeAll)}>
              <span className='grid size-8 shrink-0 place-items-center text-brand-purple' aria-hidden>
                <PiArrowRightDuotone className='size-4' />
              </span>
              <span className='min-w-0 flex-1 truncate text-[13px] font-medium text-brand-purple'>
                {t('commandPalette.seeAll', { page: heading })}
              </span>
            </PaletteItem>
          </PaletteGroup>
        ))}

        {dataBusy && dataGroups.length === 0 && (
          <StatusLine>
            <Loader2 className='size-3.5 animate-spin' aria-hidden />
            {t('commandPalette.searching', { targets })}
          </StatusLine>
        )}

        {failed.length > 0 && (
          <StatusLine className='text-rose-600'>
            {t('commandPalette.searchError', { targets: failed.map(({ heading }) => heading).join(', ') })}
          </StatusLine>
        )}

        {searching && !dataReady && searchable.length > 0 && (
          <StatusLine>
            {t('commandPalette.minChars', { count: GLOBAL_SEARCH_MIN_LENGTH, targets })}
          </StatusLine>
        )}

        {nothing && (
          <div className='px-4 py-10 text-center'>
            <p className='text-sm font-medium text-slate-700'>{t('commandPalette.empty', { query: typed })}</p>
            <p className='mt-1 text-xs text-slate-500'>
              {t(searchable.length ? 'commandPalette.emptyHint' : 'commandPalette.emptyHintMenusOnly')}
            </p>
          </div>
        )}
      </CommandPrimitive.List>

      <div className='hidden items-center gap-4 border-t border-slate-100 bg-slate-50/80 px-4 py-2.5 font-display text-[10px] font-semibold uppercase tracking-[0.15em] text-slate-400 sm:flex'>
        <span className='flex items-center gap-1.5'>
          <Kbd>↑</Kbd>
          <Kbd>↓</Kbd>
          {t('commandPalette.hints.navigate')}
        </span>
        <span className='flex items-center gap-1.5'>
          <Kbd>↵</Kbd>
          {t('commandPalette.hints.open')}
        </span>
        <span className='flex items-center gap-1.5'>
          <Kbd>Esc</Kbd>
          {t('commandPalette.hints.close')}
        </span>
      </div>
    </CommandPrimitive>
  )
}

function PaletteGroup({ heading, children }: { heading: string; children: ReactNode }) {
  return (
    <CommandPrimitive.Group
      heading={heading}
      className='[&_[cmdk-group-heading]]:px-2.5 [&_[cmdk-group-heading]]:pb-1.5 [&_[cmdk-group-heading]]:pt-3 [&_[cmdk-group-heading]]:font-display [&_[cmdk-group-heading]]:text-[10px] [&_[cmdk-group-heading]]:font-semibold [&_[cmdk-group-heading]]:uppercase [&_[cmdk-group-heading]]:tracking-[0.25em] [&_[cmdk-group-heading]]:text-slate-400'
    >
      {children}
    </CommandPrimitive.Group>
  )
}

function PaletteItem({ value, onSelect, children }: { value: string; onSelect: () => void; children: ReactNode }) {
  return (
    <CommandPrimitive.Item
      value={value}
      onSelect={onSelect}
      className={cn(
        'group/item relative flex cursor-pointer items-center gap-3 rounded-md px-2.5 py-2 text-sm text-slate-700 outline-none select-none',
        'before:absolute before:inset-y-2 before:left-0 before:w-[3px] before:bg-brand-cyan before:opacity-0 before:transition-opacity',
        'data-[selected=true]:bg-brand-purple/[0.06] data-[selected=true]:text-slate-900 data-[selected=true]:before:opacity-100'
      )}
    >
      {children}
      <CornerDownLeft
        className='hidden size-3.5 shrink-0 text-brand-purple sm:group-data-[selected=true]/item:block'
        aria-hidden
      />
    </CommandPrimitive.Item>
  )
}

function IconTile({ icon: Icon }: { icon: ElementType }) {
  return (
    <span className='grid size-8 shrink-0 place-items-center bg-slate-100 text-slate-500 hud-clip-sm transition-colors group-data-[selected=true]/item:bg-brand-purple group-data-[selected=true]/item:text-white'>
      <Icon className='size-[18px]' aria-hidden />
    </span>
  )
}

function EntryItem({ entry }: { entry: Entry }) {
  return (
    <PaletteItem value={entry.value} onSelect={entry.run}>
      <IconTile icon={entry.icon} />
      <span className='min-w-0 flex-1 truncate font-medium'>{entry.label}</span>
      {entry.trail && (
        <span className='hidden max-w-40 shrink-0 truncate font-display text-[10px] font-semibold uppercase tracking-[0.15em] text-slate-400 sm:block'>
          {entry.trail}
        </span>
      )}
    </PaletteItem>
  )
}

function TransactionRow({ payment }: { payment: Payment }) {
  const { t } = useTranslation('common')
  const matched = matchedByText(payment.matched_by, t)
  return (
    <>
      <IconTile icon={PiReceiptDuotone} />
      <span className='min-w-0 flex-1'>
        <span className='block truncate font-mono text-[13px] font-medium text-slate-900'>
          {payment.payment_number || payment.id}
        </span>
        <span className='block truncate text-xs text-slate-500'>
          {[
            formatCurrency(payment.amount),
            formatChannel(payment.payment_channel),
            formatBackendDateTime(payment.created_at, 'dd MMM yyyy, HH:mm'),
          ].join(' · ')}
        </span>
        {matched && (
          <span className='block truncate text-[11px] font-medium text-brand-purple'>
            {t('transactionSearch.matchedBy', { fields: matched })}
          </span>
        )}
      </span>
      <PaymentStatusChip status={payment.status} className='shrink-0' />
    </>
  )
}

function CustomerRow({ customer }: { customer: Customer }) {
  const { t } = useTranslation('common')
  return (
    <>
      <span className='grid size-8 shrink-0 place-items-center bg-linear-to-br from-brand-purple to-brand-cyan font-display text-xs font-bold uppercase text-white hud-clip-sm'>
        {(customer.name || customer.email || '?').charAt(0)}
      </span>
      <span className='min-w-0 flex-1'>
        <span className='block truncate font-medium text-slate-900'>{customer.name || customer.email}</span>
        {customer.name && <span className='block truncate text-xs text-slate-500'>{customer.email}</span>}
      </span>
      {!customer.is_active && (
        <span className='shrink-0 bg-slate-100 px-2 py-0.5 font-display text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-500 hud-clip-sm'>
          {t('commandPalette.inactive')}
        </span>
      )}
    </>
  )
}

function GameRow({ game }: { game: Game }) {
  return (
    <>
      <GameThumb src={game.thumbnail_url} className='size-8 shrink-0 hud-clip-sm' iconClassName='size-4' />
      <span className='min-w-0 flex-1'>
        <span className='block truncate font-medium text-slate-900'>{game.name}</span>
        <span className='block truncate text-xs text-slate-500'>{game.slug}</span>
      </span>
      <GameStatusTag status={game.status} />
    </>
  )
}

const GAME_STATUS_TAG: Record<GameStatus, string> = {
  ACTIVE: 'bg-emerald-50 text-emerald-700',
  MAINTENANCE: 'bg-amber-50 text-amber-700',
  HIDDEN: 'bg-slate-100 text-slate-500',
}

function GameStatusTag({ status }: { status: GameStatus }) {
  const { t } = useTranslation('common')
  return (
    <span
      className={cn(
        'shrink-0 px-2 py-0.5 font-display text-[10px] font-semibold uppercase tracking-[0.14em] hud-clip-sm',
        GAME_STATUS_TAG[status] ?? GAME_STATUS_TAG.HIDDEN
      )}
    >
      {t(`gamePage.status.${status}`, { defaultValue: status })}
    </span>
  )
}

function StatusLine({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <p className={cn('flex items-center gap-2 px-2.5 py-3 text-xs text-slate-500', className)} role='status'>
      {children}
    </p>
  )
}

function Kbd({ children }: { children: ReactNode }) {
  return (
    <kbd className='inline-grid min-w-5 place-items-center rounded border border-slate-200 bg-white px-1 py-px font-sans text-[10px] font-medium normal-case tracking-normal text-slate-500'>
      {children}
    </kbd>
  )
}
