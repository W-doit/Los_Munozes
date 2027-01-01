import { useMemo, useState } from 'react'
import { TreeCanvas } from './TreeCanvas'
import type { RelationEditTarget } from './RelationEditor'
import { listFamilyUnits, sliceFamily } from '../lib/families'
import { fullName } from '../lib/names'
import type { UnknownParent } from '../lib/layout'
import type { FamilyData } from '../types'

export function FamilyUnits({
  data,
  canEdit,
  onSelect,
  onEditRelation,
  onEditPerson,
  onEditUnknownParent,
}: {
  data: FamilyData
  canEdit: boolean
  onSelect: (id: string) => void
  onEditRelation?: (target: RelationEditTarget) => void
  onEditPerson?: (id: string) => void
  onEditUnknownParent?: (placeholder: UnknownParent) => void
}) {
  const units = useMemo(() => listFamilyUnits(data), [data])
  const [activeId, setActiveId] = useState(units[0]?.id ?? '')
  const active = units.find((unit) => unit.id === activeId) ?? units[0]
  const slice = useMemo(() => (active ? sliceFamily(data, active.memberIds) : data), [active, data])
  const personA = data.people.find((person) => person.id === active?.personAId)
  const personB = data.people.find((person) => person.id === active?.personBId)

  if (!active || !personA || !personB) {
    return (
      <div className="empty-state">
        <h2>Todavía no hay familias</h2>
        <p>Cuando una pareja se una, aquí aparecerá su familia y todos sus descendientes.</p>
      </div>
    )
  }

  return (
    <div className="families-block">
      <div className="family-picker" role="tablist" aria-label="Familias">
        {units.map((unit) => (
          <button
            key={unit.id}
            type="button"
            role="tab"
            aria-selected={unit.id === active.id}
            className={unit.id === active.id ? 'active' : ''}
            onClick={() => setActiveId(unit.id)}
          >
            Familia {unit.title}
          </button>
        ))}
      </div>
      <div className="family-heading">
        <p className="eyebrow">Familia</p>
        <h2>Familia {active.title}</h2>
        <p>
          {fullName(personA)} y {fullName(personB)} · {active.memberIds.length} personas
        </p>
      </div>
      <TreeCanvas
        data={slice}
        canEdit={canEdit}
        canDragNodes={false}
        onSelect={onSelect}
        onEditRelation={onEditRelation}
        onEditPerson={onEditPerson}
        onEditUnknownParent={onEditUnknownParent}
      />
    </div>
  )
}
