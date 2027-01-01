import { useMemo, useState, type FormEvent } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { AdminStatus } from '../components/AdminStatus'
import { Avatar } from '../components/Avatar'
import { InstallButton } from '../components/InstallButton'
import { PhotoSheet, StorySheet } from '../components/MediaSheets'
import { PersonForm } from '../components/PersonForm'
import { PinModal } from '../components/PinModal'
import { RelationEditor, type RelationEditTarget } from '../components/RelationEditor'
import { useFamily } from '../context/FamilyContext'
import { useSession } from '../context/SessionContext'
import { fullName, lifespan, parentKindLabel, partnerStatusLabel } from '../lib/names'
import {
  getPerson,
  partnersOf,
  photosForPerson,
  siblingsOf,
  storiesForPerson,
} from '../lib/relations'
import type { FamilyData, ParentKind, PartnerStatus } from '../types'

export function PersonPage() {
  const { id = '' } = useParams()
  const navigate = useNavigate()
  const { data, addPhoto, addStory, addParentLink, addPartnerLink, addSiblingLink } = useFamily()
  const { canEdit } = useSession()
  const person = getPerson(data, id)
  const [tab, setTab] = useState<'fotos' | 'historias'>('fotos')
  const [index, setIndex] = useState(0)
  const [pinOpen, setPinOpen] = useState(false)
  const [editing, setEditing] = useState(false)
  const [panel, setPanel] = useState<'none' | 'foto' | 'historia' | 'relacion'>('none')
  const [editingRelation, setEditingRelation] = useState<RelationEditTarget | null>(null)

  const photos = useMemo(() => (person ? photosForPerson(data, person.id) : []), [data, person])
  const stories = useMemo(() => (person ? storiesForPerson(data, person.id) : []), [data, person])

  if (!person) {
    return (
      <div className="app-shell">
        <header className="topbar">
          <Link to="/" className="back-link">
            ← Árbol
          </Link>
        </header>
        <div className="empty-state">
          <h2>No encontramos a esta persona</h2>
        </div>
      </div>
    )
  }

  const current = photos[Math.min(index, Math.max(photos.length - 1, 0))]
  const photoStories = current
    ? stories.filter((story) => story.photoId === current.id)
    : []

  function requireEdit(next: () => void) {
    if (canEdit) next()
    else setPinOpen(true)
  }

  return (
    <div className="app-shell person-shell">
      <header className="topbar">
        <button type="button" className="back-link" onClick={() => navigate('/')}>
          ← Árbol
        </button>
        <div className="topbar-actions">
          <button type="button" className="btn primary" onClick={() => requireEdit(() => setEditing(true))}>
            Editar
          </button>
          <InstallButton />
        </div>
      </header>

      {canEdit ? (
        <div className="status-row">
          <AdminStatus />
        </div>
      ) : null}

      <section className="person-hero">
        <Avatar person={person} size={118} />
        <h1>{fullName(person)}</h1>
        <p className="lifespan">{lifespan(person) || 'Fechas por completar'}</p>
        {person.birthPlace ? <p className="person-place">Nació en {person.birthPlace}</p> : null}
        {person.currentPlace ? <p className="person-place">Ahora en {person.currentPlace}</p> : null}
        {person.notes ? <p className="person-notes">{person.notes}</p> : null}
      </section>

      <section className="relation-block">
        <ParentRow
          data={data}
          personId={person.id}
          canEdit={canEdit}
          onEdit={setEditingRelation}
        />
        <RelationRow
          label="Parejas"
          people={partnersOf(data, person.id)}
          canEdit={canEdit}
          onEdit={(otherId) => {
            const link = data.partnerLinks.find(
              (item) =>
                (item.personAId === person.id && item.personBId === otherId) ||
                (item.personBId === person.id && item.personAId === otherId),
            )
            if (link) setEditingRelation({ type: 'partner', linkId: link.id })
          }}
        />
        <RelationRow
          label="Hermanos"
          people={siblingsOf(data, person.id)}
          canEdit={canEdit}
          onEdit={(otherId) =>
            setEditingRelation({ type: 'sibling', personAId: person.id, personBId: otherId })
          }
        />
        <ChildRow
          data={data}
          personId={person.id}
          canEdit={canEdit}
          onEdit={setEditingRelation}
        />
      </section>

      <div className="toggle">
        <button
          type="button"
          className={tab === 'fotos' ? 'active' : ''}
          onClick={() => setTab('fotos')}
        >
          Fotos
        </button>
        <button
          type="button"
          className={tab === 'historias' ? 'active' : ''}
          onClick={() => setTab('historias')}
        >
          Historias
        </button>
      </div>

      {tab === 'fotos' ? (
        <section className="media-section">
          {photos.length === 0 ? (
            <p className="muted center">Todavía no hay fotos.</p>
          ) : (
            <>
              <div className="carousel">
                <button
                  type="button"
                  className="carousel-nav"
                  onClick={() => setIndex((value) => (value - 1 + photos.length) % photos.length)}
                >
                  ‹
                </button>
                <figure>
                  <img src={current.url} alt={current.caption || fullName(person)} />
                  <figcaption>
                    <strong>{current.caption || 'Sin título'}</strong>
                    {current.notes ? <p>{current.notes}</p> : null}
                    {photoStories.map((story) => (
                      <p key={story.id} className="photo-story">
                        {story.body}
                      </p>
                    ))}
                    {current.personId !== person.id ? (
                      <span className="pill">Compartida</span>
                    ) : null}
                  </figcaption>
                </figure>
                <button
                  type="button"
                  className="carousel-nav"
                  onClick={() => setIndex((value) => (value + 1) % photos.length)}
                >
                  ›
                </button>
              </div>
              <div className="thumbs">
                {photos.map((photo, photoIndex) => (
                  <button
                    key={photo.id}
                    type="button"
                    className={photoIndex === index ? 'active' : ''}
                    onClick={() => setIndex(photoIndex)}
                  >
                    <img src={photo.url} alt="" />
                  </button>
                ))}
              </div>
            </>
          )}
        </section>
      ) : (
        <section className="story-list">
          {stories.length === 0 ? (
            <p className="muted center">Todavía no hay historias.</p>
          ) : (
            stories.map((story) => (
              <article key={story.id} className="story-card">
                <h3>{story.title}</h3>
                <p>{story.body}</p>
                {story.personId !== person.id ? <span className="pill">Compartida</span> : null}
              </article>
            ))
          )}
        </section>
      )}

      {canEdit ? (
        <div className="edit-dock">
          <button type="button" className="btn ghost" onClick={() => setPanel('foto')}>
            Foto
          </button>
          <button type="button" className="btn ghost" onClick={() => setPanel('historia')}>
            Historia
          </button>
          <button type="button" className="btn ghost" onClick={() => setPanel('relacion')}>
            Relación
          </button>
        </div>
      ) : null}

      {editing ? (
        <div className="sheet-backdrop" onClick={() => setEditing(false)}>
          <div className="sheet" onClick={(event) => event.stopPropagation()}>
            <h2>Editar persona</h2>
            <PersonForm person={person} onCancel={() => setEditing(false)} onSaved={() => setEditing(false)} />
          </div>
        </div>
      ) : null}

      {panel === 'foto' ? (
        <PhotoSheet
          people={data.people}
          initialPersonIds={[person.id]}
          onClose={() => setPanel('none')}
          onSave={addPhoto}
        />
      ) : null}
      {panel === 'historia' ? (
        <StorySheet
          people={data.people}
          photos={photos}
          initialPersonIds={[person.id]}
          onClose={() => setPanel('none')}
          onSave={addStory}
        />
      ) : null}
      {panel === 'relacion' ? (
        <RelationSheet
          personId={person.id}
          people={data.people.filter((item) => item.id !== person.id)}
          parentLinks={data.parentLinks.filter((link) => link.childId === person.id)}
          partnerLinks={data.partnerLinks.filter(
            (link) => link.personAId === person.id || link.personBId === person.id,
          )}
          onClose={() => setPanel('none')}
          onParent={addParentLink}
          onPartner={addPartnerLink}
          onSibling={addSiblingLink}
        />
      ) : null}

      {editingRelation ? (
        <RelationEditor
          key={JSON.stringify(editingRelation)}
          target={editingRelation}
          onClose={() => setEditingRelation(null)}
        />
      ) : null}

      <PinModal open={pinOpen} onClose={() => setPinOpen(false)} onSuccess={() => setPinOpen(false)} />
    </div>
  )
}

