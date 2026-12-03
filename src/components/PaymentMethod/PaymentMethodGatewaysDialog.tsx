import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Hourglass, RefreshCw, Split, TriangleAlert } from 'lucide-react'

import { AuthAlert } from '@/components/Auth/AuthPanel'
import { hudEyebrowClass, hudInputClass, hudLabelClass } from '@/components/Auth/hud-styles'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Switch } from '@/components/ui/switch'
import { PERM } from '@/constants/permissions'
import { usePermissions } from '@/hooks/usePermissions'
import { useGetPaymentMethodGateways, useSetPaymentMethodGateways } from '@/hooks/usePaymentMethodGateway'
import { useRetained } from '@/hooks/useRetained'
import { formatBackendDateTime } from '@/lib/backend-datetime'
import { formatCurrency } from '@/lib/format'
import { cn } from '@/lib/utils'
import type { PaymentMethod } from '@/types/payment-method'
import { MAX_GATEWAY_WEIGHT, type PaymentMethodGateways, type PaymentMethodGatewayStatus } from '@/types/payment-method-gateway'
import { priceRange, splitByAmount, type SplitRange } from './gateway-split'
import { formatFee } from './payment-format'

interface PaymentMethodGatewaysDialogProps {
  method: PaymentMethod | null
  onOpenChange: (open: boolean) => void
}

/** Which gateways a method's new payments go through, their weights, limits and fees. */
export function PaymentMethodGatewaysDialog({ method, onOpenChange }: PaymentMethodGatewaysDialogProps) {
  const target = useRetained(method)
  return (
    <Dialog open={!!method} onOpenChange={onOpenChange}>
      <DialogContent
        showCloseButton={false}
        className='max-h-[calc(100dvh-2rem)] gap-0 overflow-y-auto rounded-xl border-slate-200 bg-white p-0 shadow-2xl sm:max-w-3xl'
      >
        <div className='h-1 bg-linear-to-r from-brand-purple to-brand-cyan' aria-hidden />
        {target && <GatewaysPanel key={target.id} method={target} onDone={() => onOpenChange(false)} />}
      </DialogContent>
    </Dialog>
  )
}

interface Row {
  gateway: string
  weight: string
  isActive: boolean
  /** As typed; empty keeps the gateway's default. */
  minAmount: string
  maxAmount: string
  /** As typed; one of them (a percentage or a fixed fee, not both), both empty charge the method's fee. */
  feePercent: string
  feeFixed: string
}

interface Fee {
  fee_percentage: number
  fee_fixed: number
}

function GatewaysPanel({ method, onDone }: { method: PaymentMethod; onDone: () => void }) {
  const { t } = useTranslation('common')
  const { data, isLoading, isError, refetch } = useGetPaymentMethodGateways(method.id)

  return (
    <div className='space-y-6 p-6 sm:p-7'>
      <div className='flex items-start gap-4'>
        <span className='grid size-12 shrink-0 place-items-center bg-linear-to-br from-brand-purple to-brand-cyan text-white hud-clip-sm'>
          <Split className='size-5' aria-hidden />
        </span>
        <div className='min-w-0 space-y-1'>
          <p className={hudEyebrowClass}>{t('paymentMethodPage.gateways.eyebrow')}</p>
          <DialogTitle className='font-display text-2xl font-bold leading-tight tracking-tight text-slate-900'>
            {t('paymentMethodPage.gateways.title', { name: method.full_name || method.name })}
          </DialogTitle>
          <DialogDescription className='text-sm leading-relaxed text-slate-500'>{t('paymentMethodPage.gateways.description')}</DialogDescription>
        </div>
      </div>

      {isLoading && <div className='h-48 animate-pulse bg-slate-200/60 hud-clip' aria-hidden />}
      {isError && (
        <div className='space-y-3'>
          <AuthAlert>{t('paymentMethodPage.gateways.loadError')}</AuthAlert>
          <button
            type='button'
            onClick={() => void refetch()}
            className='inline-flex h-9 items-center gap-2 rounded-md border border-slate-200 bg-white px-3 text-sm font-medium text-slate-600 transition-colors hover:text-brand-purple'
          >
            <RefreshCw className='size-4' aria-hidden />
            {t('paymentMethodPage.retry')}
          </button>
        </div>
      )}
      {data && <GatewaysForm key={JSON.stringify(data)} method={method} data={data} onDone={onDone} />}
    </div>
  )
}

