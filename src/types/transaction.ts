import type { PaginationMeta } from './game'

export interface PaymentGuide {
  en: string;
  id: string;
}

export interface Payment {
  id: string;
  payment_number: string;
  order_id: string;
  amount: number;
  status: 'PENDING' | 'PAID' | 'FAILED' | 'PROCESSING' | 'EXPIRED';
  payment_method_id: string;
  payment_channel: string;
  status_provider: string;
  payment_url: string;
  qr_code_url: string;
  qr_string: string;
  va_number: string;
  app_name: string;
  /** What moved the payment out of PENDING (NOTIFICATION, STOREFRONT, STATUS_JOB, …); older backends do not send it. */
  settled_by?: string;
  /** Whether a Paylabs notification ever came for the payment; older backends do not send it. */
  notified?: boolean;
  margin: number;
  /** Referral commission on this payment; only in a referral code's detail. */
  earnings?: number;
  guide: PaymentGuide;
  created_at: string;
  /**
   * Which column(s) the list's search matched for this row, e.g. `email` or `rrn` (keys as in
   * `SearchMatchKey`). Only sent while a search is active; older backends never send it.
   */
  matched_by?: string[];
}

/** Columns the transaction search can match a payment on (`matched_by`, an identifier term's `kinds`). */
export type SearchMatchKey =
  | 'payment_id'
  | 'order_id'
  | 'payment_method_id'
  | 'payment_number'
  | 'payment_number_part'
  | 'email'
  | 'phone'
  | 'player_id'
  | 'rrn'
  | 'va_number'
  | 'tid'
  | 'ip'
  | 'referral_code'
  | 'gateway_ref'
  | 'amount'
  | 'game'
  | 'product_sku'

export type SearchTermType =
  | 'identifier'
  | 'status'
  | 'order_status'
  | 'method'
  | 'date'
  | 'amount'
  | 'no_callback'
  | 'text'
  | 'incomplete'

/** One thing the backend understood in the search box, e.g. a status word or an email. */
export interface SearchTerm {
  /** Newer backends may add types; render unknown ones by their value. */
  type: SearchTermType | (string & {})
  /**
   * identifier: the normalised identifier; status/order_status/method: an upper-case code; date:
   * `YYYY-MM-DD..YYYY-MM-DD` (inclusive, WIB); amount: a number; no_callback: "true"; text: the words;
   * incomplete: what was typed only in part ("email").
   */
  value: string
  /** The exact pieces of the typed text this term came from; deleting them from the box removes the term. */
  tokens: string[]
  /** identifier: the columns tried. */
  kinds?: string[]
  /** amount: how the amount compares. */
  op?: '=' | '>=' | '<=' | '>' | '<'
  /** date: the named period, or `range` for typed dates. */
  name?: 'today' | 'yesterday' | 'this_week' | 'this_month' | 'last_7_days' | 'last_30_days' | 'range' | (string & {})
}

/** How the backend read the search box (`meta.search`); older backends do not send it. */
export interface TransactionSearchMeta {
  terms: SearchTerm[]
  /** A payment id: exactly one payment matched, on a unique identifier. Enter opens it. */
  jump_to?: string
  /** No results inside the date range, but this many without it. */
  outside_range?: number
  /** No results: the closest game name, and the whole search rewritten with it. */
  suggestion?: { game: string; search: string }
}

export interface TransactionPaginationMeta extends PaginationMeta {
  total_volume?: number
  total_paid_count?: number
  total_margin?: number
  success_rate?: number
  /** Opaque keyset cursor for the page after this one; sent back as `cursor`. Older backends do not send it. */
  next_cursor?: string
  search?: TransactionSearchMeta
}

/** GET /transactions/search-stats: how the list's search was used, as counts only (no query text is stored). */
export interface TransactionSearchStats {
  days: number
  searches: number
  zero_results: number
  /** What kind of thing was searched for (uuid, email, text, …), most searched first. */
  classes: { class: string; searches: number; zero_results: number }[]
}

export interface PaymentResponse {
  data: Payment[];
  message: string;
  meta: TransactionPaginationMeta;
  status: string;
}

