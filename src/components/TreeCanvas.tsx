import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type PointerEvent,
  type WheelEvent,
} from 'react'
import {
  AVATAR,
  layoutFamily,
  NODE_H,
  NODE_W,
  positionsFromLayout,
  type TreeLayout,
  type TreeLink,
  type TreeRelation,
  type UnknownParent,
} from '../lib/layout'
import { lifespan } from '../lib/names'
import type { FamilyData, NodePosition, Person } from '../types'
import { Avatar } from './Avatar'
import type { RelationEditTarget } from './RelationEditor'

const MIN_SCALE = 0.12
const MAX_SCALE = 2.4
const PHONE_WIDTH = 800
const DRAG_SLOP = 10
const NODE_DRAG_SLOP = 4

function clamp(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, value))
}

function fold(value: string) {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
}

function isJoseMunoz(person: Person) {
  if (person.id === 'jose-munoz') return true
  const first = fold(person.firstName)
  const last = fold(person.lastName)
  return first.startsWith('jose') && last.includes('munoz')
}

function isMariaPilarLopez(person: Person) {
  if (person.id === 'maria-del-pilar-lopez') return true
  const first = fold(person.firstName)
  const last = fold(person.lastName)
  return first.includes('maria') && first.includes('pilar') && last.includes('lopez') && !last.includes('camacho')
}

function relationTarget(relation: TreeRelation, data: FamilyData): RelationEditTarget | null {
  if (relation.type === 'partner') return { type: 'partner', linkId: relation.linkId }
  if (relation.type === 'sibling') {
    return { type: 'sibling', personAId: relation.personAId, personBId: relation.personBId }
  }
  const linkIds = data.parentLinks
    .filter((link) => link.childId === relation.childId && relation.parentIds.includes(link.parentId))
    .map((link) => link.id)
  return linkIds.length ? { type: 'parent', linkIds } : null
}

function DragHandle({ scale }: { scale: number }) {
  return (
    <span
      className="node-drag"
      style={{ transform: `translate(-50%, -50%) scale(${1 / scale})` }}
      aria-hidden
    >
      ✥
    </span>
  )
}

function linkEditPoint(link: TreeLink) {
  if (link.points && link.points.length >= 2) {
    const mid = link.points[Math.floor(link.points.length / 2)]
    const prev = link.points[Math.floor(link.points.length / 2) - 1] ?? mid
    return { x: (prev.x + mid.x) / 2, y: (prev.y + mid.y) / 2 }
  }
  if (link.kind === 'descent') {
    return {
      x: (link.x1 + link.x2) / 2,
      y: link.my ?? (link.y1 + link.y2) / 2,
    }
  }
  return {
    x: (link.x1 + link.x2) / 2,
    y: (link.y1 + link.y2) / 2,
  }
}

