import type { ElementType } from 'react'
import {
  PiArrowsClockwiseDuotone,
  PiFileArrowDownDuotone,
  PiPlusCircleDuotone,
} from 'react-icons/pi'

import { PERM, type Permission } from '@/constants/permissions'
import { actionPath } from '@/hooks/useUrlIntent'

/**
 * Words admins search with that aren't in a menu's name, keyed by menu path. Both languages,
 * plus the backend's and suppliers' own terms, since that's what shows up in tickets and chats.
 */
export const MENU_KEYWORDS: Record<string, string[]> = {
  '/': ['home', 'beranda', 'overview', 'statistik', 'stats', 'kpi', 'grafik', 'chart', 'omzet', 'revenue'],
  '/transactions': ['payment', 'pembayaran', 'invoice', 'trx', 'no pembayaran', 'payment number', 'refund', 'retry'],
  '/cashflow': ['arus kas', 'kas', 'cash', 'keuangan', 'finance', 'pemasukan', 'pengeluaran', 'income', 'saldo'],
  '/orders': ['order', 'order item', 'voucher', 'item'],
  '/customers': ['customer', 'buyer', 'pembeli', 'member', 'akun', 'account', 'user storefront'],
  '/payment-callbacks': ['paylabs', 'callback', 'webhook', 'notifikasi', 'notification', 'trade no', 'request id'],
  '/provider-order-logs': ['supplier', 'lapakgaming', 'tid', 'fulfilment', 'fulfillment', 'order log'],
  '/banners': ['slider', 'carousel', 'hero', 'gambar', 'image', 'promo'],
  '/announcements': ['announcement', 'info', 'notice', 'broadcast', 'popup'],
  '/shows': ['show', 'event', 'etalase', 'section', 'homepage', 'urutan', 'order game'],
  '/blog': ['blog', 'article', 'post', 'berita', 'news', 'seo'],
  '/games': ['permainan', 'title', 'judul', 'thumbnail', 'markup'],
  '/products': ['product', 'sku', 'item', 'harga', 'price', 'nominal', 'denom', 'diamond'],
  '/category-product': ['category', 'kategori'],
  '/anomaly': ['anomaly', 'harga aneh', 'minus', 'rugi', 'loss', 'margin negatif'],
  '/input': ['field', 'form', 'user id', 'zone id', 'server id', 'checkout'],
  '/products/callback-logs': ['callback produk', 'price update', 'sync harga', 'perubahan harga'],
  '/payment-methods': ['payment method', 'channel', 'kanal', 'qris', 'va', 'virtual account', 'ewallet', 'gateway', 'fee'],
  '/payment-methods-categories': ['payment category', 'grup pembayaran'],
  '/provider': ['provider', 'supplier', 'vendor', 'lapakgaming', 'saldo', 'balance', 'region'],
  '/supplier-catalog': ['catalog', 'katalog', 'brand', 'mapping', 'stok', 'stock', 'lapakgaming'],
  '/referral-codes': ['referral', 'kode', 'code', 'promo', 'affiliate', 'komisi', 'commission'],
  '/2fa-setup': ['otp', 'authenticator', 'mfa', 'two factor', 'google authenticator'],
  '/maintenances': ['maintenance', 'perbaikan', 'downtime', 'jadwal', 'schedule'],
  '/transaction-stop': ['stop', 'pause', 'hentikan', 'kill switch', 'darurat', 'emergency', 'tutup toko'],
  '/admin': ['admin', 'staff', 'operator', 'akun admin', 'team', 'tim'],
  '/roles': ['role', 'akses', 'permission', 'izin', 'rbac', 'hak akses'],
  '/admin-logs': ['audit', 'riwayat admin', 'history', 'jejak'],
  '/activity-logs': ['activity', 'audit', 'request log', 'ip', 'endpoint'],
}

/** Words that mean "make a new one", in both languages. */
const CREATE_KEYWORDS = ['tambah', 'buat', 'baru', 'add', 'new', 'create']

export interface PaletteAction {
  id: string
  /** Label key under `commandPalette.actions`. */
  labelKey: string
  icon: ElementType
  /** The page and the `?action=` it opens with. */
  to: string
  /** The menu path it belongs to, for the trail next to the label. */
  page: string
  /** All of these: the page's own and the action's. */
  permissions: Permission[]
  keywords: string[]
}

function create(
  id: string,
  labelKey: string,
  page: string,
  permissions: Permission[],
  keywords: string[] = []
): PaletteAction {
  return {
    id,
    labelKey,
    icon: PiPlusCircleDuotone,
    to: actionPath(page, 'create'),
    page,
    permissions,
    keywords: [...CREATE_KEYWORDS, ...keywords],
  }
}

/** Shortcuts into a page's dialogs; each page opens it from `?action=` (see useUrlIntent). */
export const PAGE_ACTIONS: PaletteAction[] = [
  create('create-game', 'createGame', '/games', [PERM.gameView, PERM.gameCreate]),
  {
    id: 'sync-games',
    labelKey: 'syncGames',
    icon: PiArrowsClockwiseDuotone,
    to: actionPath('/games', 'sync'),
    page: '/games',
    permissions: [PERM.gameView, PERM.gameSync],
    keywords: ['sync', 'sinkron', 'import', 'lapakgaming', 'supplier', 'tarik'],
  },
  create('create-category-product', 'createCategoryProduct', '/category-product', [
    PERM.categoryProductView,
    PERM.categoryProductCreate,
  ]),
  create('create-payment-method', 'createPaymentMethod', '/payment-methods', [
    PERM.paymentMethodView,
    PERM.paymentMethodCreate,
  ]),
  create('create-payment-category', 'createPaymentCategory', '/payment-methods-categories', [
    PERM.paymentCategoryView,
    PERM.paymentCategoryCreate,
  ]),
  create('create-banner', 'createBanner', '/banners', [PERM.bannerView, PERM.bannerCreate]),
  create('create-announcement', 'createAnnouncement', '/announcements', [
    PERM.announcementView,
    PERM.announcementCreate,
  ]),
  create('create-show', 'createShow', '/shows', [PERM.showView, PERM.showCreate]),
  create('create-blog', 'createBlog', '/blog', [PERM.blogView, PERM.blogCreate], ['tulis', 'write']),
  create('create-maintenance', 'createMaintenance', '/maintenances', [
    PERM.maintenanceView,
    PERM.maintenanceCreate,
  ], ['jadwal', 'schedule']),
  create('create-referral', 'createReferral', '/referral-codes', [PERM.referralView, PERM.referralCreate]),
  create('create-admin', 'createAdmin', '/admin', [PERM.adminView, PERM.adminCreate], ['invite', 'undang']),
  // The role editor is its own page, so it needs no `?action=`.
  { ...create('create-role', 'createRole', '/roles', [PERM.roleCreate]), to: '/roles/new' },
  {
    id: 'export-transactions',
    labelKey: 'exportTransactions',
    icon: PiFileArrowDownDuotone,
    to: actionPath('/transactions', 'export'),
    page: '/transactions',
    permissions: [PERM.transactionView, PERM.transactionExport],
    keywords: ['export', 'ekspor', 'csv', 'excel', 'download', 'unduh', 'laporan', 'report'],
  },
]
