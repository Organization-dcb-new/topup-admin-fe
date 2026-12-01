import type { PaginationMeta } from './game'

/** What the backend did with one Paylabs notification. */
export type CallbackOutcome = 'PROCESSED' | 'DUPLICATE' | 'FAILED' | 'REJECTED' | 'UNAVAILABLE'
export const CALLBACK_OUTCOMES: CallbackOutcome[] = ['PROCESSED', 'DUPLICATE', 'FAILED', 'REJECTED', 'UNAVAILABLE']

/** Paylabs' own order status: 01 pending, 02 success, 09 failed. */
export type PaylabsStatus = '01' | '02' | '09'
export const PAYLABS_STATUSES: PaylabsStatus[] = ['02', '01', '09']

/** One notification Paylabs sent, as GET /payment-callback/logs returns it. */
export interface PaymentCallbackLog {
  id: string
  gateway: string
  /** Read from merchantTradeNo; null when that isn't one of our orders. */
  order_id: string | null
  /** The transaction of that order; null when there is none. */
  payment_id: string | null
  payment_number: string
  payment_status: string
  request_id: string
  merchant_trade_no: string
  platform_trade_no: string
  payment_type: string
  status: string
  amount: number
  outcome: CallbackOutcome | string
  error_message: string
  /** False for REJECTED (bad signature) and UNAVAILABLE; the order fields are then unverified. */
  signature_valid: boolean
  /** errCode we replied with: "0" stops Paylabs' retries, "1" asks for one. Empty when we answered with an HTTP error. */
  ack_code: string
  http_status: number
  duration_ms: number
  /** RFC3339. */
  created_at: string
}

/** GET /payment-callback/logs/:id: the request as received and our reply. */
export interface PaymentCallbackLogDetail extends PaymentCallbackLog {
  client_ip: string
  headers: Record<string, string>
  body: string
  /** `body` decoded; null when it isn't JSON. */
  body_json: unknown
  reply: string
  reply_json: unknown
}

export interface PaymentCallbackLogFilters {
  page: number
  limit: number
  search?: string
  outcome?: string
  status?: string
  orderId?: string
  /** `yyyy-MM-dd` in WIB; the end day is included. */
  startDate?: string
  endDate?: string
}

export type ProviderLogResult = 'SENT' | 'SUCCESS' | 'FAILED'
export type ProviderLogOperation = 'CREATE_ORDER' | 'CHECK_STATUS' | 'CALLBACK'
export const PROVIDER_LOG_OPERATIONS: ProviderLogOperation[] = ['CREATE_ORDER', 'CHECK_STATUS', 'CALLBACK']
export type ProviderLogType = 'REQUEST_TO_PROVIDER' | 'RESPONSE_FROM_PROVIDER' | 'CALLBACK_FROM_PROVIDER'

/** One exchange with the supplier about an order, as GET /provider-order-logs returns it. */
export interface ProviderOrderLog {
  id: string
  order_id: string | null
  payment_id: string | null
  payment_number: string
  /** The supplier's order id (TID). */
  provider_order_id: string
  provider_name: string
  log_type: ProviderLogType | string
  operation: ProviderLogOperation | string
  http_status_code: number
  /** Raw flag; prefer `result`, which also counts an HTTP 200 carrying an error code as failed. */
  is_success: boolean
  error_message: string
  response_time_ms: number
  /** The supplier's `code`, e.g. SUCCESS or USER_ID_EMPTY. */
  provider_code: string
  /** The supplier's order status, e.g. PENDING, SUCCESS or REFUNDED. */
  provider_status: string
  result: ProviderLogResult | string
  /** RFC3339. */
  created_at: string
}

export interface ProviderOrderLogDetail extends ProviderOrderLog {
  request_payload: unknown
  response_payload: unknown
}

export interface ProviderOrderLogFilters {
  page: number
  limit: number
  search?: string
  operation?: string
  result?: string
  orderId?: string
  startDate?: string
  endDate?: string
}

