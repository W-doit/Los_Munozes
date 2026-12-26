import type { Person } from '../types'

export function fullName(person: Person): string {
  return `${person.firstName} ${person.lastName}`.trim()
}

export function initials(person: Person): string {
  const first = person.firstName.trim().charAt(0)
  const last = person.lastName.trim().charAt(0)
  return `${first}${last}`.toUpperCase() || '?'
}

export function formatYear(value: string): string {
  if (!value) return ''
  const year = value.slice(0, 4)
  return /^\d{4}$/.test(year) ? year : value
}

export function lifespan(person: Person): string {
  const born = formatYear(person.birthDate)
  const died = formatYear(person.deathDate)
  if (born && died) return `${born} – ${died}`
  if (born) return born
  if (died) return `† ${died}`
  return ''
}

export function parentKindLabel(kind: string): string {
  if (kind === 'adoptive') return 'Adoptivo/a'
  if (kind === 'step') return 'Padrastro / madrastra'
  return 'Biológico/a'
}

export function partnerStatusLabel(status: string): string {
  if (status === 'partner') return 'Pareja'
  if (status === 'divorced') return 'Divorcio'
  if (status === 'separated') return 'Separación'
  return 'Matrimonio'
}