function rowsOf(data: PaymentMethodGateways): Row[] {
  const typed = (v: number | null | undefined) => (v == null ? '' : String(v))
  return data.gateways.map((g) => ({
    gateway: g.gateway,
    // Without weights, the default gateway takes everything: shown as 100 so saving keeps it so.
    weight: String(data.weighted ? g.weight : g.gateway === data.default_gateway ? MAX_GATEWAY_WEIGHT : 0),
    isActive: data.weighted ? g.is_active : g.gateway === data.default_gateway,
    minAmount: typed(g.min_amount_set),
    maxAmount: typed(g.max_amount_set),
    feePercent: typed(g.fee_percentage_set),
    feeFixed: typed(g.fee_fixed_set),
  }))
}

/** The largest total the backend takes for a limit. */
const MAX_LIMIT = 1_000_000_000
/** The largest fixed fee the backend takes. */
const MAX_FIXED_FEE = 10_000_000

/** A limit as typed: undefined when empty (the default), null when it is not a whole number in range. */
function parseLimit(value: string): number | null | undefined {
  const v = value.trim().replace(/[.,\s]/g, '')
  if (v === '') return undefined
  if (!/^\d+$/.test(v)) return null
  const n = Number(v)
  return n <= MAX_LIMIT ? n : null
}

/** A fee as typed (a comma or a dot for decimals, two at most): undefined when empty, null when invalid. */
function parseFee(value: string, max: number): number | null | undefined {
  const v = value.trim().replace(',', '.')
  if (v === '') return undefined
  if (!/^\d+(\.\d{1,2})?$/.test(v)) return null
  const n = Number(v)
  return n <= max ? n : null
}

/** A weight as typed, or null when it is not a whole number from 0 to MAX_GATEWAY_WEIGHT. */
function parseWeight(value: string): number | null {
  if (!/^\d+$/.test(value.trim())) return null
  const n = Number(value)
  return n <= MAX_GATEWAY_WEIGHT ? n : null
}

/** The method's own fee as checkout charges it: a VA or a store payment the fixed fee, the others the percentage. */
function methodFee(m: PaymentMethod): Fee {
  const code = (m.code || m.name).toLowerCase()
  const type = (m.type || '').toUpperCase()
  const fixedOnly = type === 'VA' || type === 'RETAIL' || code.startsWith('va_') || code.endsWith('_otc')
  return fixedOnly ? { fee_percentage: 0, fee_fixed: m.fee_fixed } : { fee_percentage: m.fee_percentage, fee_fixed: 0 }
}

