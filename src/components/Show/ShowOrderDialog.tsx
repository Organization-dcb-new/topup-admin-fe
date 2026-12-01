import { useMemo, useRef, useState, type DragEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { ChevronDown, ChevronUp, GripVertical, Loader2, type LucideIcon } from 'lucide-react'

import { hudEyebrowClass, hudPrimaryButtonClass } from '@/components/Auth/hud-styles'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog'
import { cn } from '@/lib/utils'

/** One row to order: a show, or a game in a show. */
export type OrderItem = {
  id: string
  name: string
  image?: string
  /** Small grey text after the name, e.g. "Tersembunyi". */
  note?: string
  /** Not seen on the storefront right now; drawn faded. */
  muted?: boolean
}

interface ShowOrderDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  eyebrow: string
  title: string
  description: string
  /** In their current order. */
  items: OrderItem[]
  /** Drawn when an item has no image. */
  icon: LucideIcon
  pending: boolean
  onSave: (ids: string[]) => void
}

/** Orders a list by dragging rows, or with the up and down buttons (keyboard and touch). */
export function ShowOrderDialog({ open, onOpenChange, items, pending, ...rest }: ShowOrderDialogProps) {
  // Each opening starts from the order as it is now; closing keeps the rows as they were left
  // while the dialog animates out.
  const [session, setSession] = useState(0)
  const [wasOpen, setWasOpen] = useState(open)
  if (open !== wasOpen) {
    setWasOpen(open)
    if (open) setSession((n) => n + 1)
  }
  return (
    <Dialog open={open} onOpenChange={(next) => !pending && onOpenChange(next)}>
      <DialogContent
        showCloseButton={false}
        className='flex max-h-[calc(100dvh-2rem)] flex-col gap-0 overflow-hidden rounded-xl border-slate-200 bg-white p-0 shadow-2xl sm:max-w-lg'
      >
        <div className='h-1 shrink-0 bg-linear-to-r from-brand-purple to-brand-cyan' aria-hidden />
        <OrderList
          key={session}
          items={items}
          pending={pending}
          onCancel={() => onOpenChange(false)}
          {...rest}
        />
      </DialogContent>
    </Dialog>
  )
}

type OrderListProps = Omit<ShowOrderDialogProps, 'open' | 'onOpenChange'> & { onCancel: () => void }

function OrderList({ eyebrow, title, description, items, icon: Icon, pending, onCancel, onSave }: OrderListProps) {
  const { t } = useTranslation('common')
  const initial = useMemo(() => items.map((item) => item.id), [items])
  const [order, setOrder] = useState(initial)
  const [dragging, setDragging] = useState<string | null>(null)
  const [announcement, setAnnouncement] = useState('')
  const listRef = useRef<HTMLUListElement>(null)

  const byId = useMemo(() => new Map(items.map((item) => [item.id, item])), [items])
  const rows = order.map((id) => byId.get(id)).filter((item): item is OrderItem => !!item)
  const unchanged = order.length === initial.length && order.every((id, i) => id === initial[i])

  const moveTo = (id: string, to: number) =>
    setOrder((prev) => {
      const from = prev.indexOf(id)
      if (from < 0 || to < 0 || to >= prev.length || from === to) return prev
      const next = [...prev]
      next.splice(from, 1)
      next.splice(to, 0, id)
      return next
    })

  // The button moves with its row; React re-inserts the row, which drops focus, so put it back. At
  // the top or bottom that button is disabled, so the other one takes focus.
  const step = (id: string, delta: -1 | 1) => {
    const to = order.indexOf(id) + delta
    if (to < 0 || to >= order.length) return
    moveTo(id, to)
    setAnnouncement(t('showPage.order.moved', { name: byId.get(id)?.name ?? '', position: to + 1 }))
    const atEdge = to === 0 || to === order.length - 1
    const dir = atEdge ? (delta < 0 ? 'down' : 'up') : delta < 0 ? 'up' : 'down'
    requestAnimationFrame(() =>
      listRef.current?.querySelector<HTMLButtonElement>(`[data-move="${id}:${dir}"]`)?.focus()
    )
  }

  const onDragStart = (e: DragEvent, id: string) => {
    setDragging(id)
    e.dataTransfer.effectAllowed = 'move'
    // Firefox starts a drag only with data set.
    e.dataTransfer.setData('text/plain', id)
  }
  // Rows move while dragging, so the list always shows where the row will land.
  const onDragOver = (e: DragEvent, overId: string) => {
    if (!dragging) return
    e.preventDefault()
    e.dataTransfer.dropEffect = 'move'
    if (overId !== dragging) moveTo(dragging, order.indexOf(overId))
  }

  return (
    <>
      <div className='shrink-0 space-y-1 p-6 pb-4 sm:p-7 sm:pb-4'>
        <p className={hudEyebrowClass}>{eyebrow}</p>
        <DialogTitle className='font-display text-2xl font-bold leading-tight tracking-tight text-slate-900'>{title}</DialogTitle>
        <DialogDescription className='text-sm leading-relaxed text-slate-500'>{description}</DialogDescription>
      </div>

      <ul
        ref={listRef}
        className='min-h-40 flex-1 space-y-1 overflow-y-auto border-y border-slate-100 px-3 py-2 sm:px-4'
        aria-label={title}
      >
        {rows.map((item, index) => (
          <OrderRow
            key={item.id}
            item={item}
            index={index}
            last={index === rows.length - 1}
            icon={Icon}
            dragging={dragging === item.id}
            disabled={pending}
            onStep={(delta) => step(item.id, delta)}
            onDragStart={(e) => onDragStart(e, item.id)}
            onDragOver={(e) => onDragOver(e, item.id)}
            onDragEnd={() => setDragging(null)}
          />
        ))}
      </ul>
      <p className='sr-only' aria-live='polite'>
        {announcement}
      </p>

      <div className='flex shrink-0 flex-col-reverse gap-3 p-6 pt-4 sm:flex-row sm:items-center sm:justify-between sm:p-7 sm:pt-4'>
        <button
          type='button'
          onClick={onCancel}
          disabled={pending}
          className='inline-flex h-10 items-center justify-center rounded-md px-3 text-sm font-medium text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-purple/40 disabled:opacity-50'
        >
          {t('showPage.order.cancel')}
        </button>
        <button
          type='button'
          onClick={() => onSave(order)}
          disabled={unchanged || pending}
          className={cn(hudPrimaryButtonClass, 'justify-center disabled:pointer-events-none sm:min-w-52')}
        >
          <span className='pointer-events-none absolute inset-y-0 right-0 w-1.5 bg-brand-cyan' aria-hidden />
          {pending && <Loader2 className='size-4 animate-spin' aria-hidden />}
          {pending ? t('showPage.order.saving') : t('showPage.order.save')}
        </button>
      </div>
    </>
  )
}

