import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { History } from 'lucide-react'

import { PERM } from '@/constants/permissions'
import { usePermissions } from '@/hooks/usePermissions'
import { useTransactionAdminActivity } from '@/hooks/useTransaction'
import { gatewayLabel } from '@/lib/payment-gateways'
import { formatBackendDateTime, parseBackendDate } from '@/lib/backend-datetime'
import { formatCurrency } from '@/lib/format'
import { qrisIssuerLabel } from '@/lib/qris-issuers'
import { cn } from '@/lib/utils'
import type { TransactionDetail } from '@/types/transaction'
import { DetailPanel } from './detail-parts'
import { wibToIso } from './transaction-meta'

interface PanelProps {
  detail: TransactionDetail
  order?: number
}

type Lane = 'payment' | 'supplier' | 'email' | 'admin'
type Tone = 'neutral' | 'success' | 'danger' | 'warn'

interface TimelineEvent {
  key: string
  lane: Lane
  at: Date
  raw: string
  tone: Tone
  /** Small facts after the title: who did it, what was answered, how often. */
  facts: ReactNode[]
  /** Replaces the event's translated title (a status move names its statuses). */
  title?: ReactNode
}

const DOT_TONE: Record<Tone, string> = {
  neutral: 'bg-slate-300',
  success: 'bg-emerald-500',
  danger: 'bg-rose-500',
  warn: 'bg-amber-500',
}

const LANE_TONE: Record<Lane, string> = {
  payment: 'text-brand-purple',
  supplier: 'text-sky-600',
  email: 'text-teal-600',
  admin: 'text-slate-500',
}

/** Admin routes about a transaction, by the end of the route the activity log keeps. */
const ADMIN_ACTIONS: [suffix: string, key: string][] = [
  ['/transactions/detail/:id/reveal', 'reveal'],
  ['/transactions/detail/:id/retry-fulfilment', 'retry'],
  ['/payment-callback/orders/:order_id/check-status', 'paylabsCheck'],
  ['/provider-order-logs/orders/:order_id/check-status', 'supplierCheck'],
]

/**
 * Every time kept for the transaction, in order: checkout, Paylabs' callbacks and status checks, the
 * payment settling, then the order at the supplier (sent, taken, callbacks, checks, done or refunded).
 */
