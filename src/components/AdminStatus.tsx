import { useSession } from '../context/SessionContext'

export function AdminStatus() {
  const { admin, canEdit, lock, logout } = useSession()
  if (!canEdit) return null

  function exitEditMode() {
    lock()
    if (admin) logout()
  }

  return (
    <div className="admin-status">
      <span className={`pill ${admin ? 'admin' : ''}`}>{admin ? 'Administrador' : 'Modo edición'}</span>
      {admin ? <span className="admin-hint">Arrastra el punto de mover de cada burbuja.</span> : null}
      <button type="button" className="btn ghost" onClick={exitEditMode}>
        Salir
      </button>
    </div>
  )
}
