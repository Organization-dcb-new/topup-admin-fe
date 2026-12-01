import { useEffect, useEffectEvent, useMemo, useRef, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { PiMagnifyingGlassDuotone } from 'react-icons/pi'

import { ChangePasswordDialog } from '@/components/Auth/ChangePasswordDialog'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog'
import { usePermissions } from '@/hooks/usePermissions'
import { PaletteBody, type AccountDialog } from './command-palette-body'
import { readRecentPages, useTrackRecentPage } from './recent-pages'
import { findActivePath, visibleMenus } from './sidebar-nav'
import { useSignedInAdmin } from './signed-in-admin'
import { LogoutDialog } from './user-menu'

const IS_MAC = typeof navigator !== 'undefined' && /Mac|iPhone|iPad|iPod/.test(navigator.userAgent)
const SHORTCUT_LABEL = IS_MAC ? '⌘K' : 'Ctrl K'

function isTypingTarget(target: EventTarget | null) {
  if (!(target instanceof HTMLElement)) return false
  return target.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName)
}

/** Another dialog or popover is up; the palette shouldn't open over a half-filled form. */
function otherOverlayOpen() {
  return !!document.querySelector('[role="dialog"][data-state="open"], [role="alertdialog"][data-state="open"]')
}

/**
 * Navbar search: jump to any page the admin may open, run a page's main action, or find a
 * transaction, customer or game. Opens with ⌘K / Ctrl+K, or `/` when not typing.
 */
export function CommandPalette() {
  const { t } = useTranslation('common')
  const navigate = useNavigate()
  const { pathname } = useLocation()
  const { can } = usePermissions()
  const admin = useSignedInAdmin()

  const sections = useMemo(() => visibleMenus(can), [can])
  const activePath = findActivePath(sections, pathname)
  useTrackRecentPage(activePath)

  const [open, setOpen] = useState(false)
  const [recent, setRecent] = useState<string[]>([])
  const [accountDialog, setAccountDialog] = useState<AccountDialog | null>(null)
  // Set while handing over to an account dialog, so closing doesn't pull focus back to the trigger.
  const handingOver = useRef(false)

  const openPalette = () => {
    setRecent(readRecentPages())
    setOpen(true)
  }

  const onShortcut = useEffectEvent((e: KeyboardEvent) => {
    const modK = e.key.toLowerCase() === 'k' && (e.metaKey || e.ctrlKey) && !e.altKey && !e.shiftKey
    const slash = e.key === '/' && !e.metaKey && !e.ctrlKey && !e.altKey && !isTypingTarget(e.target)
    if (!modK && !slash) return
    if (open) {
      if (modK) {
        e.preventDefault()
        setOpen(false)
      }
      return
    }
    if (otherOverlayOpen()) return
    e.preventDefault()
    openPalette()
  })

  useEffect(() => {
    const listener = (e: KeyboardEvent) => onShortcut(e)
    window.addEventListener('keydown', listener)
    return () => window.removeEventListener('keydown', listener)
  }, [])

  const goTo = (to: string) => {
    setOpen(false)
    navigate(to)
  }

  const showAccountDialog = (dialog: AccountDialog) => {
    handingOver.current = true
    setOpen(false)
    setAccountDialog(dialog)
  }

  return (
    <>
      <button
        type='button'
        onClick={openPalette}
        aria-label={t('commandPalette.triggerAria')}
        aria-keyshortcuts='Meta+K Control+K'
        title={`${t('commandPalette.triggerAria')} (${SHORTCUT_LABEL})`}
        className='flex size-9 shrink-0 items-center justify-center gap-2 bg-slate-100 text-slate-500 hud-clip-sm transition-colors hover:bg-brand-purple/10 hover:text-brand-purple focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-brand-purple/40 lg:w-56 lg:justify-start lg:px-3'
      >
        <PiMagnifyingGlassDuotone className='size-[18px] shrink-0' aria-hidden />
        <span className='hidden flex-1 truncate text-left text-sm lg:block'>{t('commandPalette.trigger')}</span>
        <kbd className='hidden shrink-0 rounded border border-slate-200 bg-white px-1.5 py-px font-sans text-[10px] font-medium text-slate-400 lg:block'>
          {SHORTCUT_LABEL}
        </kbd>
      </button>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent
          showCloseButton={false}
          onCloseAutoFocus={(e) => {
            if (!handingOver.current) return
            handingOver.current = false
            e.preventDefault()
          }}
          className='top-[8vh] translate-y-0 gap-0 overflow-hidden rounded-xl border-slate-200 bg-white p-0 shadow-2xl sm:top-[12vh] sm:max-w-xl'
        >
          <DialogTitle className='sr-only'>{t('commandPalette.title')}</DialogTitle>
          <DialogDescription className='sr-only'>{t('commandPalette.description')}</DialogDescription>
          <div className='h-1 bg-linear-to-r from-brand-purple to-brand-cyan' aria-hidden />
          <PaletteBody
            sections={sections}
            recent={recent}
            activePath={activePath}
            onNavigate={goTo}
            onAccountDialog={showAccountDialog}
            onClose={() => setOpen(false)}
          />
        </DialogContent>
      </Dialog>

      <ChangePasswordDialog
        open={accountDialog === 'password'}
        onOpenChange={(next) => setAccountDialog(next ? 'password' : null)}
      />
      <LogoutDialog
        open={accountDialog === 'logout'}
        onOpenChange={(next) => setAccountDialog(next ? 'logout' : null)}
        name={admin.name}
        email={admin.email}
        roleLabel={admin.roleLabel}
      />
    </>
  )
}
