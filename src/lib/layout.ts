import type { FamilyData, Person } from '../types'
import { partnersOf, parentsOf, siblingsOf } from './relations'

export const NODE_W = 128
export const NODE_H = 162
export const AVATAR = 78

export interface LaidOutPerson {
  person: Person
  x: number
  y: number
  generation: number
}

export interface TreeLink {
  id: string
  kind: 'partner' | 'sibling' | 'descent'
  x1: number
  y1: number
  x2: number
  y2: number
  mx?: number
  my?: number
}

export interface UnknownParent {
  id: string
  x: number
  y: number
  childIds: string[]
}

export interface TreeLayout {
  nodes: LaidOutPerson[]
  placeholders: UnknownParent[]
  links: TreeLink[]
  width: number
  height: number
}

const H_GAP = 28
const V_GAP = 92
const PAD_X = 80
const PAD_Y = 72

export function layoutFamily(data: FamilyData): TreeLayout {
  if (data.people.length === 0) {
    return { nodes: [], placeholders: [], links: [], width: 800, height: 600 }
  }

  const generations = assignGenerations(data)
  const byGen = new Map<number, Person[]>()
  for (const person of data.people) {
    const gen = generations.get(person.id) ?? 0
    const list = byGen.get(gen) ?? []
    list.push(person)
    byGen.set(gen, list)
  }

  const gens = [...byGen.keys()].sort((a, b) => a - b)
  const minGen = gens[0] ?? 0
  const positions = new Map<string, { x: number; y: number; generation: number }>()

  for (const gen of gens) {
    const people = byGen.get(gen) ?? []
    const y = PAD_Y + (gen - minGen) * (NODE_H + V_GAP)
    const clusters = buildClusters(data, people, gen, generations).sort(
      (a, b) => clusterScore(data, a, positions) - clusterScore(data, b, positions),
    )
    let x = PAD_X
    for (const cluster of clusters) {
      for (const member of cluster) {
        positions.set(member.id, { x, y, generation: gen })
        x += NODE_W + H_GAP
      }
      x += 16
    }
  }

  centerParentsOverChildren(data, positions)
  resolveClusterOverlaps(data, positions)

  const placeholders = placeUnknownParents(data, positions)
  const nodes: LaidOutPerson[] = data.people.map((person) => {
    const pos = positions.get(person.id) ?? { x: PAD_X, y: PAD_Y, generation: 0 }
    return { person, ...pos }
  })

  const links = [...buildLinks(data, positions), ...buildUnknownParentLinks(placeholders, positions)]
  const maxX = Math.max(
    ...nodes.map((node) => node.x),
    ...placeholders.map((node) => node.x),
    0,
  ) + NODE_W + PAD_X
  const maxY = Math.max(
    ...nodes.map((node) => node.y),
    ...placeholders.map((node) => node.y),
    0,
  ) + NODE_H + PAD_Y

  return {
    nodes,
    placeholders,
    links,
    width: Math.max(maxX, 720),
    height: Math.max(maxY, 560),
  }
}

function parentIdsOf(data: FamilyData, personId: string): string[] {
  return [...new Set(data.parentLinks.filter((link) => link.childId === personId).map((link) => link.parentId))]
}

function unknownParentGroups(data: FamilyData): { key: string; childIds: string[]; parentIds: string[] }[] {
  const groups = new Map<string, { childIds: string[]; parentIds: string[] }>()

  for (const person of data.people) {
    const parentIds = parentIdsOf(data, person.id).sort()
    if (parentIds.length >= 2) continue
    const key = parentIds.length
      ? `parents:${parentIds.join(',')}`
      : `solo:${[person.id, ...siblingsOf(data, person.id).map((sibling) => sibling.id)].sort().join(',')}`
    const group = groups.get(key) ?? { childIds: [], parentIds }
    if (!group.childIds.includes(person.id)) group.childIds.push(person.id)
    groups.set(key, group)
  }

  return [...groups.entries()].map(([key, group]) => ({ key, ...group }))
}

