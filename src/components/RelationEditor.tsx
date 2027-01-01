import { useMemo, useState, type FormEvent } from 'react'
import { useFamily } from '../context/FamilyContext'
import { fullName, parentKindLabel, partnerStatusLabel } from '../lib/names'
import { getPerson } from '../lib/relations'
import type { ParentKind, PartnerStatus } from '../types'
import { Avatar } from './Avatar'

export type RelationEditTarget =
  | { type: 'parent'; linkIds: string[] }
  | { type: 'partner'; linkId: string }
  | { type: 'sibling'; personAId: string; personBId: string }

export function RelationEditor({
  target,
  onClose,
}: {
  target: RelationEditTarget
  onClose: () => void
}) {
  const { data, updateParentLink, updatePartnerLink, deleteParentLink, deletePartnerLink, deleteSiblingLink } =
    useFamily()

  const parentLinks = useMemo(
    () =>
      target.type === 'parent'
        ? target.linkIds
            .map((id) => data.parentLinks.find((link) => link.id === id))
            .filter((link): link is NonNullable<typeof link> => Boolean(link))
        : [],
    [data.parentLinks, target],
  )
  const partnerLink =
    target.type === 'partner' ? data.partnerLinks.find((link) => link.id === target.linkId) : undefined
  const siblingLink =
    target.type === 'sibling'
      ? data.siblingLinks.find(
          (link) =>
            (link.personAId === target.personAId && link.personBId === target.personBId) ||
            (link.personAId === target.personBId && link.personBId === target.personAId),
        )
      : undefined

  const [parentKinds, setParentKinds] = useState<Record<string, ParentKind>>(() =>
    Object.fromEntries(parentLinks.map((link) => [link.id, link.kind])),
  )
  const [status, setStatus] = useState<PartnerStatus>(partnerLink?.status ?? 'married')
  const [busy, setBusy] = useState(false)

  async function submit(event: FormEvent) {
    event.preventDefault()
    setBusy(true)
    try {
      if (target.type === 'parent') {
        for (const link of parentLinks) {
          const kind = parentKinds[link.id] ?? link.kind
          if (kind !== link.kind) await updateParentLink(link.id, kind)
        }
      }
      if (target.type === 'partner' && partnerLink && status !== partnerLink.status) {
        await updatePartnerLink(partnerLink.id, status)
      }
      onClose()
    } finally {
      setBusy(false)
    }
  }

  async function removeParent(id: string) {
    if (!window.confirm('¿Quitar esta relación de padres?')) return
    setBusy(true)
    try {
      await deleteParentLink(id)
      onClose()
    } finally {
      setBusy(false)
    }
  }

  async function removePartner() {
    if (!partnerLink || !window.confirm('¿Quitar esta relación de pareja?')) return
    setBusy(true)
    try {
      await deletePartnerLink(partnerLink.id)
      onClose()
    } finally {
      setBusy(false)
    }
  }

  async function removeSibling() {
    if (!siblingLink || !window.confirm('¿Quitar esta relación de hermanos?')) return
    setBusy(true)
    try {
      await deleteSiblingLink(siblingLink.id)
      onClose()
    } finally {
      setBusy(false)
    }
  }

  const missing =
    (target.type === 'parent' && parentLinks.length === 0) ||
    (target.type === 'partner' && !partnerLink)

  return (
    <div className="sheet-backdrop" onClick={onClose}>
      <form className="sheet" onClick={(event) => event.stopPropagation()} onSubmit={submit}>
        <h2>Editar relación</h2>
        {missing ? <p className="muted">Esta relación ya no está en el árbol.</p> : null}

        {target.type === 'parent'
          ? parentLinks.map((link) => {
              const parent = getPerson(data, link.parentId)
              const child = getPerson(data, link.childId)
              if (!parent || !child) return null
              return (
                <div key={link.id} className="relation-edit-stack">
                  <Avatar person={parent} size={64} />
                  <p className="relation-edit-person">{fullName(parent)}</p>
                  <label>
                    Relación
                    <select
                      value={parentKinds[link.id] ?? link.kind}
                      onChange={(event) =>
                        setParentKinds((current) => ({
                          ...current,
                          [link.id]: event.target.value as ParentKind,
                        }))
                      }
                    >
                      <option value="biological">{parentKindLabel('biological')}</option>
                      <option value="adoptive">{parentKindLabel('adoptive')}</option>
                      <option value="step">{parentKindLabel('step')}</option>
                    </select>
                  </label>
                  <Avatar person={child} size={64} />
                  <p className="relation-edit-person">{fullName(child)}</p>
                  <button
                    type="button"
                    className="btn danger"
                    disabled={busy}
                    onClick={() => void removeParent(link.id)}
                  >
                    Quitar relación
                  </button>
                </div>
              )
            })
          : null}

        {target.type === 'partner' && partnerLink ? (
          <div className="relation-edit-stack">
            {(() => {
              const personA = getPerson(data, partnerLink.personAId)
              const personB = getPerson(data, partnerLink.personBId)
              if (!personA || !personB) return <p className="muted">Falta una de las personas.</p>
              return (
                <>
                  <Avatar person={personA} size={64} />
                  <p className="relation-edit-person">{fullName(personA)}</p>
                  <label>
                    Relación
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
                  <Avatar person={personB} size={64} />
                  <p className="relation-edit-person">{fullName(personB)}</p>
                  <button type="button" className="btn danger" disabled={busy} onClick={() => void removePartner()}>
                    Quitar relación
                  </button>
                </>
              )
            })()}
          </div>
        ) : null}

        {target.type === 'sibling' ? (
          <div className="relation-edit-stack">
            {(() => {
              const personA = getPerson(data, target.personAId)
              const personB = getPerson(data, target.personBId)
              if (!personA || !personB) return <p className="muted">Falta una de las personas.</p>
              return (
                <>
                  <Avatar person={personA} size={64} />
                  <p className="relation-edit-person">{fullName(personA)}</p>
                  <p className="relation-edit-kind">Hermanos</p>
                  <Avatar person={personB} size={64} />
                  <p className="relation-edit-person">{fullName(personB)}</p>
                  {siblingLink ? (
                    <button
                      type="button"
                      className="btn danger"
                      disabled={busy}
                      onClick={() => void removeSibling()}
                    >
                      Quitar relación
                    </button>
                  ) : (
                    <p className="muted">Son hermanos porque comparten padres. Editad esa relación de padres para cambiarlo.</p>
                  )}
                </>
              )
            })()}
          </div>
        ) : null}

        <div className="modal-actions">
          <button type="button" className="btn ghost" onClick={onClose}>
            Cancelar
          </button>
          {target.type === 'sibling' && !siblingLink ? null : (
            <button type="submit" className="btn primary" disabled={busy || missing}>
              Guardar
            </button>
          )}
        </div>
      </form>
    </div>
  )
}
