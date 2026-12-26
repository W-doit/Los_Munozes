import { createContext, useContext, useMemo, useState, type ReactNode } from 'react'
import {
  isAdmin,
  isEditUnlocked,
  lockEdit,
  loginAdmin,
  logoutAdmin,
  unlockEdit,
} from '../lib/auth'

interface SessionContextValue {
  canEdit: boolean
  admin: boolean
  unlock: (pin: string) => Promise<boolean>
  lock: () => void
  login: (email: string, password: string) => Promise<boolean>
  logout: () => void
}

const SessionContext = createContext<SessionContextValue | null>(null)

export function SessionProvider({ children }: { children: ReactNode }) {
  const [canEdit, setCanEdit] = useState(isEditUnlocked)
  const [admin, setAdmin] = useState(isAdmin)

  const value = useMemo<SessionContextValue>(
    () => ({
      canEdit,
      admin,
      async unlock(pin) {
        const ok = await unlockEdit(pin)
        if (ok) setCanEdit(true)
        return ok
      },
      lock() {
        lockEdit()
        setCanEdit(false)
      },
      async login(email, password) {
        const ok = await loginAdmin(email, password)
        if (ok) setAdmin(true)
        return ok
      },
      logout() {
        logoutAdmin()
        setAdmin(false)
      },
    }),
    [admin, canEdit],
  )

  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>
}

export function useSession() {
  const value = useContext(SessionContext)
  if (!value) throw new Error('useSession must be used within SessionProvider')
  return value
}
