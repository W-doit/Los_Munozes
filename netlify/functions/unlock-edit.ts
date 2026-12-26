import { safeEqual } from './safeEqual'

export default async (req: Request) => {
  if (req.method !== 'POST') {
    return Response.json({ ok: false }, { status: 405 })
  }

  const expected = process.env.FAMILY_PIN || ''
  const body = (await req.json().catch(() => ({}))) as { pin?: string }
  const pin = String(body.pin || '').trim()
  const ok = Boolean(expected) && safeEqual(pin, expected)
  return Response.json({ ok }, { status: ok ? 200 : 401 })
}
