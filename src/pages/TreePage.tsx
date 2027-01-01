import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { AdminStatus } from '../components/AdminStatus'
import { FamilyGlobe } from '../components/FamilyGlobe'
import { FamilyMap } from '../components/FamilyMap'
import { FamilyUnits } from '../components/FamilyUnits'
import { InstallButton } from '../components/InstallButton'
import { PhotoSheet, StorySheet } from '../components/MediaSheets'
import { PersonForm } from '../components/PersonForm'
import { PinModal } from '../components/PinModal'
import { RelationEditor, type RelationEditTarget } from '../components/RelationEditor'
import { TreeCanvas } from '../components/TreeCanvas'
import { UnknownParentSheet } from '../components/UnknownParentSheet'
import type { UnknownParent } from '../lib/layout'
import { useFamily } from '../context/FamilyContext'
import { useSession } from '../context/SessionContext'

type EditAction = 'menu' | 'add-person' | 'photo' | 'story' | null

export function TreePage() {
  const navigate = useNavigate()
  const { data, loading, addPhoto, addStory, saveNodePositions } = useFamily()
  const { canEdit, admin } = useSession()
  const [pinOpen, setPinOpen] = useState(false)
  const [action, setAction] = useState<EditAction>(null)
  const [view, setView] = useState<'tree' | 'globe' | 'map' | 'families'>('tree')
  const [editingRelation, setEditingRelation] = useState<RelationEditTarget | null>(null)
  const [editingPersonId, setEditingPersonId] = useState<string | null>(null)
  const [editingUnknown, setEditingUnknown] = useState<UnknownParent | null>(null)
  const editingPerson = data.people.find((person) => person.id === editingPersonId)

  function requestEdit() {
    if (canEdit) {
      setAction('menu')
      return
    }
    setPinOpen(true)
  }

  return (
    <div className={`app-shell ${view === 'globe' || view === 'families' ? 'is-wide' : ''}`}>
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
        {canEdit ? <AdminStatus /> : null}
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
            <button type="button" className={view === 'globe' ? 'active' : ''} onClick={() => setView('globe')}>
              3D
            </button>
            <button type="button" className={view === 'map' ? 'active' : ''} onClick={() => setView('map')}>
              Mapa
            </button>
            <button type="button" className={view === 'families' ? 'active' : ''} onClick={() => setView('families')}>
              Familias
            </button>
          </div>
          {view === 'tree' ? (
            <TreeCanvas
              data={data}
              canEdit={canEdit}
              canDragNodes={admin}
              onSelect={(id) => navigate(`/persona/${id}`)}
              onEditRelation={setEditingRelation}
              onEditPerson={setEditingPersonId}
              onEditUnknownParent={setEditingUnknown}
              onMoveNodes={(positions) => {
                void saveNodePositions(positions)
              }}
            />
          ) : null}
          {view === 'globe' ? <FamilyGlobe data={data} onSelect={(id) => navigate(`/persona/${id}`)} /> : null}
          {view === 'map' ? <FamilyMap data={data} onSelect={(id) => navigate(`/persona/${id}`)} /> : null}
          {view === 'families' ? (
            <FamilyUnits
              data={data}
              canEdit={canEdit}
              onSelect={(id) => navigate(`/persona/${id}`)}
              onEditRelation={setEditingRelation}
              onEditPerson={setEditingPersonId}
              onEditUnknownParent={setEditingUnknown}
            />
          ) : null}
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

      {editingRelation ? (
        <RelationEditor
          key={JSON.stringify(editingRelation)}
          target={editingRelation}
          onClose={() => setEditingRelation(null)}
        />
      ) : null}

      {editingPerson ? (
        <div className="sheet-backdrop" onClick={() => setEditingPersonId(null)}>
          <div className="sheet" onClick={(event) => event.stopPropagation()}>
            <h2>Editar persona</h2>
            <PersonForm
              person={editingPerson}
              onCancel={() => setEditingPersonId(null)}
              onSaved={() => setEditingPersonId(null)}
            />
          </div>
        </div>
      ) : null}

      {editingUnknown ? (
        <UnknownParentSheet placeholder={editingUnknown} onClose={() => setEditingUnknown(null)} />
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