function GatewaysForm({ method, data, onDone }: { method: PaymentMethod; data: PaymentMethodGateways; onDone: () => void }) {
  const { t } = useTranslation('common')
  const { can } = usePermissions()
  const editable = can(PERM.paymentMethodUpdate)
  const save = useSetPaymentMethodGateways(method.id, onDone)
  const [rows, setRows] = useState<Row[]>(() => rowsOf(data))
  const status = useMemo(() => new Map(data.gateways.map((g) => [g.gateway, g])), [data])
  const ownFee = methodFee(method)

  const weights = rows.map((r) => parseWeight(r.weight))
  const mins = rows.map((r) => parseLimit(r.minAmount))
  const maxes = rows.map((r) => parseLimit(r.maxAmount))
  const percents = rows.map((r) => parseFee(r.feePercent, 100))
  const fixeds = rows.map((r) => parseFee(r.feeFixed, MAX_FIXED_FEE))
  // The totals each would take: what was typed, else the gateway's default.
  const limits = rows.map((r, i) => {
    const st = status.get(r.gateway)
    return { min: mins[i] ?? st?.default_min_amount ?? 0, max: maxes[i] ?? st?.default_max_amount ?? 0 }
  })
  // The fee each would charge: what was typed (one of the two), else the method's.
  const fees: Fee[] = rows.map((_, i) =>
    percents[i] === undefined && fixeds[i] === undefined ? ownFee : { fee_percentage: percents[i] ?? 0, fee_fixed: fixeds[i] ?? 0 }
  )
  const badLimit = rows.map((_, i) => mins[i] === null || maxes[i] === null || (limits[i].max > 0 && limits[i].max < limits[i].min))
  const badFee = rows.map((_, i) => percents[i] === null || fixeds[i] === null)
  // A gateway's fee is a percentage or a fixed fee, not both (the backend refuses both).
  const bothFees = rows.map((_, i) => percents[i] !== undefined && fixeds[i] !== undefined)
  const invalid = weights.some((w) => w === null) || badLimit.some(Boolean) || badFee.some(Boolean) || bothFees.some(Boolean)
  // What checkout counts: active, configured, weight above 0 (backups take only what the others can't).
  const usable = (r: Row) => r.isActive && !!status.get(r.gateway)?.configured
  const total = rows.reduce((sum, r, i) => (usable(r) && (weights[i] ?? 0) > 0 ? sum + (weights[i] ?? 0) : sum), 0)
  const noneTaking = !invalid && total === 0
  // The fee the storefront shows: the highest percentage and the highest fixed fee of the gateways payments are
  // drawn to (all usable ones when none has a weight), as topup-be shownFee does. Checkout never charges more.
  const drawnFees = rows.flatMap((r, i) => (usable(r) && (weights[i] ?? 0) > 0 ? [fees[i]] : []))
  const shownFrom = drawnFees.length > 0 ? drawnFees : rows.flatMap((r, i) => (usable(r) ? [fees[i]] : []))
  const shownFee: Fee = {
    fee_percentage: Math.max(0, ...shownFrom.map((f) => f.fee_percentage)),
    fee_fixed: Math.max(0, ...shownFrom.map((f) => f.fee_fixed)),
  }

  // By product price: each gateway takes the prices whose total, with its own fee, fits its limits and the method's.
  const prices = rows.map((_, i) => {
    const minTotal = Math.max(limits[i].min, method.min_amount)
    const maxTotal = limits[i].max > 0 && method.max_amount > 0 ? Math.min(limits[i].max, method.max_amount) : limits[i].max || method.max_amount
    return priceRange(minTotal, maxTotal, fees[i].fee_percentage, fees[i].fee_fixed)
  })
  const split = invalid
    ? []
    : withLeadingGap(
        splitByAmount(
          rows.flatMap((r, i) =>
            usable(r)
              ? [
                  {
                    gateway: r.gateway,
                    name: status.get(r.gateway)?.name ?? r.gateway,
                    note: t('paymentMethodPage.gateways.feeNote', { fee: formatFee(fees[i], t) }),
                    weight: weights[i] ?? 0,
                    ...prices[i],
                  },
                ]
              : []
          ),
          0,
          0
        ),
        // The lowest price any gateway offering the method takes, switched on or not.
        Math.min(...prices.map((p) => p.min))
      )

  const setRow = (i: number, patch: Partial<Row>) => setRows((prev) => prev.map((r, j) => (j === i ? { ...r, ...patch } : r)))

  const submit = () => {
    if (invalid || noneTaking) return
    save.mutate({
      gateways: rows.map((r, i) => ({
        gateway: r.gateway,
        weight: weights[i] ?? 0,
        is_active: r.isActive,
        min_amount: mins[i] ?? null,
        max_amount: maxes[i] ?? null,
        fee_percentage: percents[i] ?? null,
        fee_fixed: fixeds[i] ?? null,
      })),
    })
  }
  const reset = () => save.mutate({ gateways: [] })

  if (data.gateways.length === 0) {
    return <p className='rounded-md border border-dashed border-slate-300 px-4 py-6 text-center text-sm text-slate-500'>{t('paymentMethodPage.gateways.none')}</p>
  }

  return (
    <form
      noValidate
      onSubmit={(e) => {
        e.preventDefault()
        submit()
      }}
      className='space-y-5'
    >
      <p className='rounded-md bg-slate-50 px-3 py-2 text-xs leading-relaxed text-slate-600'>
        {data.weighted
          ? t('paymentMethodPage.gateways.weightedNote')
          : t('paymentMethodPage.gateways.defaultNote', { gateway: status.get(data.default_gateway)?.name ?? data.default_gateway })}
      </p>

      <ul className='divide-y divide-slate-100 border-y border-slate-100'>
        {rows.map((row, i) => (
          <GatewayRow
            key={row.gateway}
            row={row}
            status={status.get(row.gateway)}
            methodFee={formatFee(ownFee, t)}
            invalidWeight={weights[i] === null}
            invalidLimit={badLimit[i]}
            invalidFee={badFee[i] || bothFees[i]}
            editable={editable && !save.isPending}
            onChange={(patch) => setRow(i, patch)}
          />
        ))}
      </ul>

      {weights.some((w) => w === null) && (
        <p className='text-xs text-rose-600' role='alert'>
          {t('paymentMethodPage.gateways.weightInvalid', { max: MAX_GATEWAY_WEIGHT })}
        </p>
      )}
      {badLimit.some(Boolean) && (
        <p className='text-xs text-rose-600' role='alert'>
          {t('paymentMethodPage.gateways.limitInvalid')}
        </p>
      )}
      {badFee.some(Boolean) && (
        <p className='text-xs text-rose-600' role='alert'>
          {t('paymentMethodPage.gateways.feeInvalid')}
        </p>
      )}
      {bothFees.some(Boolean) && (
        <p className='text-xs text-rose-600' role='alert'>
          {t('paymentMethodPage.gateways.feeBoth')}
        </p>
      )}
      {!invalid && !noneTaking && <SplitTable ranges={split} />}
      {!invalid && !noneTaking && shownFrom.length > 0 && (
        <p className='rounded-md bg-slate-50 px-3 py-2 text-xs leading-relaxed text-slate-600'>
          {t('paymentMethodPage.gateways.shownFee', { fee: formatFee(shownFee, t) })}
          {shownFee.fee_percentage > 0 && shownFee.fee_fixed > 0 && ` ${t('paymentMethodPage.gateways.shownFeeMixed')}`}
        </p>
      )}
      {noneTaking && (
        <p className='flex gap-2 text-xs text-rose-600' role='alert'>
          <TriangleAlert className='mt-px size-3.5 shrink-0' aria-hidden />
          {t('paymentMethodPage.gateways.noneTaking')}
        </p>
      )}
      <p className='text-xs leading-relaxed text-slate-500'>{t('paymentMethodPage.gateways.help')}</p>

      <div className='flex flex-col-reverse gap-3 border-t border-slate-100 pt-5 sm:flex-row sm:items-center sm:justify-between'>
        <div className='flex flex-col-reverse gap-2 sm:flex-row sm:items-center'>
          <button
            type='button'
            onClick={onDone}
            disabled={save.isPending}
            className='inline-flex h-10 items-center justify-center rounded-md px-3 text-sm font-medium text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900 disabled:opacity-50'
          >
            {t('paymentMethodPage.gateways.close')}
          </button>
          {editable && data.weighted && (
            <button
              type='button'
              onClick={reset}
              disabled={save.isPending}
              className='inline-flex h-10 items-center justify-center rounded-md px-3 text-sm font-medium text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900 disabled:opacity-50'
            >
              {t('paymentMethodPage.gateways.reset')}
            </button>
          )}
        </div>
        {editable && (
          <button
            type='submit'
            disabled={save.isPending || invalid || noneTaking}
            className='inline-flex h-10 items-center justify-center rounded-md bg-brand-purple px-5 text-sm font-semibold text-white transition-colors hover:bg-brand-purple-deep disabled:opacity-50'
          >
            {save.isPending ? t('paymentMethodPage.form.saving') : t('paymentMethodPage.gateways.save')}
          </button>
        )}
      </div>
    </form>
  )
}

