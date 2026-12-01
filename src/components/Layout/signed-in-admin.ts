import { useTranslation } from 'react-i18next'

import { useAuthUser } from '@/lib/auth'

/** Who is signed in, named the way the navbar shows them. */
export function useSignedInAdmin() {
  const { t } = useTranslation('common')
  const { user, role } = useAuthUser()

  const name: string = user?.username || user?.email?.split('@')[0] || 'Admin'
  const roleKey: string = role ?? 'admin'
  const email: string | undefined = user?.email || undefined

  return {
    user,
    name,
    email,
    roleKey,
    roleLabel: t(`sidebar.roles.${roleKey}`, { defaultValue: roleKey }),
  }
}