export function TreeCanvas({
  data,
  canEdit = false,
  canDragNodes = false,
  onSelect,
  onEditRelation,
  onEditPerson,
  onEditUnknownParent,
  onMoveNodes,
}: {
  data: FamilyData
  canEdit?: boolean
  canDragNodes?: boolean
  onSelect: (id: string) => void
  onEditRelation?: (target: RelationEditTarget) => void
  onEditPerson?: (id: string) => void
  onEditUnknownParent?: (placeholder: UnknownParent) => void
  onMoveNodes?: (positions: Record<string, NodePosition>) => void
}) {
  const [draftPositions, setDraftPositions] = useState<Record<string, NodePosition> | null>(null)
  const draftRef = useRef<Record<string, NodePosition> | null>(null)
  const layout = useMemo(
    () => layoutFamily(data, draftPositions ?? undefined),
    [data, draftPositions],
  )
  const layoutRef = useRef(layout)
  layoutRef.current = layout
  const viewportRef = useRef<HTMLDivElement>(null)
  const [scale, setScale] = useState(1)
  const [offset, setOffset] = useState({ x: 24, y: 24 })
  const viewRef = useRef({ scale: 1, x: 24, y: 24 })
  const pointers = useRef(new Map<number, { x: number; y: number }>())
  const pan = useRef<{ x: number; y: number; ox: number; oy: number; moved: boolean } | null>(null)
  const pinch = useRef<{ dist: number; scale: number; stageX: number; stageY: number } | null>(null)
  const nodeDrag = useRef<{
    id: string
    startX: number
    startY: number
    origX: number
    origY: number
    base: Record<string, NodePosition>
    moved: boolean
  } | null>(null)
  const [draggingId, setDraggingId] = useState('')
  const suppressClick = useRef(false)
  const adjusted = useRef(false)
  const framedMode = useRef('')
  const peopleCount = data.people.length
  const frameTreeRef = useRef<() => void>(() => undefined)

  const commit = useCallback((nextScale: number, x: number, y: number) => {
    viewRef.current = { scale: nextScale, x, y }
    setScale(nextScale)
    setOffset({ x, y })
  }, [])

  const fitTree = useCallback(() => {
    const viewport = viewportRef.current
    if (!viewport || layout.nodes.length === 0) return
    const pad = 28
    const availW = Math.max(1, viewport.clientWidth - pad * 2)
    const availH = Math.max(1, viewport.clientHeight - pad * 2)
    const nextScale = clamp(Math.min(1, availW / layout.width, availH / layout.height), MIN_SCALE, MAX_SCALE)
    commit(
      nextScale,
      (viewport.clientWidth - layout.width * nextScale) / 2,
      (viewport.clientHeight - layout.height * nextScale) / 2,
    )
  }, [commit, layout.height, layout.nodes.length, layout.width])

  const focusMainFamily = useCallback(() => {
    const viewport = viewportRef.current
    if (!viewport || layout.nodes.length === 0) return

    const anchors = layout.nodes.filter(
      (node) => isJoseMunoz(node.person) || isMariaPilarLopez(node.person),
    )
    if (anchors.length === 0) {
      fitTree()
      return
    }

    const anchorIds = new Set(anchors.map((node) => node.person.id))
    const childIds = new Set(
      data.parentLinks.filter((link) => anchorIds.has(link.parentId)).map((link) => link.childId),
    )
    const cluster = layout.nodes.filter(
      (node) => anchorIds.has(node.person.id) || childIds.has(node.person.id),
    )
    const clusterPlaceholders = layout.placeholders.filter((node) =>
      node.childIds.some((id) => anchorIds.has(id) || childIds.has(id)),
    )
    const minX = Math.min(...cluster.map((node) => node.x), ...clusterPlaceholders.map((node) => node.x))
    const maxX =
      Math.max(...cluster.map((node) => node.x), ...clusterPlaceholders.map((node) => node.x)) + NODE_W
    const minY = Math.min(...cluster.map((node) => node.y), ...clusterPlaceholders.map((node) => node.y))
    const maxY =
      Math.max(...cluster.map((node) => node.y), ...clusterPlaceholders.map((node) => node.y)) + NODE_H
    const pad = 36
    const fit = Math.min(
      (viewport.clientWidth - pad * 2) / Math.max(1, maxX - minX),
      (viewport.clientHeight - pad * 2) / Math.max(1, maxY - minY),
    )
    const nextScale = clamp(fit, 0.82, 1.08)
    const centerX = (minX + maxX) / 2
    const centerY = (minY + maxY) / 2
    commit(
      nextScale,
      viewport.clientWidth / 2 - centerX * nextScale,
      viewport.clientHeight / 2 - centerY * nextScale,
    )
  }, [commit, data.parentLinks, fitTree, layout.nodes, layout.placeholders])

  const frameTree = useCallback(() => {
    const viewport = viewportRef.current
    if (!viewport) return
    const mode = viewport.clientWidth < PHONE_WIDTH ? 'phone' : 'desktop'
    if (adjusted.current && framedMode.current === mode) return
    framedMode.current = mode
    adjusted.current = false
    if (mode === 'phone') focusMainFamily()
    else fitTree()
  }, [fitTree, focusMainFamily])
  frameTreeRef.current = frameTree

  useEffect(() => {
    if (!draftPositions) return
    const saved = data.nodePositions ?? {}
    const same = Object.keys(draftPositions).every((id) => {
      const current = saved[id]
      const draft = draftPositions[id]
      return current && draft && current.x === draft.x && current.y === draft.y
    })
    if (same) {
      draftRef.current = null
      setDraftPositions(null)
    }
  }, [data.nodePositions, draftPositions])

  useEffect(() => {
    const viewport = viewportRef.current
    if (!viewport) return
    adjusted.current = false
    framedMode.current = ''
    frameTreeRef.current()
    const observer = new ResizeObserver(() => frameTreeRef.current())
    observer.observe(viewport)
    return () => observer.disconnect()
  }, [peopleCount])

  function zoomAt(clientX: number, clientY: number, nextScale: number) {
    const viewport = viewportRef.current
    if (!viewport) return
    const rect = viewport.getBoundingClientRect()
    const px = clientX - rect.left
    const py = clientY - rect.top
    const current = viewRef.current
    const stageX = (px - current.x) / current.scale
    const stageY = (py - current.y) / current.scale
    const scaleValue = clamp(nextScale, MIN_SCALE, MAX_SCALE)
    adjusted.current = true
    commit(scaleValue, px - stageX * scaleValue, py - stageY * scaleValue)
  }

  function zoomBy(factor: number) {
    const viewport = viewportRef.current
    if (!viewport) return
    const rect = viewport.getBoundingClientRect()
    zoomAt(rect.left + rect.width / 2, rect.top + rect.height / 2, viewRef.current.scale * factor)
  }

  function midpoint() {
    const points = [...pointers.current.values()]
    const first = points[0]
    const second = points[1]
    return {
      x: (first.x + second.x) / 2,
      y: (first.y + second.y) / 2,
      dist: Math.max(Math.hypot(first.x - second.x, first.y - second.y), 1),
    }
  }

  function capturePointer(pointerId: number) {
    const viewport = viewportRef.current
    if (!viewport) return
    try {
      viewport.setPointerCapture(pointerId)
    } catch {
      // Some browsers reject capture for a pointer that already ended.
    }
  }

  function startPinch() {
    const viewport = viewportRef.current
    if (!viewport || pointers.current.size < 2) return
    for (const pointerId of pointers.current.keys()) capturePointer(pointerId)
    const mid = midpoint()
    const rect = viewport.getBoundingClientRect()
    const current = viewRef.current
    const px = mid.x - rect.left
    const py = mid.y - rect.top
    pinch.current = {
      dist: mid.dist,
      scale: current.scale,
      stageX: (px - current.x) / current.scale,
      stageY: (py - current.y) / current.scale,
    }
    pan.current = null
    nodeDrag.current = null
    setDraggingId('')
    suppressClick.current = true
    adjusted.current = true
  }

  function nodePosition(layoutValue: TreeLayout, id: string) {
    const person = layoutValue.nodes.find((node) => node.person.id === id)
    if (person) return { x: person.x, y: person.y }
    const placeholder = layoutValue.placeholders.find((node) => node.id === id)
    return placeholder ? { x: placeholder.x, y: placeholder.y } : null
  }

  function onPointerDown(event: PointerEvent<HTMLDivElement>) {
    if ((event.target as HTMLElement).closest('.zoom-controls, .link-edit, .node-edit')) return
    const viewport = viewportRef.current
    if (!viewport) return
    pointers.current.set(event.pointerId, { x: event.clientX, y: event.clientY })

    if (pointers.current.size === 2) {
      startPinch()
      return
    }

    const nodeEl = (event.target as HTMLElement).closest<HTMLElement>('[data-node-id]')
    const nodeId = nodeEl?.dataset.nodeId
    if (canDragNodes && nodeId && pointers.current.size === 1) {
      const origin = nodePosition(layoutRef.current, nodeId)
      if (origin) {
        nodeDrag.current = {
          id: nodeId,
          startX: event.clientX,
          startY: event.clientY,
          origX: origin.x,
          origY: origin.y,
          base: positionsFromLayout(layoutRef.current),
          moved: false,
        }
        pan.current = null
        pinch.current = null
        capturePointer(event.pointerId)
        return
      }
    }

    if (pointers.current.size === 1) {
      pan.current = {
        x: event.clientX,
        y: event.clientY,
        ox: viewRef.current.x,
        oy: viewRef.current.y,
        moved: false,
      }
      pinch.current = null
    }
  }

  function onPointerMove(event: PointerEvent<HTMLDivElement>) {
    if (!pointers.current.has(event.pointerId)) return
    pointers.current.set(event.pointerId, { x: event.clientX, y: event.clientY })
    const viewport = viewportRef.current
    if (!viewport) return

    if (pointers.current.size >= 2 && pinch.current) {
      const mid = midpoint()
      const rect = viewport.getBoundingClientRect()
      const nextScale = clamp(pinch.current.scale * (mid.dist / pinch.current.dist), MIN_SCALE, MAX_SCALE)
      const px = mid.x - rect.left
      const py = mid.y - rect.top
      commit(nextScale, px - pinch.current.stageX * nextScale, py - pinch.current.stageY * nextScale)
      return
    }

    const movingNode = nodeDrag.current
    if (movingNode && !pinch.current) {
      const dx = event.clientX - movingNode.startX
      const dy = event.clientY - movingNode.startY
      if (!movingNode.moved && Math.hypot(dx, dy) < NODE_DRAG_SLOP) return
      movingNode.moved = true
      suppressClick.current = true
      setDraggingId(movingNode.id)
      adjusted.current = true
      capturePointer(event.pointerId)
      const scaleValue = viewRef.current.scale
      const next = {
        ...movingNode.base,
        [movingNode.id]: {
          x: Math.max(8, movingNode.origX + dx / scaleValue),
          y: Math.max(8, movingNode.origY + dy / scaleValue),
        },
      }
      draftRef.current = next
      setDraftPositions(next)
      return
    }

    const drag = pan.current
    if (!drag || pinch.current) return
    const dx = event.clientX - drag.x
    const dy = event.clientY - drag.y
    if (!drag.moved && Math.hypot(dx, dy) < DRAG_SLOP) return
    drag.moved = true
    suppressClick.current = true
    adjusted.current = true
    capturePointer(event.pointerId)
    commit(viewRef.current.scale, drag.ox + dx, drag.oy + dy)
  }

  function onPointerUp(event: PointerEvent<HTMLDivElement>) {
    pointers.current.delete(event.pointerId)
    if (pointers.current.size >= 2) {
      startPinch()
      return
    }
    if (pointers.current.size === 1) {
      const remaining = [...pointers.current.values()][0]
      pan.current = {
        x: remaining.x,
        y: remaining.y,
        ox: viewRef.current.x,
        oy: viewRef.current.y,
        moved: true,
      }
      pinch.current = null
      suppressClick.current = true
      return
    }

    const movingNode = nodeDrag.current
    const moved = Boolean(pan.current?.moved || pinch.current || movingNode?.moved)
    if (movingNode?.moved) {
      const scaleValue = viewRef.current.scale
      const next = draftRef.current ?? {
        ...movingNode.base,
        [movingNode.id]: {
          x: Math.max(8, movingNode.origX + (event.clientX - movingNode.startX) / scaleValue),
          y: Math.max(8, movingNode.origY + (event.clientY - movingNode.startY) / scaleValue),
        },
      }
      onMoveNodes?.(next)
    }
    pan.current = null
    pinch.current = null
    nodeDrag.current = null
    setDraggingId('')
    suppressClick.current = moved
    window.setTimeout(() => {
      suppressClick.current = false
    }, 0)
  }

  function onWheel(event: WheelEvent<HTMLDivElement>) {
    event.preventDefault()
    const factor = event.deltaY > 0 ? 0.92 : 1.08
    zoomAt(event.clientX, event.clientY, viewRef.current.scale * factor)
  }

  return (
    <div
      ref={viewportRef}
      className={`tree-viewport ${canDragNodes ? 'can-drag-nodes' : ''} ${draggingId ? 'is-node-dragging' : ''}`}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerUp}
      onWheel={onWheel}
    >
      <div className="zoom-controls">
        <button type="button" onClick={() => zoomBy(1.18)}>
          +
        </button>
        <button type="button" onClick={() => zoomBy(1 / 1.18)}>
          −
        </button>
        <button
          type="button"
          onClick={() => {
            adjusted.current = true
            fitTree()
          }}
          aria-label="Ver todo el árbol"
        >
          ⤢
        </button>
      </div>
      <div
        className="tree-stage"
        style={{
          width: layout.width,
          height: layout.height,
          transform: `translate(${offset.x}px, ${offset.y}px) scale(${scale})`,
        }}
      >
        <svg className="tree-links" width={layout.width} height={layout.height}>
          {layout.links.map((link) => {
            const target = canEdit && link.relation ? relationTarget(link.relation, data) : null
            const openEditor = () => {
              if (!target || suppressClick.current) return
              onEditRelation?.(target)
            }
            const d = link.points?.length
              ? link.points.map((point, index) => `${index ? 'L' : 'M'} ${point.x} ${point.y}`).join(' ')
              : link.kind === 'descent'
                ? `M ${link.x1} ${link.y1} L ${link.x1} ${link.my ?? (link.y1 + link.y2) / 2} L ${link.x2} ${link.my ?? (link.y1 + link.y2) / 2} L ${link.x2} ${link.y2}`
                : `M ${link.x1} ${link.y1} L ${link.x2} ${link.y2}`
            const className =
              link.kind === 'descent' ? 'link-descent' : link.kind === 'partner' ? 'link-partner' : 'link-sibling'
            return (
              <g key={link.id}>
                <path d={d} className={className} />
                {target ? <path d={d} className="link-hit" onClick={openEditor} /> : null}
              </g>
            )
          })}
        </svg>
        {canEdit
          ? layout.links.map((link) => {
              if (!link.relation) return null
              const target = relationTarget(link.relation, data)
              if (!target) return null
              const point = linkEditPoint(link)
              return (
                <button
                  key={`edit-${link.id}`}
                  type="button"
                  className="link-edit"
                  style={{
                    left: point.x,
                    top: point.y,
                    transform: `translate(-50%, -50%) scale(${1 / scale})`,
                  }}
                  aria-label="Editar relación"
                  onClick={(event) => {
                    event.stopPropagation()
                    if (suppressClick.current) return
                    onEditRelation?.(target)
                  }}
                >
                  ✎
                </button>
              )
            })
          : null}
        {layout.placeholders.map((node) =>
          canEdit ? (
            <button
              key={node.id}
              type="button"
              data-node-id={node.id}
              className={`tree-node unknown-parent is-editable ${canDragNodes ? 'is-draggable' : ''} ${draggingId === node.id ? 'is-dragging' : ''}`}
              style={{ left: node.x, top: node.y, width: NODE_W, height: NODE_H }}
              aria-label="Completar padres"
              onClick={(event) => {
                event.stopPropagation()
                if (suppressClick.current) return
                onEditUnknownParent?.(node)
              }}
            >
              <span className="unknown-mark">?</span>
              <strong>Por completar</strong>
              <span>Padres</span>
              {canDragNodes ? <DragHandle scale={scale} /> : null}
            </button>
          ) : (
            <div
              key={node.id}
              data-node-id={canDragNodes ? node.id : undefined}
              className={`tree-node unknown-parent ${canDragNodes ? 'is-draggable' : ''} ${draggingId === node.id ? 'is-dragging' : ''}`}
              style={{ left: node.x, top: node.y, width: NODE_W, height: NODE_H }}
              aria-label="Padres desconocidos"
            >
              <span className="unknown-mark">?</span>
              <strong>Por completar</strong>
              <span>Padres</span>
              {canDragNodes ? <DragHandle scale={scale} /> : null}
            </div>
          ),
        )}
        {layout.nodes.map((node) => (
          <div
            key={node.person.id}
            className={`tree-node-wrap ${canDragNodes ? 'is-draggable' : ''} ${draggingId === node.person.id ? 'is-dragging' : ''}`}
            data-node-id={node.person.id}
            style={{ left: node.x, top: node.y, width: NODE_W, height: NODE_H }}
          >
            <button
              type="button"
              className={`tree-node ${node.person.deathDate ? 'is-deceased' : ''}`}
              style={{ left: 0, top: 0, width: NODE_W, height: NODE_H }}
              onClick={(event) => {
                if (suppressClick.current) {
                  event.preventDefault()
                  event.stopPropagation()
                  suppressClick.current = false
                  return
                }
                onSelect(node.person.id)
              }}
            >
              <Avatar person={node.person} size={AVATAR} />
              <strong>
                {node.person.firstName}
                {node.person.lastName ? ` ${node.person.lastName}` : ''}
              </strong>
              <span>{lifespan(node.person)}</span>
            </button>
            {canDragNodes ? <DragHandle scale={scale} /> : null}
            {canEdit ? (
              <button
                type="button"
                className="node-edit"
                aria-label={`Editar a ${node.person.firstName}`}
                onClick={(event) => {
                  event.stopPropagation()
                  if (suppressClick.current) return
                  onEditPerson?.(node.person.id)
                }}
              >
                ✎
              </button>
            ) : null}
          </div>
        ))}
      </div>
    </div>
  )
}