/**
 * Every payment status the backend can send. `Payment['status']` keeps the common ones (other pages key
 * maps by it), so treat incoming values as this wider union and expect unknown strings too.
 */
export type TransactionStatus = Payment['status'] | 'WAITING' | 'REFUNDED' | 'FULFILMENT_FAILED'

/**
 * Fulfilment status of the order behind a payment. `FULFILMENT_FAILED`: the buyer paid, but placing the
 * order with the supplier failed; it waits for an admin to send it again.
 */
export type OrderFulfilmentStatus =
  | 'PENDING'
  | 'PAID'
  | 'PROCESSING'
  | 'COMPLETED'
  | 'FAILED'
  | 'FULFILMENT_FAILED'
  | 'EXPIRED'
  | 'REFUNDED'

/** GET /transactions query; dates are `yyyy-MM-dd HH:mm:ss` and the backend reads them as UTC. */
export interface TransactionListFilters {
  page: number
  limit: number
  search?: string
  startDate?: string
  endDate?: string
  gameId?: string
  paymentMethodId?: string
  status?: string
  /** Amount at least this much. */
  priceAbove?: string
  /** Amount at most this much. */
  priceBelow?: string
  /** Amount exactly this much. */
  price?: string
  /** Only paid Paylabs payments whose callback never came (the status query settled them). */
  noCallback?: boolean
  /** The previous page's `meta.next_cursor`: read the page right after it instead of using an offset. */
  cursor?: string
}

/** GET /transactions/export-csv query. */
export interface TransactionExportFilters {
  startDate?: string
  endDate?: string
  status?: string
  paymentMethodId?: string
}

export interface TransactionDetailOrderItem {
  id: string
  product_id: string
  product_name: string
  product_sku: string
  quantity: number
  unit_price: number
  subtotal: number
  voucher_code: string
  /** The supplier's raw fulfilment status, e.g. SUCCESS or USER_ID_EMPTY. Older backends do not send it. */
  status_provider?: string
  /** The supplier's order id (TID). */
  provider_order_id?: string
  margin?: number
}

export interface TransactionDetailOrder {
  id: string
  order_number: string
  status: string
  total_amount: number
  created_at: string
  customer_email: string
  ip_address: string
  /** The account fields the customer typed at checkout, e.g. user_id and zone_id. */
  meta_data: Record<string, unknown> | null
  /** The provider's order reference. */
  tid: string
  /** The order's supplier timeline; older backends do not send it. */
  timeline?: OrderTimeline
  /** The buyer's phone from checkout: masked here, in full through the reveal. */
  customer_phone?: string
}

/** What settled a payment or a supplier order (topup-be entities.SettledBy*). */
export type SettledBy = 'NOTIFICATION' | 'STOREFRONT' | 'STATUS_JOB' | 'ADMIN_CHECK' | 'PLACING' | 'CALLBACK' | 'RECOVERY_JOB'

/** A payment's timeline. Times are RFC3339 in WIB, left out until they happen. */
export interface PaymentTimeline {
  /** The deadline Paylabs gave at checkout. */
  expires_at?: string
  /** Signed Paylabs notifications for the payment, retries included. */
  first_notified_at?: string
  last_notified_at?: string
  /** The last status query to Paylabs, and its answer: 01, 02, 09, an errCode, or UNREACHABLE. */
  last_checked_at?: string
  last_check_result?: string
  /** When the buyer paid, as Paylabs reports it (successTime). */
  paid_at?: string
  /** When the payment left PENDING here, and what moved it. */
  settled_at?: string
  settled_by?: SettledBy | string
  rrn?: string
  /** Paylabs' issuerId: the bank or wallet the buyer paid a QRIS with, e.g. 93600008. */
  payer_issuer?: string
  /** The merchant's QRIS id (NMID) the payment went to. */
  nmid?: string
  /** The payer's name from their bank or wallet: masked here, in full through the reveal. */
  payer_name?: string
  pg_fee: number
  pg_vat: number
  /** The receipt email to the buyer: sent, or failed. */
  receipt_emailed_at?: string
  receipt_email_failed_at?: string
}