function placeUnknownParents(
  data: FamilyData,
  positions: Map<string, { x: number; y: number; generation: number }>,
): UnknownParent[] {
  const placeholders: UnknownParent[] = []

  for (const group of unknownParentGroups(data)) {
    const childPos = group.childIds
      .map((id) => positions.get(id))
      .filter((pos): pos is { x: number; y: number; generation: number } => Boolean(pos))
    if (!childPos.length) continue

    const knownParent = group.parentIds[0] ? positions.get(group.parentIds[0]) : undefined
    const childMid =
      childPos.reduce((sum, pos) => sum + pos.x + NODE_W / 2, 0) / childPos.length
    const x = knownParent ? knownParent.x + NODE_W + H_GAP : childMid - NODE_W / 2
    const y = knownParent ? knownParent.y : Math.min(...childPos.map((pos) => pos.y)) - NODE_H - V_GAP
    placeholders.push({
      id: `unknown-${group.key}`,
      x,
      y,
      childIds: group.childIds,
    })
  }

  resolveUnknownParentOverlaps(data, positions, placeholders)

  const minX = Math.min(
    ...[...positions.values()].map((pos) => pos.x),
    ...placeholders.map((node) => node.x),
    PAD_X,
  )
  const minY = Math.min(
    ...[...positions.values()].map((pos) => pos.y),
    ...placeholders.map((node) => node.y),
    PAD_Y,
  )
  const shiftX = Math.max(0, PAD_X - minX)
  const shiftY = Math.max(0, PAD_Y - minY)
  if (shiftX || shiftY) {
    for (const pos of positions.values()) {
      pos.x += shiftX
      pos.y += shiftY
    }
    for (const node of placeholders) {
      node.x += shiftX
      node.y += shiftY
    }
  }

  return placeholders
}

function resolveUnknownParentOverlaps(
  data: FamilyData,
  positions: Map<string, { x: number; y: number; generation: number }>,
  placeholders: UnknownParent[],
) {
  const rowKey = (y: number) => Math.round(y)
  const occupied = new Map<number, { start: number; end: number }[]>()

  const addRange = (y: number, start: number, end: number) => {
    const key = rowKey(y)
    const list = occupied.get(key) ?? []
    list.push({ start, end })
    occupied.set(key, list)
  }

  const overlaps = (y: number, x: number) => {
    const list = occupied.get(rowKey(y)) ?? []
    return list.some((range) => x < range.end + H_GAP && x + NODE_W + H_GAP > range.start)
  }

  for (const [id, pos] of positions) {
    addRange(pos.y, pos.x, pos.x + NODE_W)
    for (const partner of partnersOf(data, id)) {
      const other = positions.get(partner.id)
      if (!other || Math.abs(other.y - pos.y) > 8 || other.x < pos.x) continue
      addRange(pos.y, pos.x, other.x + NODE_W)
    }
  }

  const ordered = [...placeholders].sort((a, b) => a.y - b.y || a.x - b.x)
  for (const placeholder of ordered) {
    let nextX = placeholder.x
    if (overlaps(placeholder.y, nextX)) {
      let found = false
      for (let delta = 4; delta < 4000; delta += 4) {
        const right = placeholder.x + delta
        const left = placeholder.x - delta
        if (!overlaps(placeholder.y, right)) {
          nextX = right
          found = true
          break
        }
        if (!overlaps(placeholder.y, left)) {
          nextX = left
          found = true
          break
        }
      }
      if (!found) nextX = placeholder.x
    }
    placeholder.x = nextX
    addRange(placeholder.y, placeholder.x, placeholder.x + NODE_W)
  }
}

function buildUnknownParentLinks(
  placeholders: UnknownParent[],
  positions: Map<string, { x: number; y: number }>,
): TreeLink[] {
  const links: TreeLink[] = []
  for (const placeholder of placeholders) {
    const originX = placeholder.x + NODE_W / 2
    const originY = placeholder.y + AVATAR + 8
    for (const childId of placeholder.childIds) {
      const child = positions.get(childId)
      if (!child) continue
      const childX = child.x + NODE_W / 2
      const childY = child.y
      links.push({
        id: `unknown-descent-${placeholder.id}-${childId}`,
        kind: 'descent',
        x1: originX,
        y1: originY,
        x2: childX,
        y2: childY,
        mx: originX,
        my: originY + (childY - originY) / 2,
      })
    }
  }
  return links
}

function assignGenerations(data: FamilyData): Map<string, number> {
  const gen = new Map<string, number>()
  for (const person of data.people) gen.set(person.id, 0)

  for (let i = 0; i < data.people.length + 8; i += 1) {
    let changed = false
    for (const link of data.parentLinks) {
      const parentGen = gen.get(link.parentId) ?? 0
      const childGen = gen.get(link.childId) ?? 0
      if (childGen < parentGen + 1) {
        gen.set(link.childId, parentGen + 1)
        changed = true
      }
      if (parentGen < childGen - 1) {
        gen.set(link.parentId, childGen - 1)
        changed = true
      }
    }
    for (const link of data.partnerLinks) {
      const a = gen.get(link.personAId) ?? 0
      const b = gen.get(link.personBId) ?? 0
      const next = Math.max(a, b)
      if (a !== next) {
        gen.set(link.personAId, next)
        changed = true
      }
      if (b !== next) {
        gen.set(link.personBId, next)
        changed = true
      }
    }
    for (const link of data.siblingLinks) {
      const a = gen.get(link.personAId) ?? 0
      const b = gen.get(link.personBId) ?? 0
      const next = Math.max(a, b)
      if (a !== next) {
        gen.set(link.personAId, next)
        changed = true
      }
      if (b !== next) {
        gen.set(link.personBId, next)
        changed = true
      }
    }
    if (!changed) break
  }

  const min = Math.min(...gen.values())
  if (min !== 0) {
    for (const [id, value] of gen) gen.set(id, value - min)
  }
  return gen
}

