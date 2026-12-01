import { useEffect, useEffectEvent } from 'react'
import { useSearchParams } from 'react-router-dom'

import type { Permission } from '@/constants/permissions'
import { usePermissions } from '@/hooks/usePermissions'

/** Query param that asks a list page to open one of its dialogs, e.g. `/banners?action=create`. */
export const ACTION_PARAM = 'action'

export type PageAction = 'create' | 'export' | 'sync'

/** `path` with the params a page acts on once, e.g. the command palette's `?action=create`. */
export function intentPath(path: string, params: Record<string, string>) {
  return `${path}?${new URLSearchParams(params)}`
}

export function actionPath(path: string, action: PageAction) {
  return intentPath(path, { [ACTION_PARAM]: action })
}

/**
 * Acts once on one-shot URL params (a dialog to open, a search to fill in) and then drops them, so
 * a reload or the back button doesn't act again. Each handler gets its param's value. Pages that
 * keep their filters in the URL are left alone: only the params named here are removed.
 */
export function useUrlIntent(handlers: Record<string, (value: string) => void>) {
  const [params, setParams] = useSearchParams()

  // Only the params this page handles; as one string, so the effect reruns when one arrives.
  const pending = new URLSearchParams()
  for (const name of Object.keys(handlers)) {
    const value = params.get(name)
    if (value !== null) pending.set(name, value)
  }
  const signature = pending.toString()

  const consume = useEffectEvent((found: URLSearchParams) => {
    for (const [name, value] of found) handlers[name]?.(value)
    setParams(
      (prev) => {
        const next = new URLSearchParams(prev)
        for (const name of found.keys()) next.delete(name)
        return next
      },
      { replace: true }
    )
  })

  useEffect(() => {
    if (signature) consume(new URLSearchParams(signature))
  }, [signature])
}

type PageActionHandlers = Partial<Record<PageAction, { permission: Permission; run: () => void }>>

/**
 * Opens a page's dialog when the URL asks for it (`?action=create`), if the admin may use it.
 * One call per page: two intent hooks would both rewrite the URL in the same tick.
 */
export function usePageActions(actions: PageActionHandlers, extra: Record<string, (value: string) => void> = {}) {
  const { can } = usePermissions()
  useUrlIntent({
    ...extra,
    [ACTION_PARAM]: (value) => {
      const action = actions[value as PageAction]
      if (action && can(action.permission)) action.run()
    },
  })
}
