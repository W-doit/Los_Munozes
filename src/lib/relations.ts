import type { FamilyData, Person } from '../types'

export function getPerson(data: FamilyData, id: string): Person | undefined {
  return data.people.find((person) => person.id === id)
}

export function parentsOf(data: FamilyData, personId: string): Person[] {
  const ids = data.parentLinks
    .filter((link) => link.childId === personId)
    .map((link) => link.parentId)
  return uniquePeople(data, ids)
}

export function childrenOf(data: FamilyData, personId: string): Person[] {
  const ids = data.parentLinks
    .filter((link) => link.parentId === personId)
    .map((link) => link.childId)
  return uniquePeople(data, ids)
}

export function partnersOf(data: FamilyData, personId: string): Person[] {
  const ids = data.partnerLinks.flatMap((link) => {
    if (link.personAId === personId) return [link.personBId]
    if (link.personBId === personId) return [link.personAId]
    return []
  })
  return uniquePeople(data, ids)
}

export function siblingsOf(data: FamilyData, personId: string): Person[] {
  const parentIds = new Set(
    data.parentLinks.filter((link) => link.childId === personId).map((link) => link.parentId),
  )
  const fromParents = data.parentLinks
    .filter((link) => parentIds.has(link.parentId) && link.childId !== personId)
    .map((link) => link.childId)
  const explicit = data.siblingLinks.flatMap((link) => {
    if (link.personAId === personId) return [link.personBId]
    if (link.personBId === personId) return [link.personAId]
    return []
  })
  return uniquePeople(data, [...fromParents, ...explicit])
}

export function photosForPerson(data: FamilyData, personId: string) {
  return data.photos.filter((photo) => belongsTo(photo, personId))
}

export function storiesForPerson(data: FamilyData, personId: string) {
  return data.stories.filter((story) => belongsTo(story, personId))
}

function belongsTo(
  item: { personId: string; personIds?: string[]; sharedWith?: string[] },
  personId: string,
) {
  if (item.personIds?.includes(personId)) return true
  return item.personId === personId || Boolean(item.sharedWith?.includes(personId))
}

function uniquePeople(data: FamilyData, ids: string[]): Person[] {
  const seen = new Set<string>()
  const people: Person[] = []
  for (const id of ids) {
    if (seen.has(id)) continue
    const person = getPerson(data, id)
    if (!person) continue
    seen.add(id)
    people.push(person)
  }
  return people
}

export function isAncestor(data: FamilyData, ancestorId: string, personId: string): boolean {
  const stack = [personId]
  const seen = new Set<string>()
  while (stack.length) {
    const current = stack.pop()!
    if (seen.has(current)) continue
    seen.add(current)
    const parents = data.parentLinks
      .filter((link) => link.childId === current)
      .map((link) => link.parentId)
    if (parents.includes(ancestorId)) return true
    stack.push(...parents)
  }
  return false
}

function ancestorCount(data: FamilyData, personId: string, pairA: string, pairB: string): number {
  const stack = [personId]
  const seen = new Set<string>()
  while (stack.length) {
    const current = stack.pop()!
    if (seen.has(current)) continue
    seen.add(current)
    for (const link of data.parentLinks) {
      if (link.childId !== current) continue
      const betweenPair =
        (link.parentId === pairA && link.childId === pairB) ||
        (link.parentId === pairB && link.childId === pairA)
      if (betweenPair) continue
      stack.push(link.parentId)
    }
  }
  return Math.max(0, seen.size - 1)
}

function arePartners(data: FamilyData, personAId: string, personBId: string) {
  return data.partnerLinks.some(
    (link) =>
      (link.personAId === personAId && link.personBId === personBId) ||
      (link.personAId === personBId && link.personBId === personAId),
  )
}

function looksLikeParentalCouple(data: FamilyData, parentId: string, childId: string) {
  return data.parentLinks
    .filter((link) => link.childId === childId && link.parentId !== parentId)
    .some((link) => arePartners(data, parentId, link.parentId))
}

export function isCyclicParentLink(data: FamilyData, parentId: string, childId: string): boolean {
  if (parentId === childId) return true
  const mutual =
    data.parentLinks.some((link) => link.parentId === parentId && link.childId === childId) &&
    data.parentLinks.some((link) => link.parentId === childId && link.childId === parentId)
  if (mutual) {
    const thisLooksReal = looksLikeParentalCouple(data, parentId, childId)
    const reverseLooksReal = looksLikeParentalCouple(data, childId, parentId)
    if (thisLooksReal !== reverseLooksReal) return reverseLooksReal
    const parentAncestors = ancestorCount(data, parentId, parentId, childId)
    const childAncestors = ancestorCount(data, childId, parentId, childId)
    if (parentAncestors !== childAncestors) return parentAncestors < childAncestors
    return parentId > childId
  }
  return isAncestor(data, childId, parentId)
}

export function wouldCreateCycle(data: FamilyData, parentId: string, childId: string): boolean {
  if (parentId === childId) return true
  const stack = [parentId]
  const seen = new Set<string>()
  while (stack.length) {
    const current = stack.pop()!
    if (current === childId) continue
    if (seen.has(current)) continue
    seen.add(current)
    if (current === parentId && seen.size > 1) {
      // continue walking ancestors of the proposed parent
    }
    const ancestors = data.parentLinks
      .filter((link) => link.childId === current)
      .map((link) => link.parentId)
    if (ancestors.includes(childId)) return true
    stack.push(...ancestors)
  }
  return false
}
