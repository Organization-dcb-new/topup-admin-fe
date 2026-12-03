/**
 * How a method's new payments are spread over its gateways, per range of totals: what checkout's router
 * does (topup-be services.GatewayRouter), computed here so the admin sees it while editing.
 *
 * A gateway takes a total only between its own min and max, and the method's own min and max narrow
 * every gateway. In a range several gateways take, the weights share it; weight 0 is a backup. A range
 * no gateway takes is a gap: the method is not offered for those totals.
 */

export interface SplitGateway {
  gateway: string
  name: string
  weight: number
  /** 0 is no lower bound. */
  min: number
  /** 0 is no upper bound. */
  max: number
}

export interface SplitShare {
  gateway: string
  name: string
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