function RelationName({
  personId,
  label,
  canEdit,
  onEdit,
}: {
  personId: string
  label: string
  canEdit: boolean
  onEdit: () => void
}) {
  if (canEdit) {
    return (
      <button type="button" className="relation-chip" onClick={onEdit}>
        {label}
      </button>
    )
  }
  return <Link to={`/persona/${personId}`}>{label}</Link>
}

function RelationRow({
  label,
  people,
  canEdit,
  onEdit,
}: {
  label: string
  people: { id: string; firstName: string; lastName: string }[]
  canEdit: boolean
  onEdit: (id: string) => void
}) {
  if (!people.length) return null
  const single = canEdit && people.length === 1
  return (
    <div
      className={`relation-row ${canEdit ? 'is-editable' : ''}`}
      onClick={single ? () => onEdit(people[0].id) : undefined}
    >
      <span>{label}</span>
      <div>
        {people.map((item) => (
          <RelationName
            key={item.id}
            personId={item.id}
            label={`${item.firstName} ${item.lastName}`.trim()}
            canEdit={canEdit}
            onEdit={() => onEdit(item.id)}
          />
        ))}
      </div>
    </div>
  )
}

function ParentRow({
  data,
  personId,
  canEdit,
  onEdit,
}: {
  data: FamilyData
  personId: string
  canEdit: boolean
  onEdit: (target: RelationEditTarget) => void
}) {
  const links = data.parentLinks.filter((link) => link.childId === personId)
  const missing = Math.max(0, 2 - links.length)
  if (!links.length && missing === 0) return null
  const single = canEdit && links.length === 1
  return (
    <div
      className={`relation-row ${canEdit ? 'is-editable' : ''}`}
      onClick={single ? () => onEdit({ type: 'parent', linkIds: [links[0].id] }) : undefined}
    >
      <span>Padres</span>
      <div>
        {links.map((link) => {
          const parent = data.people.find((item) => item.id === link.parentId)
          if (!parent) return null
          const label = `${parent.firstName} ${parent.lastName}${
            link.kind !== 'biological' ? ` · ${parentKindLabel(link.kind)}` : ''
          }`
          return (
            <RelationName
              key={link.parentId}
              personId={parent.id}
              label={label}
              canEdit={canEdit}
              onEdit={() => onEdit({ type: 'parent', linkIds: [link.id] })}
            />
          )
        })}
        {missing > 0 ? (
          <span className="unknown-parent-label" title="Padres por completar">
            ?
          </span>
        ) : null}
      </div>
    </div>
  )
}

