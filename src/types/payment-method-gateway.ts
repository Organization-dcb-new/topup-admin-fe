/** One payment gateway offering a payment method, as GET /payment-methods/:id/gateways returns it. */
export interface PaymentMethodGatewayStatus {
  /** The gateway's code, e.g. `paylabs`. */
  gateway: string
  name: string
  /** False when the gateway's keys are not set on the server: it takes no payment. */
  configured: boolean
  /** Its share against the other active gateways' weights; 0 makes it a backup only. */
  weight: number
  is_active: boolean
  /** The share of the method's new payments it takes now (0–100). */
  share_percent: number
  /** The totals it takes for the method now (0 is no bound): the admin's where set, else the default. */
  min_amount: number
  max_amount: number
  /** The totals the gateway takes by default, as its integration says. */
  default_min_amount: number
  default_max_amount: number
  /** The totals an admin set in place of the default; null keeps the default. */
  min_amount_set: number | null
  max_amount_set: number | null
  /** The fee the buyer pays through it (both parts apply): its own where set, else the method's. */
  fee_percentage: number
  fee_fixed: number
  /** The fee an admin set for it; both null charge the method's fee. */
  fee_percentage_set: number | null
  fee_fixed_set: number | null
  /** Set while the gateway is left out of checkout after failing several times in a row (RFC 3339). */
  resting_until?: string
}

/** GET /payment-methods/:id/gateways: how a method's new payments are spread over its gateways. */
export interface PaymentMethodGateways {
  payment_method_id: string
  method: string
  /** True when the method has weights; false, every payment goes to `default_gateway`. */
  weighted: boolean
  default_gateway: string
  gateways: PaymentMethodGatewayStatus[]
}

/** PUT /payment-methods/:id/gateways. An empty list sends the method back to its default gateway. */
export interface PaymentMethodGatewaysPayload {
  /**
   * min_amount / max_amount null keep the gateway's default totals; max_amount 0 is no upper bound.
   * fee_percentage / fee_fixed both null charge the method's fee.
   */
  gateways: {
    gateway: string
    weight: number
    is_active: boolean
    min_amount: number | null
    max_amount: number | null
    fee_percentage: number | null
    fee_fixed: number | null
  }[]
}

/** The highest weight the backend takes. */
export const MAX_GATEWAY_WEIGHT = 100
