import axios from 'axios'
import slugify from 'slugify'

import { api } from '@/api/axios'

/** How a download ended: saved as a file, or (an image from elsewhere) opened in a new tab to save from there. */
export type ImageDownloadResult = 'saved' | 'opened'

/** Why the backend could not hand the image over. */
export type ImageDownloadError = 'notFound' | 'failed'

const EXT_BY_TYPE: Record<string, string> = {
  'image/jpeg': '.jpg',
  'image/png': '.png',
  'image/webp': '.webp',
  'image/svg+xml': '.svg',
  'image/gif': '.gif',
  'image/avif': '.avif',
}

/**
 * Saves the image at url. Images of our storage come through the API (GET /upload/download): the
 * storage sends no CORS headers, so the browser can't read them itself. Anything else is read
 * directly when its host allows it, or opened in a new tab.
 *
 * Throws an ImageDownloadError when the backend refuses an image of our storage.
 */
export async function downloadImage(url: string, name?: string): Promise<ImageDownloadResult> {
  try {
    const res = await api.get<Blob>('/upload/download', { params: { url }, responseType: 'blob' })
    saveBlob(res.data, fileName(url, res.data.type, name))
    return 'saved'
  } catch (err) {
    const status = axios.isAxiosError(err) ? err.response?.status : undefined
    // 400: not an image of our storage (e.g. a supplier's), or one too large to pass through the
    // API; both are read directly below. Anything else is the backend's final answer.
    if (status !== 400) throw (status === 404 ? 'notFound' : 'failed') satisfies ImageDownloadError
  }

  try {
    const res = await fetch(url, { mode: 'cors', credentials: 'omit' })
    if (!res.ok) throw new Error(String(res.status))
    const blob = await res.blob()
    saveBlob(blob, fileName(url, blob.type, name))
    return 'saved'
  } catch {
    window.open(url, '_blank', 'noopener,noreferrer')
    return 'opened'
  }
}

/** name as a file name (slugified) with the image's extension; the URL's own file name without a name. */
function fileName(url: string, type: string, name?: string): string {
  const base = urlFileName(url)
  const ext = EXT_BY_TYPE[type] ?? extOf(base) ?? ''
  const slug = name ? slugify(name, { lower: true, strict: true }) : ''
  if (slug) return slug + ext
  return base || `image${ext}`
}

function urlFileName(url: string): string {
  try {
    return decodeURIComponent(new URL(url, window.location.href).pathname.split('/').pop() ?? '')
  } catch {
    return ''
  }
}

function extOf(file: string): string | undefined {
  const dot = file.lastIndexOf('.')
  return dot > 0 ? file.slice(dot).toLowerCase() : undefined
}

function saveBlob(blob: Blob, name: string) {
  const href = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = href
  a.download = name
  document.body.appendChild(a)
  a.click()
  a.remove()
  // Some browsers start the save after click() returns.
  setTimeout(() => URL.revokeObjectURL(href), 10_000)
}
