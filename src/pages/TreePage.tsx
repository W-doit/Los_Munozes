import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { FamilyMap } from '../components/FamilyMap'
import { InstallButton } from '../components/InstallButton'
import { PhotoSheet, StorySheet } from '../components/MediaSheets'
import { PersonForm } from '../components/PersonForm'
import { PinModal } from '../components/PinModal'
import { TreeCanvas } from '../components/TreeCanvas'
import { useFamily } from '../context/FamilyContext'
import { useSession } from '../context/SessionContext'
import { fullName } from '../lib/names'
import { getPerson } from '../lib/relations'

type EditAction = 'menu' | 'add-person' | 'edit-person' | 'photo' | 'story' | null

export function TreePage() {
  const navigate = useNavigate()
  const { data, loading, addPhoto, addStory } = useFamily()
  const { canEdit } = useSession()
  const [pinOpen, setPinOpen] = useState(false)
  const [action, setAction] = useState<EditAction>(null)
  const [editPersonId, setEditPersonId] = useState('')
  const [view, setView] = useState<'tree' | 'map'>('tree')

  function requestEdit() {
    if (canEdit) {
      setAction('menu')
      return
    }
    setPinOpen(true)
  }

  const editingPerson = editPersonId ? getPerson(data, editPersonId) : undefined

  return (
    <div className="app-shell">
      <header className="topbar">
        <div className="brand">
          <img className="brand-logo" src="/logo.png" alt="" />
          <div>
            <p className="eyebrow">Familia</p>
            <h1>Los Muñozes</h1>
          </div>
        </div>
        <div className="topbar-actions">
          <div className="edit-wrap">
            <button type="button" className="btn primary" onClick={requestEdit}>
              Editar
            </button>
            {action === 'menu' ? (
              <>
              <button type="button" className="menu-dismiss" aria-label="Cerrar menú" onClick={() => setAction(null)} />
              <div className="edit-menu">
                <button type="button" onClick={() => setAction('add-person')}>
                  Añadir persona
                </button>
                <button
                  type="button"
                  onClick={() => setAction('edit-person')}
                  disabled={data.people.length === 0}
                >
                  Editar persona
                </button>
                <button
                  type="button"
                  onClick={() => setAction('photo')}
                  disabled={data.people.length === 0}
                >
                  Añadir foto
                </button>
                <button
                  type="button"
                  onClick={() => setAction('story')}
                  disabled={data.people.length === 0}
                >
                  Añadir historia
                </button>
              </div>
              </>
            ) : null}
          </div>
          <InstallButton />
        </div>
      </header>

      <div className="status-row">
        <span>{data.people.length} personas</span>
        {canEdit ? <span className="pill">Modo edición</span> : null}
      </div>

      {loading ? (
        <div className="empty-state">Cargando el árbol…</div>
      ) : data.people.length === 0 ? (
        <div className="empty-state">
          <div className="empty-orb" />
          <h2>El árbol está listo</h2>
          <p>Añadid a la primera persona de la familia. Después podréis unir padres, hijos, parejas y hermanos.</p>
          <button type="button" className="btn primary" onClick={requestEdit}>
            Añadir a la primera persona
          </button>
        </div>
      ) : (
        <>
          <div className="toggle view-toggle">
            <button type="button" className={view === 'tree' ? 'active' : ''} onClick={() => setView('tree')}>
              Árbol
            </button>
            <button type="button" className={view === 'map' ? 'active' : ''} onClick={() => setView('map')}>
              Mapa
            </button>
          </div>
          {view === 'tree' ? (
            <TreeCanvas data={data} onSelect={(id) => navigate(`/persona/${id}`)} />
          ) : (
            <FamilyMap data={data} onSelect={(id) => navigate(`/persona/${id}`)} />
          )}
        </>
      )}

      {action === 'add-person' ? (
        <div className="sheet-backdrop" onClick={() => setAction(null)}>
          <div className="sheet" onClick={(event) => event.stopPropagation()}>
            <h2>Nueva persona</h2>
            <PersonForm
              onCancel={() => setAction(null)}
              onSaved={(person) => {
                setAction(null)
                navigate(`/persona/${person.id}`)
              }}
            />
          </div>
        </div>
      ) : null}

      {action === 'edit-person' ? (
        <div className="sheet-backdrop" onClick={() => setAction(null)}>
          <div className="sheet" onClick={(event) => event.stopPropagation()}>
            <h2>Editar persona</h2>
            <label>
              Persona
              <select
                value={editPersonId}
                onChange={(event) => setEditPersonId(event.target.value)}
              >
                <option value="">Elegid una persona</option>
                {data.people.map((person) => (
                  <option key={person.id} value={person.id}>
                    {fullName(person)}
                  </option>
                ))}
              </select>
            </label>
            {editingPerson ? (
              <PersonForm
                key={editingPerson.id}
                person={editingPerson}
                onCancel={() => setAction(null)}
                onSaved={() => setAction(null)}
              />
            ) : null}
          </div>
        </div>
      ) : null}

      {action === 'photo' ? (
        <PhotoSheet
          people={data.people}
          onClose={() => setAction(null)}
          onSave={addPhoto}
        />
      ) : null}

      {action === 'story' ? (
        <StorySheet
          people={data.people}
          photos={data.photos}
          onClose={() => setAction(null)}
          onSave={addStory}
        />
      ) : null}

      <PinModal
        open={pinOpen}
        onClose={() => setPinOpen(false)}
        onSuccess={() => {
          setPinOpen(false)
          setAction('menu')
        }}
      />
    </div>
  )
}
