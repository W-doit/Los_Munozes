const EDIT_KEY = 'munozes-edit'
const ADMIN_KEY = 'munozes-admin'

async function postAuth(path: string, body: Record<string, string>): Promise<boolean> {
  const response = await fetch(path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
  if (!response.ok) return false
  const data = (await response.json().catch(() => ({ ok: false }))) as { ok?: boolean }
  return Boolean(data.ok)
}

export function isEditUnlocked(): boolean {
  return sessionStorage.getItem(EDIT_KEY) === '1'
}

export async function unlockEdit(pin: string): Promise<boolean> {
  const ok = await postAuth('/api/unlock-edit', { pin: pin.trim() })
  if (!ok) return false
  sessionStorage.setItem(EDIT_KEY, '1')
  return true
}

export function lockEdit(): void {
  sessionStorage.removeItem(EDIT_KEY)
}

export function isAdmin(): boolean {
  if (localStorage.getItem(ADMIN_KEY) === '1') return true
  if (sessionStorage.getItem(ADMIN_KEY) === '1') {
    localStorage.setItem(ADMIN_KEY, '1')
    return true
  }
  return false
}

export async function loginAdmin(email: string, password: string): Promise<boolean> {
  const ok = await postAuth('/api/admin-login', {
    email: email.trim(),
    password,
  })
  if (!ok) return false
  localStorage.setItem(ADMIN_KEY, '1')
  sessionStorage.removeItem(ADMIN_KEY)
  return true
}

export function logoutAdmin(): void {
  localStorage.removeItem(ADMIN_KEY)
  sessionStorage.removeItem(ADMIN_KEY)
}