export function TransactionHistoryPanel({ detail, order }: PanelProps) {
  const { t } = useTranslation('common')
  // The gateway the payment was made at names its callbacks, checks and times.
  const gateway = gatewayLabel(detail.gateway && detail.gateway !== 'redision' ? detail.gateway : 'paylabs')
  const pay = detail.timeline
  const sup = detail.order?.timeline
  const events: TimelineEvent[] = []
  const { can } = usePermissions()
  const { data: adminActivity } = useTransactionAdminActivity(detail.id, can(PERM.activityLogView))
  const adminActions = adminActivity?.actions

  const settledByText = (by?: string) =>
    by ? t(`transactionDetailPage.history.by.${by}`, { defaultValue: by, gateway }) : t('transactionDetailPage.history.by.unknown')
  const fact = (label: string, value?: ReactNode, mono = false) =>
    value ? (
      <span key={label} className='inline-flex items-center gap-1'>
        <span className='text-slate-400'>{label}</span>
        <span className={cn('text-slate-700', mono && 'font-mono')}>{value}</span>
      </span>
    ) : null
  const add = (key: string, lane: Lane, raw: string | undefined, tone: Tone, ...facts: ReactNode[]) => {
    const at = parseBackendDate(raw)
    if (raw && at) events.push({ key, lane, at, raw, tone, facts: facts.filter(Boolean) })
  }
  const trail = detail.status_trail ?? []

  // Payment (Paylabs)
  add('created', 'payment', wibToIso(detail.created_at), 'neutral', fact(t('transactionDetailPage.history.facts.method'), detail.payment_channel?.toUpperCase()))
  if (pay) {
    const unpaid = detail.status === 'PENDING' || detail.status === 'EXPIRED' || detail.status === 'FAILED'
    if (unpaid) add('expiresAt', 'payment', pay.expires_at, detail.status === 'EXPIRED' ? 'danger' : 'warn')
    add('firstNotified', 'payment', pay.first_notified_at, 'neutral')
    if (pay.last_notified_at && pay.last_notified_at !== pay.first_notified_at) add('lastNotified', 'payment', pay.last_notified_at, 'neutral')
    add(
      'paidAt',
      'payment',
      pay.paid_at,
      'success',
      fact(t('transactionDetailPage.history.facts.issuer'), qrisIssuerLabel(pay.payer_issuer)),
      fact('RRN', pay.rrn, true),
      fact('NMID', pay.nmid, true)
    )
    if (trail.length === 0) {
      add(
        'settled',
        'payment',
        pay.settled_at,
        statusTone(detail.status),
        fact(t('transactionDetailPage.history.facts.status'), detail.status),
        fact(t('transactionDetailPage.history.facts.by'), settledByText(pay.settled_by))
      )
    }
    add('lastChecked', 'payment', pay.last_checked_at, 'neutral', fact(t('transactionDetailPage.history.facts.answer'), checkResultText(t, pay.last_check_result), true))
  }

  // Every move of the payment's status, with what moved it.
  trail.forEach((change, index) => {
    const before = events.length
    add(`status-${index}`, 'payment', change.at, statusTone(change.to_status), fact(t('transactionDetailPage.history.facts.by'), settledByText(change.source)))
    const event = events[before]
    if (event) {
      event.title = (
        <>
          {t('transactionDetailPage.history.events.statusChange')}{' '}
          <span className='font-mono text-xs'>
            {change.from_status || '?'} → {change.to_status}
          </span>
        </>
      )
    }
  })

  // Emails to the buyer.
  add('receiptEmailed', 'email', pay?.receipt_emailed_at, 'success')
  add('receiptEmailFailed', 'email', pay?.receipt_email_failed_at, 'danger')
  add('voucherEmailed', 'email', sup?.voucher_emailed_at, 'success')
  add('voucherEmailFailed', 'email', sup?.voucher_email_failed_at, 'danger')

  // What admins did about the transaction (needs activity_log.view).
  for (const [index, action] of (adminActions ?? []).entries()) {
    const known = ADMIN_ACTIONS.find(([suffix]) => action.route.endsWith(suffix))?.[1]
    const before = events.length
    add(
      `admin-${index}`,
      'admin',
      action.at,
      action.status >= 400 ? 'danger' : 'neutral',
      fact(t('transactionDetailPage.history.facts.by'), action.actor_email),
      action.status >= 400 ? fact(t('transactionDetailPage.history.facts.failed'), `HTTP ${action.status}`, true) : null
    )
    const event = events[before]
    if (event) {
      event.title = known ? (
        t(`transactionDetailPage.history.admin.${known}`, { gateway })
      ) : (
        <span className='font-mono text-xs'>
          {action.method} {action.route}
        </span>
      )
    }
  }

  // Order at the supplier (LapakGaming)
  if (sup) {
    add(
      'supplierSent',
      'supplier',
      sup.supplier_sent_at,
      'neutral',
      sup.supplier_attempts > 1 ? fact(t('transactionDetailPage.history.facts.attempts'), t('transactionDetailPage.history.facts.times', { count: sup.supplier_attempts })) : null
    )
    add('supplierAccepted', 'supplier', sup.supplier_accepted_at, 'success', fact('TID', detail.order?.tid, true))
    add('supplierCallback', 'supplier', sup.supplier_callback_at, 'neutral')
    if (sup.supplier_last_callback_at && sup.supplier_last_callback_at !== sup.supplier_callback_at) {
      add('supplierLastCallback', 'supplier', sup.supplier_last_callback_at, 'neutral')
    }
    add(
      'supplierSettled',
      'supplier',
      sup.supplier_settled_at,
      sup.refunded_at ? 'danger' : 'success',
      fact(t('transactionDetailPage.history.facts.by'), settledByText(sup.supplier_settled_by))
    )
    add('completed', 'supplier', sup.completed_at, 'success')
    add('refunded', 'supplier', sup.refunded_at, 'danger')
    add('orderExpired', 'supplier', sup.expired_at, 'danger')
    add(
      'supplierLastChecked',
      'supplier',
      sup.supplier_last_checked_at,
      'neutral',
      fact(t('transactionDetailPage.history.facts.answer'), sup.supplier_last_check_result, true)
    )
  }

  events.sort((a, b) => a.at.getTime() - b.at.getTime())

  const paidAt = parseBackendDate(pay?.paid_at)
  const doneAt = parseBackendDate(sup?.completed_at ?? sup?.refunded_at)
  const createdAt = parseBackendDate(wibToIso(detail.created_at))
  const spans = [
    { key: 'toPay', from: createdAt, to: paidAt },
    { key: 'toDeliver', from: paidAt, to: doneAt },
  ].filter((s) => s.from && s.to && s.to.getTime() >= s.from.getTime())

  const fee = (pay?.pg_fee ?? 0) + (pay?.pg_vat ?? 0)

  return (
    <DetailPanel
      icon={History}
      title={t('transactionDetailPage.history.title')}
      order={order}
      footer={
        fee > 0 || adminActivity?.truncated ? (
          <span className='flex flex-col gap-1'>
            {adminActivity?.truncated && <span>{t('transactionDetailPage.history.adminTruncated')}</span>}
            {fee > 0 && (
              <span>
                {t('transactionDetailPage.history.fee', {
                  fee: formatCurrency(pay?.pg_fee ?? 0),
                  vat: formatCurrency(pay?.pg_vat ?? 0),
                  total: formatCurrency(fee),
                })}
              </span>
            )}
          </span>
        ) : undefined
      }
    >
      {spans.length > 0 && (
        <div className='flex flex-wrap gap-2 border-b border-slate-100 py-3'>
          {spans.map((s) => (
            <span key={s.key} className='inline-flex items-center gap-1.5 rounded-md bg-slate-50 px-2.5 py-1 text-xs text-slate-600'>
              {t(`transactionDetailPage.history.spans.${s.key}`)}
              <span className='font-mono font-semibold text-slate-900'>{formatDuration(s.to!.getTime() - s.from!.getTime())}</span>
            </span>
          ))}
        </div>
      )}

      {events.length === 0 ? (
        <p className='py-3 text-sm text-slate-500'>{t('transactionDetailPage.history.empty')}</p>
      ) : (
        <ol className='relative py-3' aria-label={t('transactionDetailPage.history.title')}>
          {events.map((event, index) => {
            const previous = events[index - 1]
            const sincePrevious = previous ? event.at.getTime() - previous.at.getTime() : 0
            return (
              <li key={event.key} className='relative flex gap-3 pb-3.5 last:pb-0'>
                {index < events.length - 1 && <span className='absolute bottom-0 left-[5px] top-4 w-px bg-slate-200' aria-hidden />}
                <span className={cn('relative z-10 mt-1.5 size-[11px] shrink-0 rounded-full ring-2 ring-white', DOT_TONE[event.tone])} aria-hidden />
                <div className='min-w-0 flex-1 space-y-0.5'>
                  <div className='flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5'>
                    <p className='text-sm font-medium text-slate-800'>
                      <span className={cn('mr-1.5 font-display text-[10px] font-semibold uppercase tracking-[0.15em]', LANE_TONE[event.lane])}>
                        {t(`transactionDetailPage.history.lanes.${event.lane}`)}
                      </span>
                      {event.title ?? t(`transactionDetailPage.history.events.${event.key}`, { gateway })}
                    </p>
                    <time dateTime={event.at.toISOString()} className='font-mono text-xs text-slate-500'>
                      {formatBackendDateTime(event.raw, 'dd MMM yyyy, HH:mm:ss')}
                    </time>
                  </div>
                  {(event.facts.length > 0 || sincePrevious > 0) && (
                    <p className='flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs'>
                      {event.facts}
                      {sincePrevious > 0 && <span className='text-slate-400'>+{formatDuration(sincePrevious)}</span>}
                    </p>
                  )}
                </div>
              </li>
            )
          })}
        </ol>
      )}
    </DetailPanel>
  )
}

/** How a payment status reads in the timeline: paid green, closed red, anything else grey. */
function statusTone(status: string): Tone {
  switch (status) {
    case 'PAID':
      return 'success'
    case 'FAILED':
    case 'EXPIRED':
    case 'REFUNDED':
      return 'danger'
    default:
      return 'neutral'
  }
}

/** Paylabs' answer to a status query, read: 02 → "02 (paid)", errCodes as they are. */
function checkResultText(t: (key: string, options?: Record<string, unknown>) => string, result?: string): string {
  if (!result) return ''
  const meaning = t(`integrationLog.paylabsStatus.${result}`, { defaultValue: '' })
  return meaning ? `${result} · ${meaning}` : result
}

/** A duration as 3d 4h, 2h 5m, 4m 12s or 9s. */
function formatDuration(ms: number): string {
  const seconds = Math.max(0, Math.round(ms / 1000))
  const d = Math.floor(seconds / 86400)
  const h = Math.floor((seconds % 86400) / 3600)
  const m = Math.floor((seconds % 3600) / 60)
  const s = seconds % 60
  if (d > 0) return `${d}d ${h}h`
  if (h > 0) return `${h}h ${m}m`
  if (m > 0) return `${m}m ${s}s`
  return `${s}s`
}
