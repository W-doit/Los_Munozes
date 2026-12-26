import { useEffect, useMemo, useRef, useState, type PointerEvent, type WheelEvent } from 'react'
import { AVATAR, layoutFamily, NODE_H, NODE_W } from '../lib/layout'
import { lifespan } from '../lib/names'
import type { FamilyData } from '../types'
import { Avatar } from './Avatar'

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
  const drag = useRef<{ x: number; y: number; ox: number; oy: number } | null>(null)

  useEffect(() => {
    const viewport = viewportRef.current
    if (!viewport || layout.nodes.length === 0) return
    const nextScale = viewport.clientWidth < 700 ? 0.72 : 0.86
    setScale(nextScale)
    const focus =
      layout.nodes.find((node) => node.person.id === 'pilar-rius') ?? layout.nodes[0]
    setOffset({
      x: viewport.clientWidth / 2 - (focus.x + NODE_W / 2) * nextScale,
      y: viewport.clientHeight * 0.38 - (focus.y + NODE_H / 2) * nextScale,
    })
  }, [layout.height, layout.nodes.length, layout.width])

  function onPointerDown(event: PointerEvent<HTMLDivElement>) {
    if ((event.target as HTMLElement).closest('button')) return
    drag.current = { x: event.clientX, y: event.clientY, ox: offset.x, oy: offset.y }
    event.currentTarget.setPointerCapture(event.pointerId)
  }

  function onPointerMove(event: PointerEvent<HTMLDivElement>) {
    if (!drag.current) return
    setOffset({
      x: drag.current.ox + (event.clientX - drag.current.x),
      y: drag.current.oy + (event.clientY - drag.current.y),
    })
  }

  function onPointerUp() {
    drag.current = null
  }

  function onWheel(event: WheelEvent<HTMLDivElement>) {
    event.preventDefault()
    const next = Math.min(1.8, Math.max(0.22, scale + (event.deltaY > 0 ? -0.08 : 0.08)))
    setScale(next)
  }

  return (
    <div
      ref={viewportRef}
      className="tree-viewport"
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onWheel={onWheel}
    >
      <div className="zoom-controls">
        <button type="button" onClick={() => setScale((value) => Math.min(1.8, value + 0.12))}>
          +
        </button>
        <button type="button" onClick={() => setScale((value) => Math.max(0.22, value - 0.12))}>
          −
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
        {layout.nodes.map((node) => (
          <button
            key={node.person.id}
            type="button"
            className={`tree-node ${node.person.deathDate ? 'is-deceased' : ''}`}
            style={{ left: node.x, top: node.y, width: NODE_W, height: NODE_H }}
            onClick={() => onSelect(node.person.id)}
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
