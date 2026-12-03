import { Fragment, useEffect, useRef, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { ArrowRight, ChevronRight, RefreshCw, ShieldAlert, TriangleAlert, Truck, Webhook } from 'lucide-react'

import { CallbackOutcomeChip, JsonBlock, PaylabsStatusChip, ProviderResultChip, SupplierCodeChip } from '@/components/IntegrationLog/integration-log-parts'
import { useProviderLogLabel } from '@/components/IntegrationLog/integration-log-meta'
import {
  apiErrorMessage,
  useCheckPaylabsStatus,
  useCheckProviderStatus,
  usePaymentCallbackLogs,
  useProviderOrderLogs,
} from '@/hooks/useIntegrationLog'
import { PERM } from '@/constants/permissions'
import { usePermissions } from '@/hooks/usePermissions'
import { formatBackendDateTime } from '@/lib/backend-datetime'
import { formatCurrency } from '@/lib/format'
import { gatewayLabel } from '@/lib/payment-gateways'
import { qrisIssuerLabel } from '@/lib/qris-issuers'
import { cn } from '@/lib/utils'
import type { PaylabsCheckOutcome, PaylabsOrderStatus } from '@/types/integration-log'
import type { TransactionDetail } from '@/types/transaction'
import { DetailField, DetailPanel, EmptyValue } from './detail-parts'
import { OrderStatusChip, PaymentStatusChip, ProviderStatusChip } from './TransactionParts'

const TRAIL_LIMIT = 10

interface PanelProps {
  detail: TransactionDetail
  order?: number
}

/**
 * A status inquiry to the payment's gateway, then every notification it sent about this transaction,
 * newest first. The panel is named after the gateway the payment was made at.
 */
export function TransactionPaylabsPanel({ detail, order }: PanelProps) {
  const { t } = useTranslation('common')
  const gateway = gatewayLabel(detail.gateway && detail.gateway !== 'redision' ? detail.gateway : 'paylabs')
  const { data, isLoading, isError, refetch } = usePaymentCallbackLogs({ page: 1, limit: TRAIL_LIMIT, orderId: detail.order_id })
  const logs = data?.data ?? []
  const total = data?.meta?.total_data ?? 0
  const check = useCheckPaylabsStatus(detail.order_id)
  const live = check.data
  // Payments of the old gateway are not at Paylabs; the check can settle a payment, so it has its
  // own permission.
  const { can } = usePermissions()
  const canCheck = detail.gateway !== 'redision' && can(PERM.paymentCallbackCheck)

  // A new callback is what moves the payment on; look again whenever its status changes.
  useRefetchOnChange(detail.status, refetch)

  return (
    <DetailPanel
      icon={Webhook}
      title={t('transactionDetailPage.paylabs.title', { gateway })}
      order={order}
      footer={
        total > 0 ? (
          <TrailFooter to={`/payment-callbacks?search=${encodeURIComponent(detail.payment_number)}`} total={total} shown={logs.length} />
        ) : undefined
      }
    >
      {canCheck && (
        <div className='space-y-3 border-b border-slate-100 py-3'>
          <button
            type='button'
            onClick={() => check.mutate()}
            disabled={check.isPending}
            className='inline-flex h-9 items-center gap-2 rounded-md border border-slate-200 bg-white px-3 text-sm font-medium text-slate-700 transition-colors hover:border-brand-purple/40 hover:text-brand-purple disabled:opacity-60'
          >
            <RefreshCw className={cn('size-4', check.isPending && 'animate-spin')} aria-hidden />
            {check.isPending ? t('transactionDetailPage.paylabs.checking') : t('transactionDetailPage.paylabs.check', { gateway })}
          </button>

          {check.isError && (
            <div className='flex gap-2 rounded-md border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700' role='alert'>
              <TriangleAlert className='mt-px size-3.5 shrink-0' aria-hidden />
              <span className='break-all'>{apiErrorMessage(check.error) ?? t('transactionDetailPage.paylabs.checkFailed', { gateway })}</span>
            </div>
          )}

          {live && !check.isPending && <PaylabsLiveAnswer live={live} gateway={gateway} />}
        </div>
      )}

      {isLoading ? (
        <TrailSkeleton />
      ) : isError ? (
        <TrailError onRetry={() => void refetch()} />
      ) : logs.length === 0 ? (
        <p className='py-3 text-sm leading-relaxed text-slate-500'>
          {detail.gateway === 'redision' ? t('transactionDetailPage.paylabs.otherGateway') : t('transactionDetailPage.paylabs.empty', { gateway })}
        </p>
      ) : (
        <ul className='divide-y divide-slate-100'>
          {logs.map((log) => (
            <li key={log.id}>
              <Link to={`/payment-callbacks/${log.id}`} className='group flex items-center gap-3 py-2.5'>
                <div className='min-w-0 flex-1'>
                  <div className='flex flex-wrap items-center gap-1.5'>
                    <CallbackOutcomeChip outcome={log.outcome} />
                    <PaylabsStatusChip status={log.status} />
                    {!log.signature_valid && <ShieldAlert className='size-3.5 text-amber-500' aria-label={t('integrationLog.unverified')} />}
                  </div>
                  <p className='mt-1 truncate text-xs text-slate-500'>
                    {formatBackendDateTime(log.created_at, 'dd MMM yyyy, HH:mm:ss')}
                    {log.error_message && ` · ${log.error_message}`}
                  </p>
                </div>
                <ChevronRight className='size-4 shrink-0 text-slate-300 transition-transform group-hover:translate-x-0.5 group-hover:text-brand-purple' aria-hidden />
              </Link>
            </li>
          ))}
        </ul>
      )}
    </DetailPanel>
  )
}

/** The note under Paylabs' answer: how it stands against the payment here, and what was done. */
const OUTCOME_NOTE_CLASS: Record<PaylabsCheckOutcome, string> = {
  UPDATED: 'border-emerald-200 bg-emerald-50 text-emerald-800',
  IN_SYNC: 'border-slate-200 bg-white text-slate-700',
  CONFLICT: 'border-amber-300 bg-amber-50 text-amber-900',
  MISMATCH: 'border-rose-200 bg-rose-50 text-rose-800',
  NOT_APPLIED: 'border-amber-200 bg-amber-50 text-amber-900',
  PAYLABS_ERROR: 'border-slate-200 bg-white text-slate-700',
}

/** The gateway's answer to a status inquiry. */
function PaylabsLiveAnswer({ live, gateway }: { live: PaylabsOrderStatus; gateway: string }) {
  const { t } = useTranslation('common')
  // An error code (orderExpired, orderInvalid, …) instead of the order: Paylabs then sends little else.
  const errCode = live.err_code && live.err_code !== '0' ? live.err_code : ''
  const errText = errCode ? t(`transactionDetailPage.paylabs.errCodes.${errCode}`, { defaultValue: '' }) : ''
  const answer = live.paylabs_answer ?? {}
  const fee = sumAmounts(live.total_trans_fee, live.vat_fee)
  const money = (value: string | undefined) => (value && Number.isFinite(Number(value)) ? formatCurrency(Number(value)) : '')
  const rows: { key: string; value: ReactNode; mono?: boolean }[] = [
    { key: 'paymentType', value: live.payment_type },
    { key: 'merchantTradeNo', value: live.merchant_trade_no, mono: true },
    { key: 'platformTradeNo', value: live.platform_trade_no, mono: true },
    { key: 'requestAmount', value: money(answerText(answer, 'requestAmount')) },
    { key: 'amount', value: money(live.amount) },
    { key: 'transFeeRate', value: answerText(answer, 'transFeeRate') },
    { key: 'transFeeAmount', value: money(answerText(answer, 'transFeeAmount')) },
    { key: 'fee', value: fee !== null ? formatCurrency(fee) : '' },
    { key: 'createdAt', value: live.created_at ? formatBackendDateTime(live.created_at) : '' },
    { key: 'paidAt', value: live.paid_at ? formatBackendDateTime(live.paid_at) : '' },
    { key: 'expiresAt', value: live.expires_at ? formatBackendDateTime(live.expires_at) : '' },
    // Ours, from checkout: shown when Paylabs' answer carries no expiry (orderExpired).
    { key: 'paymentExpiresAt', value: !live.expires_at && live.payment_expires_at ? formatBackendDateTime(live.payment_expires_at) : '' },
    { key: 'vaCode', value: answerText(answer, 'vaCode'), mono: true },
    { key: 'paymentCode', value: answerText(answer, 'paymentCode'), mono: true },
    { key: 'rrn', value: live.rrn, mono: true },
    { key: 'issuerId', value: qrisIssuerLabel(live.issuer_id || answerText(answer, 'issuerId')) },
    { key: 'nmid', value: live.nmid || answerText(answer, 'nmid'), mono: true },
    { key: 'tid', value: answerText(answer, 'tid'), mono: true },
    { key: 'storeId', value: answerText(answer, 'storeId'), mono: true },
    { key: 'productName', value: answerText(answer, 'productName') },
  ].filter((row) => row.value)
  const knownOutcome = live.outcome in OUTCOME_NOTE_CLASS
  const outcome = knownOutcome ? live.outcome : 'IN_SYNC'
  const outcomeText =
    errCode === 'orderExpired'
      ? t(`transactionDetailPage.paylabs.outcomeExpired.${outcome}`, { defaultValue: t(`transactionDetailPage.paylabs.outcome.${outcome}`, { gateway }) })
      : t(`transactionDetailPage.paylabs.outcome.${outcome}`, { gateway })

  return (
    <div className='space-y-2.5 rounded-md bg-slate-50 px-3 py-2.5 text-xs text-slate-600 animate-in fade-in duration-300'>
      <div className='flex flex-wrap items-center gap-1.5'>
        <span className='font-display text-[10px] font-semibold uppercase tracking-[0.15em] text-slate-400'>
          {t('transactionDetailPage.paylabs.liveAnswer', { gateway })}
        </span>
        {errCode && <SupplierCodeChip value={errCode} />}
        {(!errCode || live.status) && <PaylabsStatusChip status={live.status} />}
      </div>
      {errCode && (errText || live.err_code_des) && (
        <div className='space-y-0.5'>
          {errText && <p className='leading-relaxed'>{errText}</p>}
          {live.err_code_des && <p className='break-all font-mono text-[11px] text-slate-500'>{live.err_code_des}</p>}
        </div>
      )}

      {rows.length > 0 && (
        <dl className='grid grid-cols-[auto_minmax(0,1fr)] gap-x-3 gap-y-1'>
          {rows.map((row) => (
            <Fragment key={row.key}>
              <dt className='text-slate-400'>{t(`transactionDetailPage.paylabs.fields.${row.key}`, { gateway })}</dt>
              <dd className={cn('min-w-0 text-right text-slate-800 wrap-anywhere', row.mono && 'font-mono')}>{row.value}</dd>
            </Fragment>
          ))}
        </dl>
      )}

      <div className={cn('space-y-1.5 rounded-md border px-2.5 py-2', knownOutcome ? OUTCOME_NOTE_CLASS[live.outcome] : OUTCOME_NOTE_CLASS.IN_SYNC)}>
        <p className='leading-relaxed'>{outcomeText}</p>
        <p className='flex flex-wrap items-center gap-1.5'>
          <span className='text-[11px] opacity-80'>{t('transactionDetailPage.paylabs.paymentHere')}</span>
          {live.payment_updated && (
            <>
              <PaymentStatusChip status={live.payment_status_before} />
              <ArrowRight className='size-3 opacity-60' aria-hidden />
            </>
          )}
          <PaymentStatusChip status={live.payment_status} />
        </p>
        {live.outcome_detail && <p className='break-all font-mono text-[11px] opacity-80'>{live.outcome_detail}</p>}
      </div>

      {live.paylabs_answer && (
        <details className='group'>
          <summary className='flex cursor-pointer list-none items-center gap-1 font-medium text-slate-500 hover:text-brand-purple'>
            <ChevronRight className='size-3.5 transition-transform group-open:rotate-90' aria-hidden />
            {t('transactionDetailPage.paylabs.fullAnswer', { gateway })}
          </summary>
          <div className='mt-2 space-y-1.5'>
            <JsonBlock title={t('transactionDetailPage.paylabs.fullAnswerTitle', { gateway })} value={live.paylabs_answer} />
            <p className='text-[11px] text-slate-400'>{t('transactionDetailPage.paylabs.fullAnswerNote', { gateway })}</p>
          </div>
        </details>
      )}

      <p className='text-slate-400'>
        {t('transactionDetailPage.paylabs.checkedAt', { time: formatBackendDateTime(live.checked_at, 'HH:mm:ss') })}
      </p>
    </div>
  )
}

/** A scalar field of Paylabs' answer as text; empty when it is missing or not a scalar. */
function answerText(answer: Record<string, unknown>, key: string): string {
  const value = answer[key]
  return typeof value === 'string' || typeof value === 'number' ? String(value).trim() : ''
}

/** The sum of Paylabs' decimal strings, or null when it sent none. */
function sumAmounts(...values: (string | undefined)[]): number | null {
  const numbers = values.filter((v): v is string => !!v && v.trim() !== '').map(Number).filter((n) => Number.isFinite(n))
  return numbers.length ? numbers.reduce((a, b) => a + b, 0) : null
}

/** The order at LapakGaming: its stored status, a live check, and every exchange about it. */
export function TransactionProviderPanel({ detail, order }: PanelProps) {
  const { t } = useTranslation('common')
  const label = useProviderLogLabel()
  const item = detail.order_item
  const tid = item?.provider_order_id || detail.order?.tid
  const check = useCheckProviderStatus(detail.order_id)
  const { data, isLoading, isError, refetch } = useProviderOrderLogs({ page: 1, limit: TRAIL_LIMIT, orderId: detail.order_id })
  const logs = data?.data ?? []
  const total = data?.meta?.total_data ?? 0
  const live = check.data
  // Asking LapakGaming can settle the order, so the check has its own permission.
  const { can } = usePermissions()
  const canCheck = can(PERM.providerOrderLogCheck)

  // The order is sent once the payment is PAID; look again whenever either status changes.
  useRefetchOnChange(`${detail.status}/${detail.order?.status ?? ''}`, refetch)

  return (
    <DetailPanel
      icon={Truck}
      title={t('transactionDetailPage.provider.title')}
      order={order}
      footer={
        total > 0 ? (
          <TrailFooter to={`/provider-order-logs?search=${encodeURIComponent(detail.payment_number)}`} total={total} shown={logs.length} />
        ) : undefined
      }
    >
      <dl>
        <DetailField label={t('transactionDetailPage.provider.storedStatus')}>
          <ProviderStatusChip status={item?.status_provider} />
        </DetailField>
        <DetailField label={t('transactionDetailPage.provider.tid')} copy={tid || undefined} mono>
          {tid || <EmptyValue />}
        </DetailField>
      </dl>

      {canCheck && (
        <div className='space-y-3 border-t border-slate-100 py-3'>
          <button
            type='button'
            onClick={() => check.mutate()}
            disabled={check.isPending}
            className='inline-flex h-9 items-center gap-2 rounded-md border border-slate-200 bg-white px-3 text-sm font-medium text-slate-700 transition-colors hover:border-brand-purple/40 hover:text-brand-purple disabled:opacity-60'
          >
            <RefreshCw className={cn('size-4', check.isPending && 'animate-spin')} aria-hidden />
            {check.isPending ? t('transactionDetailPage.provider.checking') : t('transactionDetailPage.provider.check')}
          </button>

          {check.isError && (
            <div className='flex gap-2 rounded-md border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700' role='alert'>
              <TriangleAlert className='mt-px size-3.5 shrink-0' aria-hidden />
              <span className='break-all'>{apiErrorMessage(check.error) ?? t('transactionDetailPage.provider.checkFailed')}</span>
            </div>
          )}

          {live && !check.isPending && (
            <div className='space-y-2 rounded-md bg-slate-50 px-3 py-2.5 text-xs text-slate-600 animate-in fade-in duration-300'>
              <div className='flex flex-wrap items-center gap-1.5'>
                <span className='font-display text-[10px] font-semibold uppercase tracking-[0.15em] text-slate-400'>
                  {t('transactionDetailPage.provider.liveAnswer')}
                </span>
                <SupplierCodeChip value={live.code} />
                {live.status && <SupplierCodeChip value={live.status} />}
              </div>
              {live.code && live.code !== 'SUCCESS' && <p>{t('transactionDetailPage.provider.liveNotOk')}</p>}
              {(live.transactions ?? []).map((tx) => (
                <p key={tx.id || tx.product_name} className='break-all'>
                  {tx.product_name} · {tx.status}
                  {tx.voucher_code && <span className='font-mono'> · {tx.voucher_code}</span>}
                  {tx.note && <span className='text-slate-500'> · {tx.note}</span>}
                </p>
              ))}
              {live.order_updated && (
                <p className='flex flex-wrap items-center gap-1.5 font-medium text-emerald-700'>
                  {t('transactionDetailPage.provider.orderUpdated')}
                  <OrderStatusChip status={live.order_status} />
                </p>
              )}
              <p className='text-slate-400'>
                {t(live.order_updated ? 'transactionDetailPage.provider.checkedAtUpdated' : 'transactionDetailPage.provider.checkedAt', {
                  time: formatBackendDateTime(live.checked_at, 'HH:mm:ss'),
                })}
              </p>
            </div>
          )}
        </div>
      )}

      <div className='border-t border-slate-100'>
        {isLoading ? (
          <TrailSkeleton />
        ) : isError ? (
          <TrailError onRetry={() => void refetch()} />
        ) : logs.length === 0 ? (
          <p className='py-3 text-sm leading-relaxed text-slate-500'>{t('transactionDetailPage.provider.empty')}</p>
        ) : (
          <ul className='divide-y divide-slate-100'>
            {logs.map((log) => {
              const { op, type } = label(log.operation, log.log_type)
              return (
                <li key={log.id}>
                  <Link to={`/provider-order-logs/${log.id}`} className='group flex items-center gap-3 py-2.5'>
                    <div className='min-w-0 flex-1'>
                      <div className='flex flex-wrap items-center gap-1.5'>
                        <span className='text-sm font-medium text-slate-800 group-hover:text-brand-purple'>
                          {op} <span className='text-slate-400'>·</span> <span className='text-slate-500'>{type}</span>
                        </span>
                        <ProviderResultChip result={log.result} />
                        <SupplierCodeChip value={log.provider_code} />
                      </div>
                      <p className='mt-1 truncate text-xs text-slate-500'>
                        {formatBackendDateTime(log.created_at, 'dd MMM yyyy, HH:mm:ss')}
                        {log.error_message && ` · ${log.error_message}`}
                      </p>
                    </div>
                    <ChevronRight className='size-4 shrink-0 text-slate-300 transition-transform group-hover:translate-x-0.5 group-hover:text-brand-purple' aria-hidden />
                  </Link>
                </li>
              )
            })}
          </ul>
        )}
      </div>
    </DetailPanel>
  )
}

/** Calls refetch when value changes after the first render (the query already loads on mount). */
function useRefetchOnChange(value: string, refetch: () => unknown) {
  const previous = useRef(value)
  useEffect(() => {
    if (previous.current === value) return
    previous.current = value
    void refetch()
  }, [value, refetch])
}

function TrailFooter({ to, total, shown }: { to: string; total: number; shown: number }) {
  const { t } = useTranslation('common')
  return (
    <Link to={to} className='group inline-flex items-center gap-1.5 font-medium text-brand-purple'>
      {total > shown ? t('transactionDetailPage.trail.seeAll', { count: total }) : t('transactionDetailPage.trail.openList')}
      <ArrowRight className='size-3.5 transition-transform group-hover:translate-x-0.5' aria-hidden />
    </Link>
  )
}

function TrailSkeleton() {
  return (
    <div className='space-y-2 py-3' aria-hidden>
      <div className='h-9 animate-pulse rounded bg-slate-100' />
      <div className='h-9 animate-pulse rounded bg-slate-100' />
    </div>
  )
}

function TrailError({ onRetry }: { onRetry: () => void }) {
  const { t } = useTranslation('common')
  return (
    <div className='flex items-center justify-between gap-3 py-3 text-sm text-rose-600'>
      <span>{t('transactionDetailPage.trail.loadError')}</span>
      <button type='button' onClick={onRetry} className='text-xs font-medium text-slate-600 hover:text-brand-purple'>
        {t('integrationLog.retry')}
      </button>
    </div>
  )
}
