import type { FamilyData, Person } from '../types'
import { isCyclicParentLink } from './relations'

export interface FamilyUnit {
  id: string
  title: string
  personAId: string
  personBId: string
  memberIds: string[]
}

const FEMININE_NAMES = new Set([
  'maria',
  'pilar',
  'teresa',
  'dolores',
  'barbara',
  'radha',
  'lola',
  'malva',
  'magdalena',
  'ana',
  'carmen',
  'laura',
  'lucia',
  'elena',
  'sofia',
  'isabel',
  'rosa',
  'marta',
  'paula',
  'clara',
  'alba',
  'nuria',
  'cristina',
  'patricia',
  'beatriz',
  'silvia',
  'monica',
  'andrea',
  'irene',
  'julia',
  'alicia',
  'eva',
])

function foldName(value: string) {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim()
}

function surnameParts(person: Person): string[] {
  return person.lastName
    .split(/\s+/)
    .map((part) => part.trim())
    .filter((part) => part && part !== '?')
}

function firstSurname(person: Person): string {
  return surnameParts(person)[0] ?? person.firstName
}

function lastSurname(person: Person): string {
  const parts = surnameParts(person)
  return parts[parts.length - 1] ?? person.firstName
}

function looksFeminine(person: Person): boolean {
  const first = foldName(person.firstName).split(/\s+/)[0] ?? ''
  if (FEMININE_NAMES.has(first)) return true
  return first.endsWith('a')
}

function orderCouple(a: Person, b: Person): [Person, Person] {
  const aFem = looksFeminine(a)
  const bFem = looksFeminine(b)
  if (aFem !== bFem) return aFem ? [b, a] : [a, b]
  return a.lastName.localeCompare(b.lastName, 'es') <= 0 ? [a, b] : [b, a]
}

export function familyTitle(a: Person, b: Person): string {
  const [left, right] = orderCouple(a, b)
  const leftParts = surnameParts(left)
  const rightParts = surnameParts(right)
  if (!leftParts.length || !rightParts.length) {
    const named = [left, right].find((person) => person.firstName && person.firstName !== '?')
    return named ? named.firstName : `${left.firstName}-${right.firstName}`
  }
  return `${lastSurname(left)}-${firstSurname(right)}`
}

function parentIdsOf(data: FamilyData, personId: string): string[] {
  return [
    ...new Set(
      data.parentLinks
        .filter((link) => link.childId === personId && !isCyclicParentLink(data, link.parentId, link.childId))
        .map((link) => link.parentId),
    ),
  ]
}

function childrenOfParents(data: FamilyData, parentA: string, parentB: string): string[] {
  return data.people
    .filter((person) => {
      const parents = parentIdsOf(data, person.id)
      return parents.includes(parentA) && parents.includes(parentB)
    })
    .map((person) => person.id)
}

function collectDescendants(data: FamilyData, rootIds: string[]): string[] {
  const ids = new Set(rootIds)
  const stack = [...rootIds]
  while (stack.length) {
    const current = stack.pop()!
    for (const link of data.parentLinks) {
      if (link.parentId !== current) continue
      if (isCyclicParentLink(data, link.parentId, link.childId)) continue
      if (ids.has(link.childId)) continue
      ids.add(link.childId)
      stack.push(link.childId)
    }
  }
  return [...ids]
}

function partnersOfIds(data: FamilyData, ids: Set<string>): string[] {
  const extra: string[] = []
  for (const link of data.partnerLinks) {
    if (ids.has(link.personAId) && !ids.has(link.personBId)) extra.push(link.personBId)
    if (ids.has(link.personBId) && !ids.has(link.personAId)) extra.push(link.personAId)
  }
  return extra
}

function coupleKey(a: string, b: string) {
  return [a, b].sort().join(':')
}

export function listFamilyUnits(data: FamilyData): FamilyUnit[] {
  const people = new Map(data.people.map((person) => [person.id, person]))
  const couples = new Map<string, { a: string; b: string }>()

  for (const link of data.partnerLinks) {
    if (!people.has(link.personAId) || !people.has(link.personBId)) continue
    couples.set(coupleKey(link.personAId, link.personBId), { a: link.personAId, b: link.personBId })
  }

  for (const person of data.people) {
    const parents = parentIdsOf(data, person.id)
    if (parents.length < 2) continue
    const [a, b] = parents
    couples.set(coupleKey(a, b), { a, b })
  }

  const units: FamilyUnit[] = []
  for (const couple of couples.values()) {
    const personA = people.get(couple.a)
    const personB = people.get(couple.b)
    if (!personA || !personB) continue
    const children = childrenOfParents(data, couple.a, couple.b)
    const lineage = collectDescendants(data, children)
    const members = new Set<string>([couple.a, couple.b, ...lineage])
    const descendants = new Set(lineage)
    for (const partnerId of partnersOfIds(data, descendants)) members.add(partnerId)
    const [left, right] = orderCouple(personA, personB)
    units.push({
      id: coupleKey(couple.a, couple.b),
      title: familyTitle(personA, personB),
      personAId: left.id,
      personBId: right.id,
      memberIds: [...members],
    })
  }

  return units.sort((a, b) => {
    const aCore =
      [a.personAId, a.personBId].includes('jose-munoz') && [a.personAId, a.personBId].includes('maria-del-pilar-lopez')
        ? 1
        : 0
    const bCore =
      [b.personAId, b.personBId].includes('jose-munoz') && [b.personAId, b.personBId].includes('maria-del-pilar-lopez')
        ? 1
        : 0
    if (aCore !== bCore) return bCore - aCore
    if (b.memberIds.length !== a.memberIds.length) return b.memberIds.length - a.memberIds.length
    return a.title.localeCompare(b.title, 'es')
  })
}

export function sliceFamily(data: FamilyData, memberIds: string[]): FamilyData {
  const ids = new Set(memberIds)
  return {
    people: data.people.filter((person) => ids.has(person.id)),
    parentLinks: data.parentLinks.filter(
      (link) =>
        ids.has(link.parentId) &&
        ids.has(link.childId) &&
        !isCyclicParentLink(data, link.parentId, link.childId),
    ),
    partnerLinks: data.partnerLinks.filter((link) => ids.has(link.personAId) && ids.has(link.personBId)),
    siblingLinks: data.siblingLinks.filter((link) => ids.has(link.personAId) && ids.has(link.personBId)),
    photos: data.photos.filter((photo) => {
      const photoIds = photo.personIds?.length ? photo.personIds : [photo.personId, ...photo.sharedWith]
      return photoIds.some((id) => ids.has(id))
    }),
    stories: data.stories.filter((story) => {
      const storyIds = story.personIds?.length ? story.personIds : [story.personId, ...story.sharedWith]
      return storyIds.some((id) => ids.has(id))
    }),
    nodePositions: {},
  }
}