function buildClusters(
  data: FamilyData,
  people: Person[],
  gen: number,
  generations: Map<string, number>,
): Person[][] {
  const remaining = new Set(people.map((person) => person.id))
  const byId = new Map(people.map((person) => [person.id, person]))
  const clusters: Person[][] = []

  while (remaining.size) {
    const startId = remaining.values().next().value as string
    const cluster: Person[] = []
    const queue = [startId]
    const seen = new Set<string>()
    while (queue.length) {
      const currentId = queue.shift()!
      if (seen.has(currentId) || !remaining.has(currentId)) continue
      if ((generations.get(currentId) ?? 0) !== gen) continue
      seen.add(currentId)
      remaining.delete(currentId)
      const current = byId.get(currentId)
      if (current) cluster.push(current)
      for (const partner of partnersOf(data, currentId)) {
        if (!seen.has(partner.id)) queue.push(partner.id)
      }
    }
    clusters.push(orderCluster(data, cluster))
  }

  return clusters
}

function orderCluster(data: FamilyData, cluster: Person[]): Person[] {
  if (cluster.length <= 2) return cluster
  const ids = new Set(cluster.map((person) => person.id))
  const hub = [...cluster].sort(
    (a, b) =>
      partnersOf(data, b.id).filter((partner) => ids.has(partner.id)).length -
      partnersOf(data, a.id).filter((partner) => ids.has(partner.id)).length,
  )[0]
  const others = cluster.filter((person) => person.id !== hub.id)
  if (others.length === 2) return [others[0], hub, others[1]]
  return [hub, ...others]
}

function clusterScore(
  data: FamilyData,
  cluster: Person[],
  positions: Map<string, { x: number }>,
): number {
  const scores = cluster.map((person) => score(data, person, positions))
  return scores.reduce((sum, value) => sum + value, 0) / scores.length
}

function score(
  data: FamilyData,
  person: Person,
  positions: Map<string, { x: number }>,
): number {
  const parents = parentsOf(data, person.id)
  const parentXs = parents
    .map((parent) => positions.get(parent.id)?.x)
    .filter((value): value is number => value !== undefined)
  if (parentXs.length) {
    return parentXs.reduce((sum, value) => sum + value, 0) / parentXs.length
  }
  const siblings = siblingsOf(data, person.id)
  const siblingXs = siblings
    .map((sibling) => positions.get(sibling.id)?.x)
    .filter((value): value is number => value !== undefined)
  if (siblingXs.length) {
    return siblingXs.reduce((sum, value) => sum + value, 0) / siblingXs.length
  }
  return person.lastName.localeCompare('') + person.firstName.charCodeAt(0)
}

function centerParentsOverChildren(
  data: FamilyData,
  positions: Map<string, { x: number; y: number; generation: number }>,
) {
  const generations = [...new Set([...positions.values()].map((pos) => pos.generation))].sort(
    (a, b) => b - a,
  )

  for (const gen of generations) {
    const ids = [...positions.entries()]
      .filter(([, pos]) => pos.generation === gen)
      .map(([id]) => id)
    const clusters = clusterIds(data, ids)

    for (const cluster of clusters) {
      const childXs = cluster.flatMap((parentId) =>
        data.parentLinks
          .filter((link) => link.parentId === parentId)
          .map((link) => positions.get(link.childId)?.x)
          .filter((value): value is number => value !== undefined),
      )
      if (!childXs.length) continue
      const childMid = (Math.min(...childXs) + Math.max(...childXs)) / 2
      const clusterXs = cluster
        .map((id) => positions.get(id)?.x)
        .filter((value): value is number => value !== undefined)
      const clusterMid = (Math.min(...clusterXs) + Math.max(...clusterXs)) / 2
      const delta = childMid - clusterMid
      for (const id of cluster) {
        const pos = positions.get(id)
        if (pos) pos.x += delta
      }
    }
  }
}

