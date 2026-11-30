import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import toast from 'react-hot-toast'
import { Download, Loader2 } from 'lucide-react'

import { downloadImage, type ImageDownloadError } from '@/lib/download-image'
import { cn } from '@/lib/utils'

/** Same frame as the pages' edit/delete icon buttons. */
const rowButtonClass =
  'grid size-8 shrink-0 place-items-center text-slate-400 hud-clip-sm transition-colors hover:bg-brand-purple/10 hover:text-brand-purple focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-brand-purple/40 disabled:cursor-wait'

/** Over an image: a white chip that stays readable on any picture. */
const overlayButtonClass =
  'grid size-8 shrink-0 place-items-center bg-white/95 text-slate-700 shadow-sm ring-1 ring-slate-900/10 hud-clip-sm transition-colors hover:bg-white hover:text-brand-purple focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-purple/60 disabled:cursor-wait'

interface ImageDownloadButtonProps {
  /** The stored image; nothing is shown without one. */
  url?: string | null
  /** What the image shows, e.g. the game's name: names the saved file and the button's label. */
  name?: string
  /** `row` sits with the edit/delete icon buttons, `overlay` on top of the image. */
  variant?: 'row' | 'overlay'
  className?: string
}

/** Saves a stored image as a file (see downloadImage). */
export function ImageDownloadButton({ url, name, variant = 'row', className }: ImageDownloadButtonProps) {
  const { t } = useTranslation('common')
  const [busy, setBusy] = useState(false)
  if (!url) return null

  const label = name ? t('imageDownload.buttonNamed', { name }) : t('imageDownload.button')

  const onClick = async () => {
    setBusy(true)
    try {
      if ((await downloadImage(url, name)) === 'opened') toast(t('imageDownload.openedInTab'), { id: 'image-download' })
    } catch (err) {
      const reason: ImageDownloadError = err === 'notFound' ? 'notFound' : 'failed'
      toast.error(t(`imageDownload.errors.${reason}`), { id: 'image-download' })
    } finally {
      setBusy(false)
    }
  }

  return (
    <button
      type='button'
      onClick={(e) => {
        // Inside clickable cards and dropzones: saving must not also open or replace the image.
        e.stopPropagation()
        void onClick()
      }}
      disabled={busy}
      aria-label={label}
      title={label}
      className={cn(variant === 'overlay' ? overlayButtonClass : rowButtonClass, className)}
    >
      {busy ? <Loader2 className='size-4 animate-spin' aria-hidden /> : <Download className='size-4' aria-hidden />}
    </button>
  )
}