/**
 * Where the buyer's money went. supplier_cost and net_profit are null until the supplier's price is
 * known; older backends do not send any of it.
 */
export interface TransactionMoney {
  paid: number
  order_subtotal: number
  discount: number
  loyalty_discount: number
  tax: number
  order_total: number
  /** The payment method's fee the buyer paid on top of the order. */
  method_fee: number
  pg_fee: number
  pg_vat: number
  /** What Paylabs passes on: paid − its fee − VAT. */
  received: number
  supplier_cost: number | null
  net_profit: number | null
}

/** One request an admin made about the transaction (GET /transactions/detail/:id/activity). */
export interface TransactionAdminAction {
  /** RFC3339 in WIB. */
  at: string
  actor_email: string
  method: string
  /** The endpoint as registered, e.g. /v1/transactions/detail/:id/reveal. */
  route: string
  status: number
  message?: string
}

/** One move of a payment's status. Moves recorded before 2026-12-01 may lack from_status and source. */
export interface PaymentStatusChange {
  from_status?: string
  to_status: string
  source?: SettledBy | string
  /** RFC3339 in WIB. */
  at: string
}

/** An order's supplier timeline. Times are RFC3339 in WIB, left out until they happen. */
export interface OrderTimeline {
  supplier_sent_at?: string
  /** Times the order was sent to the supplier, admin retries included. */
  supplier_attempts: number
  supplier_accepted_at?: string
  supplier_callback_at?: string
  supplier_last_callback_at?: string
  /** The last Order Status asked, and its status (SUCCESS, PENDING, REFUNDED), error code, or UNREACHABLE. */
  supplier_last_checked_at?: string
  supplier_last_check_result?: string
  supplier_settled_at?: string
  supplier_settled_by?: SettledBy | string
  completed_at?: string
  refunded_at?: string
  /** The order was closed because its payment expired unpaid. */
  expired_at?: string
  /** The voucher email to the buyer: sent, or failed. */
  voucher_emailed_at?: string
  voucher_email_failed_at?: string
}

/**
 * GET /transactions/detail/:id. Margin and provider status sit under `order_item` (older backends only
 * sent them with the list), and the customer's IP, game fields and TID under `order`.
 */
export interface TransactionDetail {
  id: string
  payment_number: string
  order_id: string
  amount: number
  status: string
  payment_method_id: string
  /**
   * Gateway that took the payment: `paylabs`, `artopay`, `angkasapay` (removed 2026-12-08), or `redision` for
   * payments made before the switch to Paylabs. Older backends do not send it.
   */
  gateway?: string
  /** The gateway's own order number (Paylabs), for looking the payment up in its dashboard. */
  gateway_reference?: string
  payment_channel: string
  order_item: TransactionDetailOrderItem
  order: TransactionDetailOrder
  email: string
  sku: string
  payment_url: string
  qr_code_url: string
  qr_string: string
  va_number: string
  guide?: PaymentGuide
  /** RFC3339 in WIB; older backends sent `yyyy-MM-dd HH:mm:ss` in WIB. */
  created_at: string
  /** The payment's timeline; older backends do not send it. */
  timeline?: PaymentTimeline
  /** Every move of the payment's status, oldest first; older backends do not send it. */
  status_trail?: PaymentStatusChange[]
  /** Where the buyer's money went; older backends do not send it. */
  money?: TransactionMoney
}

/**
 * POST /transactions/detail/:id/reveal. The list, detail and export always mask the voucher codes,
 * buyer email, IP and game account; this returns them for one transaction, and the backend logs it.
 */
export interface TransactionReveal {
  voucher_codes: string[]
  customer_email: string
  client_ip: string
  meta_data: Record<string, unknown> | null
  /** The payer's name from their bank or wallet; older backends do not send it. */
  payer_name?: string
  /** The buyer's phone from checkout; older backends do not send it. */
  customer_phone?: string
}

/** What the list knows about a row and the detail endpoint doesn't; passed along as router state. */
export interface TransactionRowState {
  id: string
  margin?: number
  status_provider?: string
  app_name?: string
}