function clusterIds(data: FamilyData, ids: string[]): string[][] {
  const remaining = new Set(ids)
  const clusters: string[][] = []
  while (remaining.size) {
    const start = remaining.values().next().value as string
    const cluster: string[] = []
    const queue = [start]
    const seen = new Set<string>()
    while (queue.length) {
      const current = queue.shift()!
      if (seen.has(current) || !remaining.has(current)) continue
      seen.add(current)
      remaining.delete(current)
      cluster.push(current)
      for (const partner of partnersOf(data, current)) {
        if (!seen.has(partner.id)) queue.push(partner.id)
      }
    }
    clusters.push(cluster)
  }
  return clusters
}

function resolveClusterOverlaps(
  data: FamilyData,
  positions: Map<string, { x: number; y: number; generation: number }>,
) {
  const byGen = new Map<number, string[]>()
  for (const [id, pos] of positions) {
    const list = byGen.get(pos.generation) ?? []
    list.push(id)
    byGen.set(pos.generation, list)
  }

  for (const ids of byGen.values()) {
    const clusters = clusterIds(data, ids)
      .map((cluster) => ({
        cluster,
        minX: Math.min(...cluster.map((id) => positions.get(id)?.x ?? 0)),
      }))
      .sort((a, b) => a.minX - b.minX)

    let cursor = PAD_X
    for (const item of clusters) {
      const ordered = [...item.cluster].sort(
        (a, b) => (positions.get(a)?.x ?? 0) - (positions.get(b)?.x ?? 0),
      )
      const minX = Math.min(...ordered.map((id) => positions.get(id)?.x ?? 0))
      const shift = Math.max(0, cursor - minX)
      for (const id of ordered) {
        const pos = positions.get(id)
        if (pos) pos.x += shift
      }
      const maxX = Math.max(...ordered.map((id) => positions.get(id)?.x ?? 0))
      cursor = maxX + NODE_W + H_GAP + 16
    }
  }
}

function buildLinks(
  data: FamilyData,
  positions: Map<string, { x: number; y: number }>,
): TreeLink[] {
  const links: TreeLink[] = []

  for (const link of data.partnerLinks) {
    const a = positions.get(link.personAId)
    const b = positions.get(link.personBId)
    if (!a || !b) continue
    const left = a.x < b.x ? a : b
    const right = a.x < b.x ? b : a
    links.push({
      id: `partner-${link.id}`,
      kind: 'partner',
      x1: left.x + NODE_W / 2 + AVATAR / 2 - 4,
      y1: left.y + AVATAR / 2,
      x2: right.x + NODE_W / 2 - AVATAR / 2 + 4,
      y2: right.y + AVATAR / 2,
    })
  }

  const drawnSiblings = new Set<string>()
  for (const person of data.people) {
    const siblings = siblingsOf(data, person.id)
    for (const sibling of siblings) {
      const key = [person.id, sibling.id].sort().join(':')
      if (drawnSiblings.has(key)) continue
      drawnSiblings.add(key)
      const a = positions.get(person.id)
      const b = positions.get(sibling.id)
      if (!a || !b) continue
      if (Math.abs(a.y - b.y) > 8) continue
      const left = a.x < b.x ? a : b
      const right = a.x < b.x ? b : a
      if (right.x - left.x > NODE_W + H_GAP + 40) continue
      links.push({
        id: `sibling-${key}`,
        kind: 'sibling',
        x1: left.x + NODE_W / 2 + AVATAR / 2 - 2,
        y1: left.y + AVATAR / 2 + 10,
        x2: right.x + NODE_W / 2 - AVATAR / 2 + 2,
        y2: right.y + AVATAR / 2 + 10,
      })
    }
  }

  const children = new Map<string, string[]>()
  for (const link of data.parentLinks) {
    const list = children.get(link.childId) ?? []
    list.push(link.parentId)
    children.set(link.childId, list)
  }

  for (const [childId, parentIds] of children) {
    const child = positions.get(childId)
    if (!child) continue
    const parentPos = parentIds
      .map((id) => positions.get(id))
      .filter((pos): pos is { x: number; y: number } => Boolean(pos))
    if (!parentPos.length) continue
    const originX =
      parentPos.reduce((sum, pos) => sum + pos.x + NODE_W / 2, 0) / parentPos.length
    const originY = Math.max(...parentPos.map((pos) => pos.y)) + AVATAR + 8
    const childX = child.x + NODE_W / 2
    const childY = child.y
    const midY = originY + (childY - originY) / 2
    links.push({
      id: `descent-${childId}`,
      kind: 'descent',
      x1: originX,
      y1: originY,
      x2: childX,
      y2: childY,
      mx: originX,
      my: midY,
    })
  }

  return links
}
