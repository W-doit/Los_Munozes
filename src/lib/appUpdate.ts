import { registerSW } from 'virtual:pwa-register'

const CHECK_MS = 60_000

export function startAppUpdates() {
  registerSW({
    immediate: true,
    onRegisteredSW(_url, registration) {
      if (!registration) return

      const check = () => {
        void registration.update()
      }

      window.setInterval(check, CHECK_MS)
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible') check()
      })
      window.addEventListener('focus', check)
      window.addEventListener('pageshow', check)
    },
  })
}
