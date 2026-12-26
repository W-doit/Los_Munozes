import { useEffect, useState } from 'react'
import {
  getInstallPrompt,
  isIosDevice,
  isStandaloneApp,
  promptInstall,
  subscribeInstallPrompt,
} from '../lib/installPrompt'

export function InstallButton() {
  const [installed, setInstalled] = useState(isStandaloneApp)
  const [helpOpen, setHelpOpen] = useState(false)
  const [, setTick] = useState(0)

  useEffect(() => subscribeInstallPrompt(() => setTick((value) => value + 1)), [])

  useEffect(() => {
    const media = window.matchMedia('(display-mode: standalone)')
    const sync = () => setInstalled(isStandaloneApp())
    media.addEventListener('change', sync)
    window.addEventListener('appinstalled', sync)
    return () => {
      media.removeEventListener('change', sync)
      window.removeEventListener('appinstalled', sync)
    }
  }, [])

  if (installed) return null

  async function onInstall() {
    if (getInstallPrompt()) {
      await promptInstall()
      setInstalled(isStandaloneApp())
      return
    }
    setHelpOpen(true)
  }

  return (
    <>
      <button type="button" className="btn ghost" onClick={() => void onInstall()}>
        Instalar
      </button>
      {helpOpen ? (
        <div className="sheet-backdrop" onClick={() => setHelpOpen(false)}>
          <div className="sheet" onClick={(event) => event.stopPropagation()}>
            <h2>Instalar Los Muñozes</h2>
            <p className="muted">
              {isIosDevice()
                ? 'En Safari, pulsa Compartir y luego Añadir a pantalla de inicio.'
                : 'En el menú del navegador, elige Instalar aplicación o Añadir a la pantalla de inicio.'}
            </p>
            <div className="modal-actions">
              <button type="button" className="btn primary" onClick={() => setHelpOpen(false)}>
                Entendido
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </>
  )
}
