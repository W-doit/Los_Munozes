import { useMemo, useState, type FormEvent } from 'react'
import { useFamily } from '../context/FamilyContext'
import { fullName } from '../lib/names'
import { getPerson, wouldCreateCycle } from '../lib/relations'
import type { UnknownParent } from '../lib/layout'
import { PersonForm } from './PersonForm'

export function UnknownParentSheet({
  placeholder,
  onClose,
}: {
  placeholder: UnknownParent
  onClose: () => void
}) {
  const { data, addParentLink } = useFamily()
  const children = placeholder.childIds
    .map((id) => getPerson(data, id))
    .filter((person): person is NonNullable<typeof person> => Boolean(person))
  const knownParents = placeholder.parentIds
    .map((id) => getPerson(data, id))
    .filter((person): person is NonNullable<typeof person> => Boolean(person))
  const candidates = useMemo(
    () =>
      data.people.filter(
        (person) =>
          !placeholder.childIds.includes(person.id) && !placeholder.parentIds.includes(person.id),
      ),
    [data.people, placeholder.childIds, placeholder.parentIds],
  )
  const [parentId, setParentId] = useState(candidates[0]?.id ?? '')
  const [creating, setCreating] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function linkParent(nextParentId: string) {
    for (const childId of placeholder.childIds) {
      if (wouldCreateCycle(data, nextParentId, childId)) {
        throw new Error('Esa persona no puede ser padre o madre de estos hijos.')
      }
    }
    for (const childId of placeholder.childIds) {
      await addParentLink(nextParentId, childId, 'biological')
    }
  }

  async function submit(event: FormEvent) {
    event.preventDefault()
    if (!parentId) return
    setBusy(true)
    setError('')
    try {
      await linkParent(parentId)
      onClose()
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'No se pudo guardar el padre o la madre.')
    } finally {
      setBusy(false)
    }
  }

  if (creating) {
    return (
      <div className="sheet-backdrop" onClick={onClose}>
        <div className="sheet" onClick={(event) => event.stopPropagation()}>
          <h2>Nuevo padre o madre</h2>
          <PersonForm
            onCancel={() => setCreating(false)}
            onSaved={(person) => {
              void linkParent(person.id)
                .then(onClose)
                .catch((caught) => {
                  setCreating(false)
                  setError(caught instanceof Error ? caught.message : 'No se pudo guardar el padre o la madre.')
                })
            }}
          />
        </div>
      </div>
    )
  }

  return (
    <div className="sheet-backdrop" onClick={onClose}>
      <form className="sheet" onClick={(event) => event.stopPropagation()} onSubmit={submit}>
        <h2>Completar padres</h2>
        <p className="muted">
          {children.map((person) => fullName(person)).join(', ')}
          {knownParents.length
            ? ` · ya está ${knownParents.map((person) => fullName(person)).join(', ')}`
            : ''}
        </p>
        {candidates.length ? (
          <label>
            Padre o madre
            <select value={parentId} onChange={(event) => setParentId(event.target.value)}>
              {candidates.map((person) => (
                <option key={person.id} value={person.id}>
                  {fullName(person)}
                </option>
              ))}
            </select>
          </label>
        ) : (
          <p className="muted">Primero añadid a otra persona, o creadla ahora.</p>
        )}
        {error ? <p className="error">{error}</p> : null}
        <div className="modal-actions">
          <button type="button" className="btn ghost" onClick={onClose}>
            Cancelar
          </button>
          <button type="button" className="btn ghost" onClick={() => setCreating(true)}>
            Nueva persona
          </button>
          <button type="submit" className="btn primary" disabled={busy || !parentId}>
            Guardar
          </button>
        </div>
      </form>
    </div>
  )
}
