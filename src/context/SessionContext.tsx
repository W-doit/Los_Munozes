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
  unlock: (pin: string) => boolean
  lock: () => void
  login: (email: string, password: string) => boolean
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
      unlock(pin) {
        const ok = unlockEdit(pin)
        if (ok) setCanEdit(true)
        return ok
      },
      lock() {
        lockEdit()
        setCanEdit(false)
      },
      login(email, password) {
        const ok = loginAdmin(email, password)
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
