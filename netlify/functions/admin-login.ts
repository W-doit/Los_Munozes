import { safeEqual } from './safeEqual'

export default async (req: Request) => {
  if (req.method !== 'POST') {
    return Response.json({ ok: false }, { status: 405 })
  }

  const expectedEmail = (process.env.ADMIN_EMAIL || '').trim().toLowerCase()
  const expectedPassword = process.env.ADMIN_PASSWORD || ''
  const body = (await req.json().catch(() => ({}))) as { email?: string; password?: string }
  const email = String(body.email || '').trim().toLowerCase()
  const password = String(body.password || '')
  const ok =
    Boolean(expectedEmail) &&
    Boolean(expectedPassword) &&
    safeEqual(email, expectedEmail) &&
    safeEqual(password, expectedPassword)

  return Response.json({ ok }, { status: ok ? 200 : 401 })
}