/** The dashboard takes the list's filters, without paging. */
export type ProviderOrderLogDashboardFilters = Omit<ProviderOrderLogFilters, 'page' | 'limit'>

/** One WIB day of logs (YYYY-MM-DD); only days that have logs are sent. */
export interface ProviderDailyCount {
  date: string
  sent: number
  success: number
  failed: number
}

/** GET /provider-order-logs/dashboard: the sums of the logs the list's filters match. */
export interface ProviderOrderLogDashboard {
  total: number
  /** How many of our orders the logs are about. */
  orders: number
  by_type: Record<ProviderLogType, number>
  by_result: Record<ProviderLogResult, number>
  /** SUCCESS out of SUCCESS + FAILED, in percent; null when nothing was answered. */
  success_rate: number | null
  /** Round trips of our requests to the supplier, in ms. */
  response_time_ms: { avg: number | null; p95: number | null; max: number | null }
  /** Busiest first. */
  operations: { operation: ProviderLogOperation | string; total: number; success: number; failed: number; avg_response_ms: number | null }[]
  /** Why logs failed, most frequent first (at most 10): the supplier's code, "HTTP <status>", NO_RESPONSE, CALLBACK_NOT_APPLIED or OTHER. */
  failure_codes: { code: string; count: number }[]
  /** Oldest first. */
  daily: ProviderDailyCount[]
  /** RFC3339, null when none. */
  last_log_at: string | null
  last_callback_at: string | null
}

export interface ProviderTransaction {
  id: string
  product_name: string
  note: string
  status: string
  voucher_code: string
}

/** POST /provider-order-logs/orders/:order_id/check-status: the supplier's live answer. */
export interface ProviderOrderStatus {
  order_id: string
  provider_name: string
  provider_order_id: string
  /** SUCCESS, or an error code such as TID_NOT_FOUND. */
  code: string
  status: string
  transactions: ProviderTransaction[] | null
  checked_at: string
  /** Our order's status after the check. */
  order_status: string
  /** True when the check settled the order: LapakGaming had finished one still PROCESSING here. */
  order_updated: boolean
}

/**
 * How Paylabs' answer stands against the payment here (topup-be dto.PaylabsCheck*):
 * UPDATED applied to a PENDING payment; IN_SYNC agrees; CONFLICT disagrees and was left alone (e.g. paid
 * at Paylabs, EXPIRED here); MISMATCH amount or type differ, refused; NOT_APPLIED could not be applied
 * now; PAYLABS_ERROR Paylabs answered an error code instead of the order.
 */
export type PaylabsCheckOutcome = 'UPDATED' | 'IN_SYNC' | 'CONFLICT' | 'MISMATCH' | 'NOT_APPLIED' | 'PAYLABS_ERROR'

/** POST /payment-callback/orders/:order_id/check-status: Paylabs' answer to a status inquiry. */
export interface PaylabsOrderStatus {
  order_id: string
  payment_type: string
  merchant_trade_no: string
  platform_trade_no: string
  /** "0" when Paylabs answered with the order, else its error code (orderExpired, …). */
  err_code: string
  err_code_des?: string
  /** 01 pending, 02 paid, 09 failed; empty with an error code. */
  status: string
  amount?: string
  total_trans_fee?: string
  vat_fee?: string
  rrn?: string
  /** The bank or wallet the buyer paid with, and the merchant's QRIS id; read from paymentMethodInfo too. */
  issuer_id?: string
  nmid?: string
  created_at?: string
  paid_at?: string
  expires_at?: string
  checked_at: string
  payment_status_before: string
  /** The payment's status after the inquiry. */
  payment_status: string
  payment_updated: boolean
  outcome: PaylabsCheckOutcome
  outcome_detail?: string
  /** The payment's expiry here, from checkout; for answers without one (orderExpired). */
  payment_expires_at?: string
  /** Paylabs' whole answer (every field it sent) without the payer's name, phone and account number. */
  paylabs_answer?: Record<string, unknown>
}

export interface ListResponse<T> {
  message: string
  data: T[]
  meta: PaginationMeta
}