function ChildRow({
  data,
  personId,
  canEdit,
  onEdit,
}: {
  data: FamilyData
  personId: string
  canEdit: boolean
  onEdit: (target: RelationEditTarget) => void
}) {
  const links = data.parentLinks.filter((link) => link.parentId === personId)
  if (!links.length) return null
  const single = canEdit && links.length === 1
  return (
    <div
      className={`relation-row ${canEdit ? 'is-editable' : ''}`}
      onClick={single ? () => onEdit({ type: 'parent', linkIds: [links[0].id] }) : undefined}
    >
      <span>Hijos</span>
      <div>
        {links.map((link) => {
          const child = data.people.find((item) => item.id === link.childId)
          if (!child) return null
          const label = `${child.firstName} ${child.lastName}${
            link.kind !== 'biological' ? ` · ${parentKindLabel(link.kind)}` : ''
          }`
          return (
            <RelationName
              key={link.childId}
              personId={child.id}
              label={label}
              canEdit={canEdit}
              onEdit={() => onEdit({ type: 'parent', linkIds: [link.id] })}
            />
          )
        })}
      </div>
    </div>
  )
}

function RelationSheet({
  personId,
  people,
  parentLinks,
  partnerLinks,
  onClose,
  onParent,
  onPartner,
  onSibling,
}: {
  personId: string
  people: { id: string; firstName: string; lastName: string }[]
  parentLinks: { kind: ParentKind; parentId: string }[]
  partnerLinks: { status: PartnerStatus }[]
  onClose: () => void
  onParent: (parentId: string, childId: string, kind: ParentKind) => Promise<void>
  onPartner: (a: string, b: string, status: PartnerStatus) => Promise<void>
  onSibling: (a: string, b: string) => Promise<void>
}) {
  const [otherId, setOtherId] = useState(people[0]?.id ?? '')
  const [role, setRole] = useState<'padre' | 'hijo' | 'pareja' | 'hermano'>('padre')
  const [kind, setKind] = useState<ParentKind>('biological')
  const [status, setStatus] = useState<PartnerStatus>('married')

  async function submit(event: FormEvent) {
    event.preventDefault()
    if (!otherId) return
    if (role === 'padre') await onParent(otherId, personId, kind)
    if (role === 'hijo') await onParent(personId, otherId, kind)
    if (role === 'pareja') await onPartner(personId, otherId, status)
    if (role === 'hermano') await onSibling(personId, otherId)
    onClose()
  }

  return (
    <div className="sheet-backdrop" onClick={onClose}>
      <form className="sheet" onClick={(event) => event.stopPropagation()} onSubmit={submit}>
        <h2>Nueva relación</h2>
        {people.length === 0 ? (
          <p className="muted">Primero añadid a otra persona en el árbol.</p>
        ) : (
          <>
            <label>
              Persona
              <select value={otherId} onChange={(event) => setOtherId(event.target.value)}>
                {people.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.firstName} {item.lastName}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Relación
              <select
                value={role}
                onChange={(event) => setRole(event.target.value as typeof role)}
              >
                <option value="padre">Es padre o madre de esta persona</option>
                <option value="hijo">Es hijo o hija de esta persona</option>
                <option value="pareja">Es pareja</option>
                <option value="hermano">Es hermano o hermana</option>
              </select>
            </label>
            {role === 'padre' || role === 'hijo' ? (
              <label>
                Tipo
                <select value={kind} onChange={(event) => setKind(event.target.value as ParentKind)}>
                  <option value="biological">{parentKindLabel('biological')}</option>
                  <option value="adoptive">{parentKindLabel('adoptive')}</option>
                  <option value="step">{parentKindLabel('step')}</option>
                </select>
              </label>
            ) : null}
            {role === 'hermano' ? (
              <p className="muted">Si uno tiene padres, el otro los hereda. Después se pueden cambiar.</p>
            ) : null}
            {role === 'pareja' ? (
              <label>
                Estado
                <select
                  value={status}
                  onChange={(event) => setStatus(event.target.value as PartnerStatus)}
                >
                  <option value="married">{partnerStatusLabel('married')}</option>
                  <option value="partner">{partnerStatusLabel('partner')}</option>
                  <option value="divorced">{partnerStatusLabel('divorced')}</option>
                  <option value="separated">{partnerStatusLabel('separated')}</option>
                </select>
              </label>
            ) : null}
            {parentLinks.length || partnerLinks.length ? (
              <p className="muted">Las relaciones actuales se ven en la ficha.</p>
            ) : null}
          </>
        )}
        <div className="modal-actions">
          <button type="button" className="btn ghost" onClick={onClose}>
            Cancelar
          </button>
          <button type="submit" className="btn primary" disabled={!people.length}>
            Guardar relación
          </button>
        </div>
      </form>
    </div>
  )
}
