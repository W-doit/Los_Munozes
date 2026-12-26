import { useState, type FormEvent } from 'react'
import { useSession } from '../context/SessionContext'

export function PinModal({
  open,
  onClose,
  onSuccess,
}: {
  open: boolean
  onClose: () => void
  onSuccess: () => void
}) {
  const { unlock } = useSession()
  const [pin, setPin] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  if (!open) return null

  async function submit(event: FormEvent) {
    event.preventDefault()
    setBusy(true)
    try {
      if (await unlock(pin)) {
        setPin('')
        setError('')
        onSuccess()
        return
      }
      setError('La clave familiar no es correcta.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <form className="modal" onClick={(event) => event.stopPropagation()} onSubmit={submit}>
        <p className="eyebrow">Edición familiar</p>
        <h2>Clave para editar</h2>
        <p className="muted">
          Cualquiera puede ver el árbol. Para añadir personas, fotos o historias hace falta la
          clave de la familia.
        </p>
        <label>
          Clave
          <input
            type="password"
            value={pin}
            onChange={(event) => setPin(event.target.value)}
            autoFocus
            autoComplete="off"
          />
        </label>
        {error ? <p className="error">{error}</p> : null}
        <div className="modal-actions">
          <button type="button" className="btn ghost" onClick={onClose}>
            Cancelar
          </button>
          <button type="submit" className="btn primary" disabled={busy}>
            {busy ? 'Comprobando…' : 'Entrar'}
          </button>
        </div>
      </form>
    </div>
  )
}