/** One gateway: name, weight and switch on the first line; its limits and fee below. */
function GatewayRow({
  row,
  status,
  methodFee,
  invalidWeight,
  invalidLimit,
  invalidFee,
  editable,
  onChange,
}: {
  row: Row
  status?: PaymentMethodGatewayStatus
  /** The method's own fee, as text: what the gateway charges when its fee is left empty. */
  methodFee: string
  invalidWeight: boolean
  invalidLimit: boolean
  invalidFee: boolean
  editable: boolean
  onChange: (patch: Partial<Row>) => void
}) {
  const { t } = useTranslation('common')
  const name = status?.name ?? row.gateway
  const defaultMin = status?.default_min_amount ?? 0
  const defaultMax = status?.default_max_amount ?? 0
  const smallLabel = 'text-[11px] font-medium text-slate-500'

  return (
    <li className='space-y-3 py-4'>
      <div className='flex flex-wrap items-center gap-x-4 gap-y-2'>
        <div className='min-w-0 flex-1 space-y-0.5'>
          <div className='flex flex-wrap items-center gap-1.5'>
            <span className={cn('font-semibold', row.isActive ? 'text-slate-900' : 'text-slate-500')}>{name}</span>
            {status && !status.configured && (
              <span
                title={t('paymentMethodPage.gateways.notConfiguredHint')}
                className='bg-amber-50 px-1.5 py-0.5 font-display text-[10px] font-semibold uppercase tracking-[0.12em] text-amber-700 hud-clip-sm'
              >
                {t('paymentMethodPage.gateways.notConfigured')}
              </span>
            )}
            {status?.resting_until && (
              <span
                title={t('paymentMethodPage.gateways.restingHint')}
                className='inline-flex items-center gap-1 bg-rose-50 px-1.5 py-0.5 font-display text-[10px] font-semibold uppercase tracking-[0.12em] text-rose-700 hud-clip-sm'
              >
                <Hourglass className='size-3' aria-hidden />
                {t('paymentMethodPage.gateways.resting', { time: formatBackendDateTime(status.resting_until, 'HH:mm') })}
              </span>
            )}
          </div>
          <p className='text-[11px] tabular-nums text-slate-400'>
            {t('paymentMethodPage.gateways.defaultLimit', { range: rangeText(defaultMin, defaultMax, t) })}
          </p>
        </div>
        <label className='flex items-center gap-2'>
          <span className={smallLabel}>{t('paymentMethodPage.gateways.weight')}</span>
          <Input
            type='number'
            inputMode='numeric'
            min={0}
            max={MAX_GATEWAY_WEIGHT}
            step={1}
            value={row.weight}
            disabled={!editable}
            aria-invalid={invalidWeight}
            aria-label={t('paymentMethodPage.gateways.weightOf', { name })}
            onChange={(e) => onChange({ weight: e.target.value })}
            className={cn(hudInputClass, 'h-9 w-20 tabular-nums')}
          />
        </label>
        <Switch
          checked={row.isActive}
          disabled={!editable}
          onCheckedChange={(checked) => onChange({ isActive: checked })}
          aria-label={t('paymentMethodPage.gateways.activeOf', { name })}
          title={t('paymentMethodPage.gateways.active')}
          className='data-[state=checked]:bg-emerald-500'
        />
      </div>

      <div className='grid grid-cols-2 gap-3 sm:grid-cols-4'>
        <label className='space-y-1'>
          <span className={smallLabel}>{t('paymentMethodPage.gateways.min')}</span>
          <Input
            inputMode='numeric'
            value={row.minAmount}
            placeholder={String(defaultMin)}
            disabled={!editable}
            aria-invalid={invalidLimit}
            aria-label={t('paymentMethodPage.gateways.minOf', { name })}
            onChange={(e) => onChange({ minAmount: e.target.value })}
            className={cn(hudInputClass, 'h-9 tabular-nums')}
          />
        </label>
        <label className='space-y-1'>
          <span className={smallLabel}>{t('paymentMethodPage.gateways.max')}</span>
          <Input
            inputMode='numeric'
            value={row.maxAmount}
            placeholder={defaultMax > 0 ? String(defaultMax) : t('paymentMethodPage.limitNone')}
            disabled={!editable}
            aria-invalid={invalidLimit}
            aria-label={t('paymentMethodPage.gateways.maxOf', { name })}
            onChange={(e) => onChange({ maxAmount: e.target.value })}
            className={cn(hudInputClass, 'h-9 tabular-nums')}
          />
        </label>
        <label className='space-y-1'>
          <span className={smallLabel}>{t('paymentMethodPage.gateways.feePercent')}</span>
          <Input
            inputMode='decimal'
            value={row.feePercent}
            placeholder='—'
            // One of the two: a fixed fee typed leaves no room for a percentage.
            disabled={!editable || (row.feeFixed.trim() !== '' && row.feePercent.trim() === '')}
            aria-invalid={invalidFee}
            aria-label={t('paymentMethodPage.gateways.feePercentOf', { name })}
            onChange={(e) => onChange({ feePercent: e.target.value })}
            className={cn(hudInputClass, 'h-9 tabular-nums')}
          />
        </label>
        <label className='space-y-1'>
          <span className={smallLabel}>{t('paymentMethodPage.gateways.feeFixed')}</span>
          <Input
            inputMode='numeric'
            value={row.feeFixed}
            placeholder='—'
            disabled={!editable || (row.feePercent.trim() !== '' && row.feeFixed.trim() === '')}
            aria-invalid={invalidFee}
            aria-label={t('paymentMethodPage.gateways.feeFixedOf', { name })}
            onChange={(e) => onChange({ feeFixed: e.target.value })}
            className={cn(hudInputClass, 'h-9 tabular-nums')}
          />
        </label>
      </div>
      {row.feePercent.trim() === '' && row.feeFixed.trim() === '' && (
        <p className='text-[11px] text-slate-400'>{t('paymentMethodPage.gateways.methodFeeHint', { fee: methodFee })}</p>
      )}
    </li>
  )
}

