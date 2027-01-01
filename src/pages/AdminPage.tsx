import { useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { useFamily } from '../context/FamilyContext'
import { useSession } from '../context/SessionContext'
import { fullName } from '../lib/names'

export function AdminPage() {
  const { admin, login, logout } = useSession()
  const { data, deletePerson, deletePhoto, deleteStory } = useFamily()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  async function submit(event: FormEvent) {
    event.preventDefault()
    setBusy(true)
    try {
      if (await login(email, password)) {
        setError('')
        return
      }
      setError('Correo o contraseña incorrectos.')
    } finally {
      setBusy(false)
    }
  }

  if (!admin) {
    return (
      <div className="app-shell admin-login">
        <Link to="/" className="back-link">
          ← Árbol
        </Link>
        <form className="modal static" onSubmit={submit}>
          <p className="eyebrow">Administración</p>
          <h1>Entrar</h1>
          <p className="muted">El administrador puede editar el árbol y borrar personas, fotos o historias.</p>
          <label>
            Correo
            <input
              type="email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              autoComplete="username"
            />
          </label>
          <label>
            Contraseña
            <input
              type="password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              autoComplete="current-password"
            />
          </label>
          {error ? <p className="error">{error}</p> : null}
          <button type="submit" className="btn primary" disabled={busy}>
            {busy ? 'Comprobando…' : 'Entrar'}
          </button>
        </form>
      </div>
    )
  }

  return (
    <div className="app-shell">
      <header className="topbar">
        <Link to="/" className="back-link">
          ← Árbol
        </Link>
        <button type="button" className="btn ghost" onClick={logout}>
          Salir
        </button>
      </header>
      <section className="admin-panel">
        <h1>Borrar contenido</h1>
        <p className="muted">Desde el árbol ya podéis editar personas, burbujas de padres y relaciones. Aquí solo se borra.</p>

        <h2>Personas</h2>
        {data.people.length === 0 ? <p className="muted">No hay personas.</p> : null}
        {data.people.map((person) => (
          <div key={person.id} className="admin-row">
            <span>{fullName(person)}</span>
            <button
              type="button"
              className="btn danger"
              onClick={() => {
                if (confirm(`¿Borrar a ${fullName(person)} y sus vínculos?`)) {
                  void deletePerson(person.id)
                }
              }}
            >
              Borrar
            </button>
          </div>
        ))}

        <h2>Fotos</h2>
        {data.photos.length === 0 ? <p className="muted">No hay fotos.</p> : null}
        {data.photos.map((photo) => (
          <div key={photo.id} className="admin-row">
            <span>{photo.caption || 'Foto sin título'}</span>
            <button
              type="button"
              className="btn danger"
              onClick={() => {
                if (confirm('¿Borrar esta foto?')) void deletePhoto(photo.id)
              }}
            >
              Borrar
            </button>
          </div>
        ))}

        <h2>Historias</h2>
        {data.stories.length === 0 ? <p className="muted">No hay historias.</p> : null}
        {data.stories.map((story) => (
          <div key={story.id} className="admin-row">
            <span>{story.title}</span>
            <button
              type="button"
              className="btn danger"
              onClick={() => {
                if (confirm('¿Borrar esta historia?')) void deleteStory(story.id)
              }}
            >
              Borrar
            </button>
          </div>
        ))}
      </section>
    </div>
  )
}
