import { initials } from '../lib/names'
import type { Person } from '../types'

export function Avatar({
  person,
  size = 78,
}: {
  person: Person
  size?: number
}) {
  return (
    <div className="avatar" style={{ width: size, height: size }}>
      {person.avatarUrl ? (
        <img src={person.avatarUrl} alt={person.firstName} />
      ) : (
        <span>{initials(person)}</span>
      )}
    </div>
  )
}