type TFn = (key: string, options?: Record<string, unknown>) => string

/** A range of amounts as people read it: "Rp1.000 – Rp9.999", "Rp10.000 ke atas". */
function rangeText(from: number, to: number | null, t: TFn): string {
  if (to === null || to <= 0) return t('paymentMethodPage.gateways.rangeFrom', { from: formatCurrency(from) })
  return `${formatCurrency(from)} – ${formatCurrency(to)}`
}

/** ranges, with the amounts below the first one that some gateway offering the method takes shown as a gap. */
function withLeadingGap(ranges: SplitRange[], lowest: number): SplitRange[] {
  if (ranges.length === 0 || !(lowest < ranges[0].from)) return ranges
  return [{ from: lowest, to: ranges[0].from - 1, shares: [] }, ...ranges]
}

/** How new payments are spread, per range of product prices. */
function SplitTable({ ranges }: { ranges: SplitRange[] }) {
  const { t } = useTranslation('common')
  if (ranges.length === 0) return null
  return (
    <section className='space-y-2'>
      <p className={hudLabelClass}>{t('paymentMethodPage.gateways.split')}</p>
      <ul className='divide-y divide-slate-100 rounded-md border border-slate-200'>
        {ranges.map((r) => (
          <li key={r.from} className='flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 px-3 py-2 text-sm'>
            <span className='font-medium tabular-nums text-slate-700'>{rangeText(r.from, r.to, t)}</span>
            {r.shares.length === 0 ? (
              <span className='text-xs text-rose-600'>{t('paymentMethodPage.gateways.splitGap')}</span>
            ) : (
              <span className='text-right text-slate-800'>
                {r.shares.map((sh, i) => (
                  <span key={sh.gateway}>
                    {i > 0 && <span className='text-slate-300'> · </span>}
                    {sh.name}{' '}
                    <span className='font-semibold tabular-nums'>
                      {sh.percent === null ? t('paymentMethodPage.gateways.backup') : `${sh.percent}%`}
                    </span>
                    {sh.note && <span className='text-xs text-slate-500'> ({sh.note})</span>}
                  </span>
                ))}
              </span>
            )}
          </li>
        ))}
      </ul>
    </section>
  )
}
