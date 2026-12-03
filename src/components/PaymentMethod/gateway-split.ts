/**
 * How a method's new payments are spread over its gateways, per range of amounts: what checkout's router
 * does (topup-be services.GatewayRouter), computed here so the admin sees it while editing. The dialog
 * passes product prices: each gateway charges its own fee, so its limits on the total are turned into
 * the prices whose total it takes (priceRange).
 *
 * A gateway takes an amount only between its own min and max, and the method's own min and max narrow
 * every gateway. In a range several gateways take, the weights share it; weight 0 is a backup. A range
 * no gateway takes is a gap: the method is not offered there.
 */

export interface SplitGateway {
  gateway: string
  name: string
  /** Shown next to the gateway's share, e.g. its fee. */
  note?: string
  weight: number
  /** 0 is no lower bound. */
  min: number
  /** 0 is no upper bound. */
  max: number
}

export interface SplitShare {
  gateway: string
  name: string
  note?: string
  /** 0–100, one decimal; null for a backup (weight 0). */
  percent: number | null
}

export interface SplitRange {
  from: number
  /** null is no upper bound. */
  to: number | null
  shares: SplitShare[]
}

export function splitByAmount(gateways: SplitGateway[], methodMin: number, methodMax: number): SplitRange[] {
  const clipped = gateways
    .map((g) => {
      const lo = Math.max(g.min, methodMin)
      const hiG = g.max > 0 ? g.max : Infinity
      const hiM = methodMax > 0 ? methodMax : Infinity
      return { ...g, lo, hi: Math.min(hiG, hiM) }
    })
    .filter((g) => g.lo <= g.hi)
  if (clipped.length === 0) return []

  const start = methodMin > 0 ? methodMin : Math.min(...clipped.map((g) => g.lo))
  const end = Math.max(...clipped.map((g) => g.hi))
  const points = new Set<number>([start])
  for (const g of clipped) {
    if (g.lo > start) points.add(g.lo)
    if (Number.isFinite(g.hi) && g.hi + 1 <= end) points.add(g.hi + 1)
  }
  const sorted = [...points].filter((p) => p <= end).sort((a, b) => a - b)

  const ranges: SplitRange[] = []
  sorted.forEach((from, i) => {
    const next = sorted[i + 1]
    const to = next !== undefined ? next - 1 : Number.isFinite(end) ? end : null
    const members = clipped.filter((g) => g.lo <= from && g.hi >= from)
    const total = members.reduce((sum, g) => sum + (g.weight > 0 ? g.weight : 0), 0)
    const shares = members
      .map((g) => ({
        gateway: g.gateway,
        name: g.name,
        note: g.note,
        percent: g.weight > 0 && total > 0 ? Math.round((g.weight / total) * 1000) / 10 : null,
      }))
      .sort((a, b) => (b.percent ?? -1) - (a.percent ?? -1))
    const prev = ranges[ranges.length - 1]
    if (prev && sameShares(prev.shares, shares)) {
      prev.to = to
    } else {
      ranges.push({ from, to, shares })
    }
  })
  return ranges
}

function sameShares(a: SplitShare[], b: SplitShare[]): boolean {
  return a.length === b.length && a.every((s, i) => s.gateway === b[i].gateway && s.percent === b[i].percent)
}

/**
 * The product prices whose total (price + price × percent% + fixed, rounded) falls between minTotal and
 * maxTotal (0: no bound), as a min and max price (0: no bound). Rounded inward, like checkout's check.
 */
export function priceRange(minTotal: number, maxTotal: number, percent: number, fixed: number): { min: number; max: number } {
  const factor = 1 + percent / 100
  const min = Math.max(0, Math.ceil((minTotal - fixed - 0.5) / factor))
  if (maxTotal <= 0) return { min, max: 0 }
  return { min, max: Math.max(min, Math.floor((maxTotal - fixed + 0.49) / factor)) }
}
