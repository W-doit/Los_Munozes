const EDIT_KEY = 'munozes-edit'
const ADMIN_KEY = 'munozes-admin'

export function familyPin(): string {
  return import.meta.env.VITE_FAMILY_PIN || 'Feliz2027'
}

export function adminEmail(): string {
  return (import.meta.env.VITE_ADMIN_EMAIL || 'pilarriusm@gmail.com').toLowerCase()
}

export function adminPassword(): string {
  return import.meta.env.VITE_ADMIN_PASSWORD || 'HariiiOm'
}

export function isEditUnlocked(): boolean {
  return sessionStorage.getItem(EDIT_KEY) === '1'
}

export function unlockEdit(pin: string): boolean {
  if (pin.trim() !== familyPin()) return false
  sessionStorage.setItem(EDIT_KEY, '1')
  return true
}

export function lockEdit(): void {
  sessionStorage.removeItem(EDIT_KEY)
}

export function isAdmin(): boolean {
  return sessionStorage.getItem(ADMIN_KEY) === '1'
}

export function loginAdmin(email: string, password: string): boolean {
  const ok =
    email.trim().toLowerCase() === adminEmail() && password === adminPassword()
  if (ok) sessionStorage.setItem(ADMIN_KEY, '1')
  return ok
}

export function logoutAdmin(): void {
  sessionStorage.removeItem(ADMIN_KEY)
}