interface OrderRowProps {
  item: OrderItem
  index: number
  last: boolean
  icon: LucideIcon
  dragging: boolean
  disabled: boolean
  onStep: (delta: -1 | 1) => void
  onDragStart: (e: DragEvent) => void
  onDragOver: (e: DragEvent) => void
  onDragEnd: () => void
}

const stepButtonClass =
  'grid size-8 place-items-center rounded-md text-slate-400 transition-colors hover:bg-brand-purple/10 hover:text-brand-purple focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-purple/40 disabled:pointer-events-none disabled:opacity-30'

function OrderRow({ item, index, last, icon: Icon, dragging, disabled, onStep, onDragStart, onDragOver, onDragEnd }: OrderRowProps) {
  const { t } = useTranslation('common')
  const [imageFailed, setImageFailed] = useState(false)

  return (
    <li
      draggable={!disabled}
      onDragStart={onDragStart}
      onDragOver={onDragOver}
      onDrop={(e) => e.preventDefault()}
      onDragEnd={onDragEnd}
      className={cn(
        'flex items-center gap-3 rounded-md border px-2 py-2 transition-colors',
        dragging ? 'border-brand-purple/40 bg-brand-purple/[0.06] opacity-60' : 'border-transparent hover:bg-slate-50',
        !disabled && 'cursor-grab active:cursor-grabbing'
      )}
    >
      <GripVertical className='size-4 shrink-0 text-slate-300' aria-hidden />
      <span className='w-6 shrink-0 text-right font-mono text-xs tabular-nums text-slate-400'>{index + 1}</span>
      <span className='grid size-9 shrink-0 place-items-center overflow-hidden rounded-md bg-slate-50 ring-1 ring-inset ring-slate-200'>
        {item.image && !imageFailed ? (
          <img src={item.image} alt='' draggable={false} className='size-full object-cover' onError={() => setImageFailed(true)} />
        ) : (
          <Icon className='size-4 text-slate-300' aria-hidden />
        )}
      </span>
      <span className='min-w-0 flex-1'>
        <span className={cn('block truncate text-sm font-medium', item.muted ? 'text-slate-400' : 'text-slate-800')}>{item.name}</span>
        {item.note && <span className='block truncate text-[11px] text-slate-400'>{item.note}</span>}
      </span>
      <span className='flex shrink-0 items-center'>
        <button
          type='button'
          data-move={`${item.id}:up`}
          onClick={() => onStep(-1)}
          disabled={disabled || index === 0}
          aria-label={t('showPage.order.moveUp', { name: item.name })}
          title={t('showPage.order.moveUp', { name: item.name })}
          className={stepButtonClass}
        >
          <ChevronUp className='size-4' aria-hidden />
        </button>
        <button
          type='button'
          data-move={`${item.id}:down`}
          onClick={() => onStep(1)}
          disabled={disabled || last}
          aria-label={t('showPage.order.moveDown', { name: item.name })}
          title={t('showPage.order.moveDown', { name: item.name })}
          className={stepButtonClass}
        >
          <ChevronDown className='size-4' aria-hidden />
        </button>
      </span>
    </li>
  )
}
