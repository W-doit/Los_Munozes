import type { FamilyData, NodePosition, Person } from '../types'
import { isCyclicParentLink, partnersOf } from './relations'

export const NODE_W = 128
export const NODE_H = 162
export const AVATAR = 78

export interface LaidOutPerson {
  person: Person
  x: number
  y: number
  generation: number
}

export type TreeRelation =
  | { type: 'partner'; linkId: string; personAId: string; personBId: string }
  | { type: 'parents'; childId: string; parentIds: string[] }
  | { type: 'sibling'; personAId: string; personBId: string }

export interface TreeLink {
  id: string
  kind: 'partner' | 'sibling' | 'descent'
  x1: number
  y1: number
  x2: number
  y2: number
  mx?: number
  my?: number
  points?: { x: number; y: number }[]
  relation?: TreeRelation
}

export interface UnknownParent {
  id: string
  x: number
  y: number
  childIds: string[]
  parentIds: string[]
}

export interface TreeLayout {
  nodes: LaidOutPerson[]
  placeholders: UnknownParent[]
  links: TreeLink[]
  width: number
  height: number
}

type Position = { x: number; y: number; generation: number }

const H_GAP = 28
const FAMILY_GAP = 52
const V_GAP = 92
const PAD_X = 80
const PAD_Y = 72
const BAR_OFFSET = 28

