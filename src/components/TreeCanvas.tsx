import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type PointerEvent,
  type WheelEvent,
} from 'react'
import { AVATAR, layoutFamily, NODE_H, NODE_W } from '../lib/layout'
import { lifespan } from '../lib/names'
import type { FamilyData, Person } from '../types'
import { Avatar } from './Avatar'

const MIN_SCALE = 0.12
const MAX_SCALE = 2.4
const PHONE_WIDTH = 800
const DRAG_SLOP = 10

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

export function TreeCanvas({
  data,
  onSelect,
}: {
  data: FamilyData
  onSelect: (id: string) => void
}) {
  const layout = useMemo(() => layoutFamily(data), [data])
  const viewportRef = useRef<HTMLDivElement>(null)
  const [scale, setScale] = useState(1)
  const [offset, setOffset] = useState({ x: 24, y: 24 })
  const viewRef = useRef({ scale: 1, x: 24, y: 24 })
  const pointers = useRef(new Map<number, { x: number; y: number }>())
  const pan = useRef<{ x: number; y: number; ox: number; oy: number; moved: boolean } | null>(null)
  const pinch = useRef<{ dist: number; scale: number; stageX: number; stageY: number } | null>(null)
  const suppressClick = useRef(false)
  const adjusted = useRef(false)
  const framedMode = useRef('')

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

  useEffect(() => {
    const viewport = viewportRef.current
    if (!viewport) return
    adjusted.current = false
    framedMode.current = ''
    frameTree()
    const observer = new ResizeObserver(() => frameTree())
    observer.observe(viewport)
    return () => observer.disconnect()
  }, [frameTree])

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
    suppressClick.current = true
    adjusted.current = true
  }

  function onPointerDown(event: PointerEvent<HTMLDivElement>) {
    if ((event.target as HTMLElement).closest('.zoom-controls')) return
    const viewport = viewportRef.current
    if (!viewport) return
    pointers.current.set(event.pointerId, { x: event.clientX, y: event.clientY })

    if (pointers.current.size === 1) {
      pan.current = {
        x: event.clientX,
        y: event.clientY,
        ox: viewRef.current.x,
        oy: viewRef.current.y,
        moved: false,
      }
      pinch.current = null
      return
    }

    if (pointers.current.size === 2) startPinch()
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

    const moved = Boolean(pan.current?.moved || pinch.current)
    pan.current = null
    pinch.current = null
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
      className="tree-viewport"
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
            if (link.kind === 'descent') {
              const midY = link.my ?? (link.y1 + link.y2) / 2
              return (
                <path
                  key={link.id}
                  d={`M ${link.x1} ${link.y1} L ${link.x1} ${midY} L ${link.x2} ${midY} L ${link.x2} ${link.y2}`}
                  className="link-descent"
                />
              )
            }
            return (
              <line
                key={link.id}
                x1={link.x1}
                y1={link.y1}
                x2={link.x2}
                y2={link.y2}
                className={link.kind === 'partner' ? 'link-partner' : 'link-sibling'}
              />
            )
          })}
        </svg>
        {layout.placeholders.map((node) => (
          <div
            key={node.id}
            className="tree-node unknown-parent"
            style={{ left: node.x, top: node.y, width: NODE_W, height: NODE_H }}
            aria-label="Padres desconocidos"
          >
            <span className="unknown-mark">?</span>
            <strong>Por completar</strong>
            <span>Padres</span>
          </div>
        ))}
        {layout.nodes.map((node) => (
          <button
            key={node.person.id}
            type="button"
            className={`tree-node ${node.person.deathDate ? 'is-deceased' : ''}`}
            style={{ left: node.x, top: node.y, width: NODE_W, height: NODE_H }}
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
        ))}
      </div>
    </div>
  )
}