export function layoutFamily(
  data: FamilyData,
  positionsOverride?: Record<string, NodePosition>,
): TreeLayout {
  if (data.people.length === 0) {
    return { nodes: [], placeholders: [], links: [], width: 800, height: 600 }
  }

  const generations = assignGenerations(data)
  const positions = placeGenerations(data, generations)
  alignFamilyBlocks(data, positions)

  const placeholders = placeUnknownParents(data, positions)
  insertPlaceholderSlots(data, positions, placeholders)
  alignFamilyBlocks(data, positions)
  placeUnknownParentsBesideAnchors(data, positions, placeholders)
  insertPlaceholderSlots(data, positions, placeholders)
  centerParentsOverChildren(data, positions)
  resolveUnitOverlaps(data, positions)
  placeDisconnectedPeople(data, positions)
  placeUnknownParentsBesideAnchors(data, positions, placeholders)
  insertPlaceholderSlots(data, positions, placeholders)
  centerParentsOverChildren(data, positions)
  resolveUnitOverlaps(data, positions)
  placeUnknownParentsBesideAnchors(data, positions, placeholders)
  insertPlaceholderSlots(data, positions, placeholders)
  lockGenerationRows(data, positions, placeholders)
  arrangeMunozTree(data, positions)
  placeUnknownParentsBesideAnchors(data, positions, placeholders)
  separateUnknownParents(positions, placeholders)
  shiftLayoutToPadding(positions, placeholders)

  const nodes: LaidOutPerson[] = data.people.map((person) => {
    const pos = positions.get(person.id) ?? { x: PAD_X, y: PAD_Y, generation: 0 }
    return { person, ...pos }
  })

  applySavedPositions(nodes, placeholders, positions, positionsOverride ?? data.nodePositions)

  const links = [...buildLinks(data, positions, placeholders), ...buildUnknownParentLinks(data, placeholders, positions)]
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

export function positionsFromLayout(layout: TreeLayout): Record<string, NodePosition> {
  const positions: Record<string, NodePosition> = {}
  for (const node of layout.nodes) positions[node.person.id] = { x: node.x, y: node.y }
  for (const node of layout.placeholders) positions[node.id] = { x: node.x, y: node.y }
  return positions
}

function applySavedPositions(
  nodes: LaidOutPerson[],
  placeholders: UnknownParent[],
  positions: Map<string, Position>,
  saved?: Record<string, NodePosition>,
) {
  if (!saved) return
  for (const node of nodes) {
    const next = saved[node.person.id]
    if (!next) continue
    node.x = next.x
    node.y = next.y
    const current = positions.get(node.person.id)
    positions.set(node.person.id, {
      x: next.x,
      y: next.y,
      generation: current?.generation ?? node.generation,
    })
  }
  for (const placeholder of placeholders) {
    const next = saved[placeholder.id]
    if (!next) continue
    placeholder.x = next.x
    placeholder.y = next.y
  }
}

function layoutParentLinks(data: FamilyData) {
  return data.parentLinks.filter((link) => !isCyclicParentLink(data, link.parentId, link.childId))
}

function parentIdsOf(data: FamilyData, personId: string): string[] {
  return [...new Set(layoutParentLinks(data).filter((link) => link.childId === personId).map((link) => link.parentId))]
}

function childrenIdsOf(data: FamilyData, personId: string): string[] {
  return [...new Set(layoutParentLinks(data).filter((link) => link.parentId === personId).map((link) => link.childId))]
}

function siblingIdsOf(data: FamilyData, personId: string): string[] {
  const parentIds = new Set(parentIdsOf(data, personId))
  const fromParents = layoutParentLinks(data)
    .filter((link) => parentIds.has(link.parentId) && link.childId !== personId)
    .map((link) => link.childId)
  const explicit = data.siblingLinks.flatMap((link) => {
    if (link.personAId === personId) return [link.personBId]
    if (link.personBId === personId) return [link.personAId]
    return []
  })
  return [...new Set([...fromParents, ...explicit])]
}

function unknownParentGroups(data: FamilyData): { key: string; childIds: string[]; parentIds: string[] }[] {
  const groups = new Map<string, { childIds: string[]; parentIds: string[] }>()

  for (const person of data.people) {
    const parentIds = parentIdsOf(data, person.id).sort()
    if (parentIds.length >= 2) continue
    if (parentIds.length === 0 && partnersOf(data, person.id).length > 0) continue
    const key = parentIds.length
      ? `parents:${parentIds.join(',')}`
      : `solo:${[person.id, ...siblingIdsOf(data, person.id)].sort().join(',')}`
    const group = groups.get(key) ?? { childIds: [], parentIds }
    if (!group.childIds.includes(person.id)) group.childIds.push(person.id)
    groups.set(key, group)
  }

  return [...groups.entries()].map(([key, group]) => ({ key, ...group }))
}

function placeUnknownParents(data: FamilyData, positions: Map<string, Position>): UnknownParent[] {
  const placeholders: UnknownParent[] = []

  for (const group of unknownParentGroups(data)) {
    const childPos = group.childIds
      .map((id) => positions.get(id))
      .filter((pos): pos is Position => Boolean(pos))
    if (!childPos.length) continue

    const knownParent = group.parentIds[0] ? positions.get(group.parentIds[0]) : undefined
    const childMid = childPos.reduce((sum, pos) => sum + pos.x + NODE_W / 2, 0) / childPos.length
    let x = childMid - NODE_W / 2
    let y = Math.min(...childPos.map((pos) => pos.y)) - NODE_H - V_GAP

    if (knownParent) {
      const unit = partnerUnitOf(data, positions, group.parentIds[0]) ?? [group.parentIds[0]]
      const bounds = blockBounds(unit, positions)
      x = bounds.maxX + NODE_W + H_GAP
      y = knownParent.y
    }

    placeholders.push({
      id: `unknown-${group.key}`,
      x,
      y,
      childIds: group.childIds,
      parentIds: group.parentIds,
    })
  }

  return placeholders
}

function placeDisconnectedPeople(data: FamilyData, positions: Map<string, Position>) {
  const connected = new Set<string>()
  for (const link of layoutParentLinks(data)) {
    connected.add(link.parentId)
    connected.add(link.childId)
  }
  for (const link of data.partnerLinks) {
    connected.add(link.personAId)
    connected.add(link.personBId)
  }
  for (const link of data.siblingLinks) {
    connected.add(link.personAId)
    connected.add(link.personBId)
  }

  const generations = [...new Set([...positions.values()].map((pos) => pos.generation))]
  for (const gen of generations) {
    const row = [...positions.entries()].filter(([, pos]) => pos.generation === gen)
    const attached = row.filter(([id]) => connected.has(id))
    const loose = row.filter(([id]) => !connected.has(id)).sort((a, b) => a[1].x - b[1].x)
    if (!loose.length) continue
    let cursor = attached.length
      ? Math.max(...attached.map(([, pos]) => pos.x)) + NODE_W + FAMILY_GAP
      : PAD_X
    for (const [, pos] of loose) {
      pos.x = cursor
      cursor += NODE_W + H_GAP
    }
  }
}

function placeUnknownParentsBesideAnchors(
  data: FamilyData,
  positions: Map<string, Position>,
  placeholders: UnknownParent[],
) {
  const groups = unknownParentGroups(data)
  for (const placeholder of placeholders) {
    const group = groups.find((item) => `unknown-${item.key}` === placeholder.id)
    if (!group) continue
    const childPos = group.childIds
      .map((id) => positions.get(id))
      .filter((pos): pos is Position => Boolean(pos))
    if (!childPos.length) continue
    const knownParent = group.parentIds[0] ? positions.get(group.parentIds[0]) : undefined
    if (knownParent) {
      const unit = partnerUnitOf(data, positions, group.parentIds[0]) ?? [group.parentIds[0]]
      placeholder.x = blockBounds(unit, positions).maxX + NODE_W + H_GAP
      placeholder.y = knownParent.y
      continue
    }
    const childMid = childPos.reduce((sum, pos) => sum + pos.x + NODE_W / 2, 0) / childPos.length
    placeholder.x = childMid - NODE_W / 2
    placeholder.y = Math.min(...childPos.map((pos) => pos.y)) - NODE_H - V_GAP
  }
}

function insertPlaceholderSlots(
  data: FamilyData,
  positions: Map<string, Position>,
  placeholders: UnknownParent[],
) {
  const ordered = [...placeholders].sort((a, b) => b.y - a.y || b.x - a.x)
  for (const placeholder of ordered) {
    const rowPeople = [...positions.entries()].filter(([, pos]) => Math.abs(pos.y - placeholder.y) < 8)
    let slotX = placeholder.x
    for (const [id] of rowPeople) {
      const unit = partnerUnitOf(data, positions, id) ?? [id]
      if (unit.length < 2) continue
      const bounds = blockBounds(unit, positions)
      if (slotX > bounds.minX && slotX < bounds.maxX) {
        slotX = slotX - bounds.minX < bounds.maxX - slotX ? bounds.minX - NODE_W - H_GAP : bounds.maxX + NODE_W + H_GAP
      }
    }

    const occupied =
      rowPeople.some(([, pos]) => slotX < pos.x + NODE_W + H_GAP && slotX + NODE_W + H_GAP > pos.x) ||
      placeholders.some(
        (other) =>
          other !== placeholder &&
          Math.abs(other.y - placeholder.y) < 8 &&
          slotX < other.x + NODE_W + H_GAP &&
          slotX + NODE_W + H_GAP > other.x,
      )
    if (occupied) {
      const slot = NODE_W + H_GAP
      for (const [, pos] of rowPeople) {
        if (pos.x >= slotX) pos.x += slot
      }
      for (const other of placeholders) {
        if (other !== placeholder && Math.abs(other.y - placeholder.y) < 8 && other.x >= slotX) other.x += slot
      }
    }
    placeholder.x = slotX
  }
}


function placeholderForChild(placeholders: UnknownParent[], childId: string): UnknownParent | undefined {
  return placeholders.find((placeholder) => placeholder.childIds.includes(childId))
}

function buildUnknownParentLinks(
  data: FamilyData,
  placeholders: UnknownParent[],
  positions: Map<string, Position>,
): TreeLink[] {
  const links: TreeLink[] = []
  for (const placeholder of placeholders) {
    const knownParentId = unknownParentGroups(data).find((group) => `unknown-${group.key}` === placeholder.id)
      ?.parentIds[0]
    if (knownParentId && positions.has(knownParentId)) continue

    const originX = placeholder.x + NODE_W / 2
    const originY = placeholder.y + AVATAR + 8
    const childPositions = placeholder.childIds
      .map((id) => ({ id, pos: positions.get(id) }))
      .filter((item): item is { id: string; pos: Position } => Boolean(item.pos))
    if (!childPositions.length) continue
    const barY = Math.max(originY + 18, Math.min(...childPositions.map((item) => item.pos.y)) - BAR_OFFSET)

    for (const child of childPositions) {
      const childX = child.pos.x + NODE_W / 2
      links.push({
        id: `unknown-descent-${placeholder.id}-${child.id}`,
        kind: 'descent',
        x1: originX,
        y1: originY,
        x2: childX,
        y2: child.pos.y,
        mx: originX,
        my: barY,
        points: descentPoints(originX, originY, childX, child.pos.y, barY),
      })
    }
  }
  return links
}

function parentLineY(
  parentIds: string[],
  positions: Map<string, Position>,
  placeholder?: UnknownParent,
) {
  const parentPos = parentIds
    .map((id) => positions.get(id))
    .filter((pos): pos is Position => Boolean(pos))
  if (placeholder) parentPos.push({ x: placeholder.x, y: placeholder.y, generation: 0 })
  if (!parentPos.length) return AVATAR
  if (parentPos.length === 1) return parentPos[0].y + AVATAR + 8
  const y1 = parentPos[0].y + AVATAR / 2
  const y2 = parentPos[1].y + AVATAR / 2
  if (Math.abs(parentPos[0].y - parentPos[1].y) < 8) return y1
  return Math.min(y1, y2) - 18
}

function descentPoints(originX: number, originY: number, childX: number, childY: number, barY: number) {
  return [
    { x: originX, y: originY },
    { x: originX, y: barY },
    { x: childX, y: barY },
    { x: childX, y: childY },
  ]
}

export function assignGenerations(data: FamilyData): Map<string, number> {
  const gen = new Map<string, number>()
  for (const person of data.people) gen.set(person.id, 0)

  for (let i = 0; i < data.people.length + 8; i += 1) {
    let changed = false
    for (const link of data.parentLinks) {
      if (isCyclicParentLink(data, link.parentId, link.childId)) continue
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
    for (const person of data.people) {
      for (const siblingId of siblingIdsOf(data, person.id)) {
        const a = gen.get(person.id) ?? 0
        const b = gen.get(siblingId) ?? 0
        const next = Math.max(a, b)
        if (a !== next) {
          gen.set(person.id, next)
          changed = true
        }
        if (b !== next) {
          gen.set(siblingId, next)
          changed = true
        }
      }
    }
    if (!changed) break
  }

  const used = [...new Set(gen.values())].sort((a, b) => a - b)
  const compact = new Map(used.map((value, index) => [value, index]))
  for (const [id, value] of gen) gen.set(id, compact.get(value) ?? 0)
  return gen
}

function placeGenerations(data: FamilyData, generations: Map<string, number>): Map<string, Position> {
  const positions = new Map<string, Position>()
  const byGen = new Map<number, Person[]>()
  for (const person of data.people) {
    const gen = generations.get(person.id) ?? 0
    const list = byGen.get(gen) ?? []
    list.push(person)
    byGen.set(gen, list)
  }

  const gens = [...byGen.keys()].sort((a, b) => a - b)
  for (const gen of gens) {
    const y = PAD_Y + gen * (NODE_H + V_GAP)
    const units = orderGenerationUnits(data, byGen.get(gen) ?? [], positions)
    let x = PAD_X
    for (const unit of units) {
      for (const id of unit) {
        positions.set(id, { x, y, generation: gen })
        x += NODE_W + H_GAP
      }
      x += FAMILY_GAP - H_GAP
    }
  }
  return positions
}

function partnerUnits(data: FamilyData, people: Person[]): string[][] {
  const ids = people.map((person) => person.id)
  const remaining = new Set(ids)
  const units: string[][] = []

  while (remaining.size) {
    const start = [...remaining][0]
    const unit: string[] = []
    const queue = [start]
    while (queue.length) {
      const current = queue.shift()!
      if (!remaining.has(current)) continue
      remaining.delete(current)
      unit.push(current)
      for (const partner of partnersOf(data, current)) {
        if (remaining.has(partner.id)) queue.push(partner.id)
      }
    }
    units.push(unit)
  }
  return units
}

function orderGenerationUnits(
  data: FamilyData,
  people: Person[],
  positions: Map<string, Position>,
): string[][] {
  const units = partnerUnits(data, people).map((unit) => orderPartnerUnit(data, unit, positions))
  const clusters = siblingClusters(data, units).sort(
    (a, b) => clusterAnchor(data, a, positions) - clusterAnchor(data, b, positions),
  )
  return clusters.flatMap((cluster) => orderClusterUnits(data, cluster, positions))
}

function siblingClusters(data: FamilyData, units: string[][]): string[][][] {
  const remaining = [...units]
  const clusters: string[][][] = []

  while (remaining.length) {
    const cluster = [remaining.shift()!]
    let changed = true
    while (changed) {
      changed = false
      for (let i = remaining.length - 1; i >= 0; i -= 1) {
        if (!cluster.some((unit) => unitsAreSiblings(data, unit, remaining[i]))) continue
        cluster.push(remaining[i])
        remaining.splice(i, 1)
        changed = true
      }
    }
    clusters.push(cluster)
  }

  return clusters
}

function clusterAnchor(data: FamilyData, cluster: string[][], positions: Map<string, Position>): number {
  const anchors = cluster.map((unit) => unitAnchor(data, unit, positions))
  return anchors.reduce((sum, value) => sum + value, 0) / anchors.length
}

function orderClusterUnits(
  data: FamilyData,
  cluster: string[][],
  positions: Map<string, Position>,
): string[][] {
  const remaining = [...cluster].sort(
    (a, b) => unitAnchor(data, a, positions) - unitAnchor(data, b, positions) || unitSortKey(data, a).localeCompare(unitSortKey(data, b)),
  )
  const ordered: string[][] = []

  while (remaining.length) {
    const startIndex = remaining.findIndex((unit) => unit.every((id) => partnersOf(data, id).length === 0))
    const current = remaining.splice(startIndex >= 0 && ordered.length === 0 ? startIndex : 0, 1)[0]
    ordered.push(current)

    remaining.sort((a, b) => {
      const aSibling = unitsAreSiblings(data, current, a) ? 0 : 1
      const bSibling = unitsAreSiblings(data, current, b) ? 0 : 1
      if (aSibling !== bSibling) return aSibling - bSibling
      return unitAnchor(data, a, positions) - unitAnchor(data, b, positions)
    })
  }

  return ordered
}

function unitsAreSiblings(data: FamilyData, a: string[], b: string[]): boolean {
  return a.some((id) => siblingIdsOf(data, id).some((siblingId) => b.includes(siblingId)))
}

function unitAnchor(data: FamilyData, unit: string[], positions: Map<string, Position>): number {
  const parentXs = unit.flatMap((id) =>
    parentIdsOf(data, id)
      .map((parentId) => positions.get(parentId)?.x)
      .filter((value): value is number => value !== undefined),
  )
  if (parentXs.length) return parentXs.reduce((sum, value) => sum + value, 0) / parentXs.length

  const siblingParentXs = unit.flatMap((id) =>
    siblingIdsOf(data, id).flatMap((siblingId) =>
      parentIdsOf(data, siblingId)
        .map((parentId) => positions.get(parentId)?.x)
        .filter((value): value is number => value !== undefined),
    ),
  )
  if (siblingParentXs.length) {
    return siblingParentXs.reduce((sum, value) => sum + value, 0) / siblingParentXs.length
  }
  return 0
}

function orderPartnerUnit(data: FamilyData, unit: string[], positions?: Map<string, Position>): string[] {
  if (unit.length <= 1) return unit
  const byId = new Map(data.people.map((person) => [person.id, person]))
  const parentMid = (id: string) => {
    const xs = parentIdsOf(data, id)
      .map((parentId) => positions?.get(parentId)?.x)
      .filter((value): value is number => value !== undefined)
    if (!xs.length) return null
    return xs.reduce((sum, value) => sum + value, 0) / xs.length
  }

  if (unit.length === 2) {
    const [a, b] = unit
    const aMid = parentMid(a)
    const bMid = parentMid(b)
    if (aMid !== null && bMid !== null && aMid !== bMid) return aMid < bMid ? [a, b] : [b, a]
    return [...unit].sort((left, right) => personName(byId.get(left)).localeCompare(personName(byId.get(right))))
  }

  const hub = [...unit].sort(
    (a, b) =>
      partnersOf(data, b).filter((partner) => unit.includes(partner.id)).length -
      partnersOf(data, a).filter((partner) => unit.includes(partner.id)).length,
  )[0]
  const others = unit.filter((id) => id !== hub)
  others.sort((a, b) => {
    const aMid = parentMid(a)
    const bMid = parentMid(b)
    if (aMid !== null && bMid !== null && aMid !== bMid) return aMid - bMid
    return personName(byId.get(a)).localeCompare(personName(byId.get(b)))
  })
  if (others.length === 2) return [others[0], hub, others[1]]
  return [hub, ...others]
}

function unitSortKey(data: FamilyData, unit: string[]): string {
  const byId = new Map(data.people.map((person) => [person.id, person]))
  return unit.map((id) => personName(byId.get(id))).sort()[0] ?? ''
}

function personName(person: Person | undefined): string {
  if (!person) return ''
  return `${person.firstName} ${person.lastName}`.trim()
}

function alignFamilyBlocks(data: FamilyData, positions: Map<string, Position>) {
  for (let i = 0; i < 6; i += 1) {
    repackSiblingClusters(data, positions)
    centerParentsOverChildren(data, positions)
    resolveUnitOverlaps(data, positions)
    centerChildrenUnderParents(data, positions)
    resolveUnitOverlaps(data, positions)
  }
  repackSiblingClusters(data, positions)
  centerChildrenUnderParents(data, positions)
  resolveUnitOverlaps(data, positions)
  centerParentsOverChildren(data, positions)
  resolveUnitOverlaps(data, positions)
  shiftPeopleToPadding(positions)
}

function centerParentsOverChildren(data: FamilyData, positions: Map<string, Position>) {
  const generations = [...new Set([...positions.values()].map((pos) => pos.generation))].sort((a, b) => b - a)
  for (const gen of generations) {
    const units = generationUnits(data, positions, gen)
    for (const cluster of siblingClusters(data, units)) {
      const shifts: number[] = []
      for (const unit of cluster) {
        const childIds = [...new Set(unit.flatMap((id) => childrenIdsOf(data, id)))]
        if (!childIds.length) continue
        shifts.push(averageCenter(childIds, positions) - blockBounds(unit, positions).mid)
      }
      if (!shifts.length) continue
      const delta = shifts.reduce((sum, value) => sum + value, 0) / shifts.length
      for (const unit of cluster) shiftBlock(unit, positions, delta)
    }
  }
}

function centerChildrenUnderParents(data: FamilyData, positions: Map<string, Position>) {
  const families = new Map<string, string[]>()
  for (const person of data.people) {
    const parentIds = parentIdsOf(data, person.id)
    if (!parentIds.length) continue
    const key = familyKey(parentIds)
    const list = families.get(key) ?? []
    list.push(person.id)
    families.set(key, list)
  }

  const generations = [...new Set([...positions.values()].map((pos) => pos.generation))].sort((a, b) => a - b)
  for (const gen of generations) {
    const units = generationUnits(data, positions, gen)
    for (const cluster of siblingClusters(data, units)) {
      const clusterIds = new Set(cluster.flat())
      const deltas: number[] = []
      for (const [key, childIds] of families) {
        if (!childIds.some((childId) => clusterIds.has(childId))) continue
        const parentIds = key.split(',').filter(Boolean)
        const parentXs = parentIds
          .map((parentId) => positions.get(parentId)?.x)
          .filter((value): value is number => value !== undefined)
        if (!parentXs.length) continue
        const parentMid = (Math.min(...parentXs) + Math.max(...parentXs) + NODE_W) / 2
        deltas.push(parentMid - averageCenter(childIds, positions))
      }
      if (!deltas.length) continue
      const delta = deltas.reduce((sum, value) => sum + value, 0) / deltas.length
      for (const unit of cluster) shiftBlock(unit, positions, delta)
    }
  }
}

function repackSiblingClusters(data: FamilyData, positions: Map<string, Position>) {
  const generations = [...new Set([...positions.values()].map((pos) => pos.generation))].sort((a, b) => a - b)

  for (const gen of generations) {
    const units = generationUnits(data, positions, gen)
    const clusters = siblingClusters(data, units)
      .map((cluster) => {
        const ordered = orderClusterUnits(data, cluster, positions)
        const xs = ordered.flatMap((unit) => unit.map((id) => positions.get(id)?.x ?? 0))
        return { ordered, minX: Math.min(...xs) }
      })
      .sort((a, b) => a.minX - b.minX)

    for (const cluster of clusters) {
      let cursor = cluster.minX
      for (const unit of cluster.ordered) {
        for (const id of orderPartnerUnit(data, unit, positions)) {
          const pos = positions.get(id)
          if (!pos) continue
          pos.x = cursor
          cursor += NODE_W + H_GAP
        }
      }
    }
  }
}

function resolveUnitOverlaps(data: FamilyData, positions: Map<string, Position>) {
  const generations = [...new Set([...positions.values()].map((pos) => pos.generation))].sort((a, b) => a - b)

  for (const gen of generations) {
    const units = generationUnits(data, positions, gen)
      .map((unit) => ({ unit, ...blockBounds(unit, positions) }))
      .sort((a, b) => a.minX - b.minX)

    for (let i = 1; i < units.length; i += 1) {
      const item = units[i]
      const prev = units[i - 1]
      const gap = unitsShareCluster(data, prev.unit, item.unit, units.map((entry) => entry.unit))
        ? H_GAP
        : FAMILY_GAP
      const needed = prev.maxX + NODE_W + gap
      const shift = Math.max(0, needed - item.minX)
      shiftBlock(item.unit, positions, shift)
      item.minX += shift
      item.maxX += shift
    }
  }
}

function unitsShareCluster(data: FamilyData, a: string[], b: string[], units: string[][]): boolean {
  const clusters = siblingClusters(data, units)
  return clusters.some((cluster) => cluster.some((unit) => unitKey(unit) === unitKey(a)) && cluster.some((unit) => unitKey(unit) === unitKey(b)))
}

function generationUnits(data: FamilyData, positions: Map<string, Position>, gen: number): string[][] {
  const people = data.people.filter((person) => positions.get(person.id)?.generation === gen)
  return partnerUnits(data, people).map((unit) =>
    [...unit].sort((a, b) => (positions.get(a)?.x ?? 0) - (positions.get(b)?.x ?? 0)),
  )
}

function partnerUnitOf(data: FamilyData, positions: Map<string, Position>, personId: string): string[] | null {
  const gen = positions.get(personId)?.generation
  if (gen === undefined) return null
  return generationUnits(data, positions, gen).find((unit) => unit.includes(personId)) ?? null
}

function averageCenter(ids: string[], positions: Map<string, Position>): number {
  const xs = ids.map((id) => positions.get(id)?.x).filter((value): value is number => value !== undefined)
  if (!xs.length) return PAD_X
  return xs.reduce((sum, value) => sum + value + NODE_W / 2, 0) / xs.length
}

function blockBounds(block: string[], positions: Map<string, { x: number }>): { minX: number; maxX: number; mid: number } {
  const xs = block.map((id) => positions.get(id)?.x ?? 0)
  const minX = Math.min(...xs)
  const maxX = Math.max(...xs)
  return { minX, maxX, mid: (minX + maxX + NODE_W) / 2 }
}

function shiftBlock(block: string[], positions: Map<string, Position>, delta: number) {
  if (!delta) return
  for (const id of block) {
    const pos = positions.get(id)
    if (pos) pos.x += delta
  }
}

function shiftPeopleToPadding(positions: Map<string, Position>) {
  const minX = Math.min(...[...positions.values()].map((pos) => pos.x), PAD_X)
  if (minX === PAD_X) return
  for (const pos of positions.values()) pos.x += PAD_X - minX
}

function shiftLayoutToPadding(positions: Map<string, Position>, placeholders: UnknownParent[]) {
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
  if (!shiftX && !shiftY) return
  for (const pos of positions.values()) {
    pos.x += shiftX
    pos.y += shiftY
  }
  for (const node of placeholders) {
    node.x += shiftX
    node.y += shiftY
  }
}

function foldName(value: string) {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
}

function findPersonId(data: FamilyData, match: (person: Person) => boolean): string | undefined {
  return data.people.find(match)?.id
}

function separateUnknownParents(positions: Map<string, Position>, placeholders: UnknownParent[]) {
  for (const placeholder of placeholders) {
    let guard = 0
    while (
      guard < 12 &&
      ([...positions.values()].some(
        (pos) => Math.abs(pos.x - placeholder.x) < NODE_W + 8 && Math.abs(pos.y - placeholder.y) < NODE_H - 20,
      ) ||
        placeholders.some(
          (other) =>
            other.id !== placeholder.id &&
            Math.abs(other.x - placeholder.x) < NODE_W + 8 &&
            Math.abs(other.y - placeholder.y) < NODE_H - 20,
        ))
    ) {
      placeholder.x += NODE_W + H_GAP
      guard += 1
    }
  }
}

function arrangeMunozTree(data: FamilyData, positions: Map<string, Position>) {
  const joseId = findPersonId(data, (person) => person.id === 'jose-munoz' || (foldName(person.firstName).startsWith('jose') && foldName(person.lastName).includes('munoz')))
  const wifeId = findPersonId(data, (person) => person.id === 'maria-del-pilar-lopez')
  const teresaId = findPersonId(data, (person) => person.id === 'maria-t-munoz' || (foldName(person.firstName).includes('maria') && foldName(person.firstName).includes('t') && foldName(person.lastName).includes('munoz')))
  const doloresId = findPersonId(data, (person) => foldName(person.firstName).includes('maria') && foldName(person.firstName).includes('dolores') && foldName(person.lastName).includes('munoz'))
  const manelId = findPersonId(data, (person) => person.id === 'manuel-rius' || (foldName(person.firstName).startsWith('man') && foldName(person.lastName).includes('rius') && foldName(person.lastName).includes('gargallo')))
  const santiId = findPersonId(data, (person) => person.id === 'santi-castane' || foldName(person.firstName).startsWith('santi'))
  const pepId = findPersonId(data, (person) => foldName(person.firstName).startsWith('pep') && foldName(person.lastName).includes('ramos'))
  const pilarId = findPersonId(data, (person) => person.id === 'pilar-rius')
  const eloiId = findPersonId(data, (person) => person.id === 'eloi-rius')
  const radhaId = findPersonId(data, (person) => person.id === 'radha-castane' || foldName(person.firstName).startsWith('radha'))
  const shabaniId = findPersonId(data, (person) => person.id === 'shabani-hussein' || foldName(person.firstName).startsWith('shabani'))
  const karimId = findPersonId(data, (person) => person.id === 'karim-shabani' || foldName(person.firstName).startsWith('karim'))
  const barbaraId = findPersonId(data, (person) => foldName(person.firstName).startsWith('barbara'))
  const toniId = findPersonId(data, (person) => foldName(person.firstName).startsWith('toni'))
  const juanId = findPersonId(data, (person) => foldName(person.firstName).startsWith('juan') && foldName(person.lastName).includes('munoz') && foldName(person.lastName).includes('sanchez'))
  const motherId = findPersonId(data, (person) => foldName(person.firstName).includes('maria') && foldName(person.firstName).includes('dolores') && foldName(person.lastName).includes('ramos'))
  const joaquinId = findPersonId(data, (person) => foldName(person.firstName).startsWith('joaquin') && foldName(person.lastName).includes('munoz'))
  const antonioId = findPersonId(data, (person) => foldName(person.firstName).startsWith('antonio') && foldName(person.lastName).includes('munoz'))
  const danielId = findPersonId(data, (person) => person.id === 'munoz-daniel' || (foldName(person.firstName).startsWith('daniel') && foldName(person.lastName).includes('munoz')))
  const unknownBrothers = data.people.filter((person) => person.id.startsWith('munoz-brother-')).map((person) => person.id)
  const barbaraHusbandId = findPersonId(data, (person) => person.id === 'barbara-husband')
  const barbaraChildIds = data.people.filter((person) => person.id.startsWith('barbara-child-')).map((person) => person.id)
  const toniWifeId = findPersonId(data, (person) => person.id === 'toni-wife')
  const lolaId = findPersonId(data, (person) => person.id === 'lola-ramos' || foldName(person.firstName).startsWith('lola'))
  const malvaId = findPersonId(data, (person) => person.id === 'malva-ramos' || foldName(person.firstName).startsWith('malva'))

  if (!joseId || !positions.has(joseId)) return

  const joseGen = positions.get(joseId)?.generation ?? 0
  const row = NODE_H + V_GAP
  const drop = 44
  const gap = H_GAP
  const setPos = (id: string | undefined, x: number, y: number, generation: number) => {
    if (!id) return
    positions.set(id, { x, y, generation })
  }

  const brothers = [...unknownBrothers, danielId, antonioId, joaquinId].filter((id): id is string => Boolean(id))
  const joseY = PAD_Y + joseGen * row
  const riusFather = findPersonId(data, (person) => person.id === 'eduardo-rius-fortuny')
  const riusMother = findPersonId(data, (person) => person.id === 'pilar-gurguilo')
  const riusUncle = findPersonId(data, (person) => person.id === 'eduardo-rius-gargallo')
  let x = PAD_X
  setPos(riusFather, x, joseY, joseGen)
  x += NODE_W + gap
  setPos(riusMother, x, joseY + drop, joseGen)
  x += NODE_W + FAMILY_GAP
  for (const id of brothers) {
    setPos(id, x, joseY, joseGen)
    x += NODE_W + gap
  }
  const joseX = x
  setPos(joseId, joseX, joseY, joseGen)
  setPos(wifeId, joseX + NODE_W + gap, joseY, joseGen)

  const parentY = joseY - row
  setPos(juanId, joseX - NODE_W / 2 - gap / 2, parentY, Math.max(0, joseGen - 1))
  setPos(motherId, joseX + NODE_W / 2 + gap / 2, parentY + drop, Math.max(0, joseGen - 1))

  const daughterY = joseY + row
  const daughterGen = joseGen + 1
  const teresaX = joseX - NODE_W - gap - NODE_W - gap
  setPos(santiId, teresaX - (NODE_W + gap) * 2, daughterY + drop, daughterGen)
  setPos(teresaId, teresaX, daughterY, daughterGen)
  const riusParentMid =
    ((positions.get(riusFather ?? '')?.x ?? PAD_X) + (positions.get(riusMother ?? '')?.x ?? PAD_X + NODE_W + gap)) / 2
  const santiX = positions.get(santiId ?? '')?.x ?? teresaX
  const riusUncleX = Math.min(riusParentMid, santiX - (NODE_W + gap) - NODE_W - FAMILY_GAP)
  setPos(riusUncle, riusUncleX, daughterY + drop, daughterGen)
  setPos(manelId, riusUncleX + NODE_W + gap, daughterY + drop, daughterGen)
  const doloresX = joseX + NODE_W + gap + NODE_W + gap
  setPos(doloresId, doloresX, daughterY, daughterGen)
  setPos(pepId, doloresX + NODE_W + gap, daughterY + drop, daughterGen)

  const grandY = daughterY + row
  const grandGen = joseGen + 2
  let gx = teresaX - (NODE_W + gap) * 2
  setPos(radhaId, gx, grandY, grandGen)
  gx += NODE_W + gap
  setPos(shabaniId, gx, grandY + drop, grandGen)
  gx += NODE_W + gap
  setPos(pilarId, gx, grandY, grandGen)
  gx += NODE_W + gap
  setPos(eloiId, gx, grandY, grandGen)
  gx = doloresX
  setPos(barbaraId, gx, grandY, grandGen)
  gx += NODE_W + gap
  setPos(barbaraHusbandId, gx, grandY + drop, grandGen)
  gx += NODE_W + gap + FAMILY_GAP
  setPos(toniId, gx, grandY, grandGen)
  gx += NODE_W + gap
  setPos(toniWifeId, gx, grandY + drop, grandGen)

  const greatY = grandY + row
  const greatGen = joseGen + 3
  const pilarX = positions.get(pilarId ?? '')?.x ?? PAD_X
  setPos(karimId, pilarX, greatY, greatGen)
  const barbaraX = positions.get(barbaraId ?? '')?.x ?? doloresX
  barbaraChildIds.forEach((id, index) => setPos(id, barbaraX + index * (NODE_W + gap), greatY, greatGen))
  const toniX = positions.get(toniId ?? '')?.x ?? doloresX
  setPos(lolaId, toniX, greatY, greatGen)
  setPos(malvaId, toniX + NODE_W + gap, greatY, greatGen)

  const wifeX = positions.get(wifeId ?? '')?.x
  if (wifeX !== undefined) {
    const lopezFather = findPersonId(data, (person) => person.id === 'juan-lopez')
    const lopezMother = findPersonId(data, (person) => person.id === 'maria-pilar-camacho')
    setPos(lopezFather, wifeX + NODE_W + gap, parentY, Math.max(0, joseGen - 1))
    setPos(lopezMother, wifeX + (NODE_W + gap) * 2, parentY + drop, Math.max(0, joseGen - 1))
  }
  const lopezFatherX = positions.get('juan-lopez')?.x
  if (lopezFatherX !== undefined) {
    setPos('delfin-lopez', lopezFatherX - NODE_W / 2, parentY - row, Math.max(0, joseGen - 2))
    setPos('magdalena-carrion', lopezFatherX + NODE_W / 2 + gap, parentY - row + drop, Math.max(0, joseGen - 2))
  }

  const core = new Set(
    [
      joseId,
      wifeId,
      teresaId,
      doloresId,
      manelId,
      santiId,
      pepId,
      pilarId,
      eloiId,
      radhaId,
      shabaniId,
      karimId,
      barbaraId,
      toniId,
      juanId,
      motherId,
      joaquinId,
      antonioId,
      danielId,
      barbaraHusbandId,
      toniWifeId,
      lolaId,
      malvaId,
      ...unknownBrothers,
      ...barbaraChildIds,
      'juan-lopez',
      'maria-pilar-camacho',
      'delfin-lopez',
      'magdalena-carrion',
      'eduardo-rius-fortuny',
      'pilar-gurguilo',
      'eduardo-rius-gargallo',
    ].filter((id): id is string => Boolean(id)),
  )

  const coreBoxes = [...core]
    .map((id) => positions.get(id))
    .filter((pos): pos is Position => Boolean(pos))
  if (!coreBoxes.length) return
  const coreMinX = Math.min(...coreBoxes.map((pos) => pos.x))
  for (const person of data.people) {
    if (core.has(person.id)) continue
    const pos = positions.get(person.id)
    if (!pos) continue
    const overlaps = coreBoxes.some(
      (box) => Math.abs(box.x - pos.x) < NODE_W + 8 && Math.abs(box.y - pos.y) < NODE_H + 8,
    )
    if (overlaps) pos.x = coreMinX - NODE_W - FAMILY_GAP
  }
}

function lockGenerationRows(
  data: FamilyData,
  positions: Map<string, Position>,
  placeholders: UnknownParent[],
) {
  for (const pos of positions.values()) {
    pos.y = PAD_Y + pos.generation * (NODE_H + V_GAP)
  }
  const groups = unknownParentGroups(data)
  for (const placeholder of placeholders) {
    const group = groups.find((item) => `unknown-${item.key}` === placeholder.id)
    const known = group?.parentIds[0] ? positions.get(group.parentIds[0]) : undefined
    if (known) {
      placeholder.y = known.y
      continue
    }
    const child = placeholder.childIds
      .map((id) => positions.get(id))
      .find((pos): pos is Position => Boolean(pos))
    if (child) placeholder.y = child.y - NODE_H - V_GAP
  }
}

function unitKey(unit: string[]): string {
  return [...unit].sort().join(',')
}

function familyKey(parentIds: string[]): string {
  return [...parentIds].sort().join(',')
}

function buildLinks(
  data: FamilyData,
  positions: Map<string, Position>,
  placeholders: UnknownParent[],
): TreeLink[] {
  const links: TreeLink[] = []

  for (const link of data.partnerLinks) {
    const a = positions.get(link.personAId)
    const b = positions.get(link.personBId)
    if (!a || !b) continue
    const left = a.x < b.x ? a : b
    const right = a.x < b.x ? b : a
    const y1 = left.y + AVATAR / 2
    const y2 = right.y + AVATAR / 2
    const adjacent = Math.abs(a.y - b.y) < 8 && right.x - left.x <= NODE_W + H_GAP + 8
    const points = adjacent
      ? undefined
      : [
          { x: left.x + NODE_W / 2, y: y1 },
          { x: left.x + NODE_W / 2, y: Math.min(y1, y2) - 18 },
          { x: right.x + NODE_W / 2, y: Math.min(y1, y2) - 18 },
          { x: right.x + NODE_W / 2, y: y2 },
        ]
    links.push({
      id: `partner-${link.id}`,
      kind: 'partner',
      x1: left.x + NODE_W / 2 + AVATAR / 2 - 4,
      y1,
      x2: right.x + NODE_W / 2 - AVATAR / 2 + 4,
      y2,
      points,
      relation: {
        type: 'partner',
        linkId: link.id,
        personAId: link.personAId,
        personBId: link.personBId,
      },
    })
  }

  const drawnSiblings = new Set<string>()
  for (const link of data.siblingLinks) {
    const key = [link.personAId, link.personBId].sort().join(':')
    if (drawnSiblings.has(key)) continue
    drawnSiblings.add(key)
    const sharedParents = parentIdsOf(data, link.personAId).some((parentId) =>
      parentIdsOf(data, link.personBId).includes(parentId),
    )
    if (sharedParents) continue
    const a = positions.get(link.personAId)
    const b = positions.get(link.personBId)
    if (!a || !b || Math.abs(a.y - b.y) > 8) continue
    const left = a.x < b.x ? a : b
    const right = a.x < b.x ? b : a
    const adjacent = right.x - left.x <= NODE_W + H_GAP + 16
    links.push({
      id: `sibling-${key}`,
      kind: 'sibling',
      x1: left.x + NODE_W / 2 + AVATAR / 2 - 2,
      y1: left.y + AVATAR / 2 + 10,
      x2: right.x + NODE_W / 2 - AVATAR / 2 + 2,
      y2: right.y + AVATAR / 2 + 10,
      points: adjacent
        ? undefined
        : [
            { x: left.x + NODE_W / 2, y: left.y + AVATAR / 2 + 10 },
            { x: left.x + NODE_W / 2, y: left.y + NODE_H - 10 },
            { x: right.x + NODE_W / 2, y: right.y + NODE_H - 10 },
            { x: right.x + NODE_W / 2, y: right.y + AVATAR / 2 + 10 },
          ],
      relation: {
        type: 'sibling',
        personAId: link.personAId,
        personBId: link.personBId,
      },
    })
  }

  const families = new Map<string, { parentIds: string[]; childIds: string[] }>()
  for (const child of data.people) {
    const parentIds = parentIdsOf(data, child.id)
    if (!parentIds.length) continue
    const key = familyKey(parentIds)
    const family = families.get(key) ?? { parentIds, childIds: [] }
    family.childIds.push(child.id)
    families.set(key, family)
  }

  for (const family of families.values()) {
    const parentCenters = family.parentIds
      .map((id) => positions.get(id))
      .filter((pos): pos is Position => Boolean(pos))
      .map((pos) => pos.x + NODE_W / 2)
    const placeholder = family.childIds
      .map((childId) => placeholderForChild(placeholders, childId))
      .find((item): item is UnknownParent => Boolean(item))
    if (placeholder && family.parentIds.length < 2) parentCenters.push(placeholder.x + NODE_W / 2)
    if (!parentCenters.length) continue

    const parentPos = family.parentIds
      .map((id) => positions.get(id))
      .filter((pos): pos is Position => Boolean(pos))
    const childPositions = family.childIds
      .map((id) => ({ id, pos: positions.get(id) }))
      .filter((item): item is { id: string; pos: Position } => Boolean(item.pos))
    if (!childPositions.length) continue
    const childMid =
      childPositions.reduce((sum, item) => sum + item.pos.x + NODE_W / 2, 0) / childPositions.length
    let originX = parentCenters.reduce((sum, value) => sum + value, 0) / parentCenters.length
    const parentSpan =
      parentCenters.length >= 2 ? Math.max(...parentCenters) - Math.min(...parentCenters) : 0
    if (parentSpan > NODE_W + H_GAP + 16) {
      originX = [...parentCenters].sort((a, b) => Math.abs(a - childMid) - Math.abs(b - childMid))[0]
    }
    const blocked = data.people.some((person) => {
      if (family.parentIds.includes(person.id) || family.childIds.includes(person.id)) return false
      const pos = positions.get(person.id)
      if (!pos) return false
      const parentTop = Math.min(...parentPos.map((item) => item.y), placeholder?.y ?? Infinity)
      const childTop = Math.min(...childPositions.map((item) => item.pos.y))
      return Math.abs(pos.x + NODE_W / 2 - originX) < NODE_W * 0.7 && pos.y >= parentTop - 8 && pos.y <= childTop
    })
    if (blocked && parentPos.length) {
      originX = parentPos
        .map((pos) => pos.x + NODE_W / 2)
        .sort((a, b) => Math.abs(a - childMid) - Math.abs(b - childMid))[0]
    }
    const originY = parentLineY(family.parentIds, positions, placeholder)
    const barY = Math.max(originY + 18, Math.min(...childPositions.map((item) => item.pos.y)) - BAR_OFFSET)

    for (const child of childPositions) {
      const childX = child.pos.x + NODE_W / 2
      links.push({
        id: `descent-${child.id}`,
        kind: 'descent',
        x1: originX,
        y1: originY,
        x2: childX,
        y2: child.pos.y,
        mx: originX,
        my: barY,
        points: descentPoints(originX, originY, childX, child.pos.y, barY),
        relation: {
          type: 'parents',
          childId: child.id,
          parentIds: family.parentIds,
        },
      })
    }
  }

  return links
}
