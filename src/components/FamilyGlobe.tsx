import { useEffect, useMemo, useRef, useState } from 'react'
import { layoutFamily } from '../lib/layout'
import { fullName, initials } from '../lib/names'
import { isCyclicParentLink } from '../lib/relations'
import type { FamilyData, Person } from '../types'

interface GlobeNode {
  person: Person
  lat: number
  lon: number
  gen: number
}

interface Vec3 {
  x: number
  y: number
  z: number
}

interface Projected {
  node: GlobeNode
  x: number
  y: number
  z: number
  scale: number
}

const MIN_ZOOM = 0.72
const MAX_ZOOM = 2.4

function clamp(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, value))
}

function latLonToVec(lat: number, lon: number, radius: number): Vec3 {
  const phi = ((90 - lat) * Math.PI) / 180
  const theta = ((lon + 180) * Math.PI) / 180
  return {
    x: -radius * Math.sin(phi) * Math.cos(theta),
    y: radius * Math.cos(phi),
    z: radius * Math.sin(phi) * Math.sin(theta),
  }
}

function rotate(point: Vec3, yaw: number, pitch: number): Vec3 {
  const cy = Math.cos(yaw)
  const sy = Math.sin(yaw)
  const x1 = point.x * cy + point.z * sy
  const z1 = -point.x * sy + point.z * cy
  const cp = Math.cos(pitch)
  const sp = Math.sin(pitch)
  return {
    x: x1,
    y: point.y * cp - z1 * sp,
    z: point.y * sp + z1 * cp,
  }
}

function placeNodes(data: FamilyData): GlobeNode[] {
  const layout = layoutFamily(data)
  if (!layout.nodes.length) return []
  const xs = layout.nodes.map((node) => node.x)
  const ys = layout.nodes.map((node) => node.y)
  const minX = Math.min(...xs)
  const maxX = Math.max(...xs)
  const minY = Math.min(...ys)
  const maxY = Math.max(...ys)
  return layout.nodes.map((node) => {
    const nx = maxX === minX ? 0.5 : (node.x - minX) / (maxX - minX)
    const ny = maxY === minY ? 0.5 : (node.y - minY) / (maxY - minY)
    return {
      person: node.person,
      lon: -148 + nx * 296,
      lat: 64 - ny * 128,
      gen: node.generation,
    }
  })
}

export function FamilyGlobe({
  data,
  onSelect,
}: {
  data: FamilyData
  onSelect: (id: string) => void
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const wrapRef = useRef<HTMLDivElement>(null)
  const nodes = useMemo(() => placeNodes(data), [data])
  const links = useMemo(() => {
    const parent = data.parentLinks.filter((link) => !isCyclicParentLink(data, link.parentId, link.childId))
    return [
      ...parent.map((link) => ({ a: link.parentId, b: link.childId, kind: 'descent' as const })),
      ...data.partnerLinks.map((link) => ({ a: link.personAId, b: link.personBId, kind: 'partner' as const })),
    ]
  }, [data])
  const images = useRef(new Map<string, HTMLImageElement>())
  const view = useRef({ yaw: 0.45, pitch: -0.28, zoom: 1, vx: 0.0024, vy: 0 })
  const drag = useRef<{ x: number; y: number; moved: boolean } | null>(null)
  const pointers = useRef(new Map<number, { x: number; y: number }>())
  const pinch = useRef<{ dist: number; zoom: number } | null>(null)
  const hoverId = useRef('')
  const projectedRef = useRef<Projected[]>([])
  const frame = useRef(0)
  const [caption, setCaption] = useState('Arrastra para girar · pellizca para acercar')

  useEffect(() => {
    for (const person of data.people) {
      if (!person.avatarUrl || images.current.has(person.avatarUrl)) continue
      const image = new Image()
      image.src = person.avatarUrl
      images.current.set(person.avatarUrl, image)
    }
  }, [data.people])

  useEffect(() => {
    const canvas = canvasRef.current
    const wrap = wrapRef.current
    if (!canvas || !wrap) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return

    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    if (reduceMotion) view.current.vx = 0

    const draw = () => {
      const width = wrap.clientWidth
      const height = wrap.clientHeight
      const dpr = Math.min(window.devicePixelRatio || 1, 2)
      if (canvas.width !== Math.round(width * dpr) || canvas.height !== Math.round(height * dpr)) {
        canvas.width = Math.round(width * dpr)
        canvas.height = Math.round(height * dpr)
        canvas.style.width = `${width}px`
        canvas.style.height = `${height}px`
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      ctx.clearRect(0, 0, width, height)

      if (!drag.current && !pinch.current) {
        view.current.yaw += view.current.vx
        view.current.pitch = clamp(view.current.pitch + view.current.vy, -1.05, 1.05)
        view.current.vx *= 0.985
        view.current.vy *= 0.985
        if (!reduceMotion && Math.abs(view.current.vx) < 0.0018) view.current.vx = 0.0018
      }

      const cx = width / 2
      const cy = height / 2 + 8
      const radius = Math.min(width, height) * 0.34 * view.current.zoom

      const sky = ctx.createRadialGradient(cx, cy * 0.4, 20, cx, cy, Math.max(width, height) * 0.7)
      sky.addColorStop(0, '#16343a')
      sky.addColorStop(0.45, '#0b1c22')
      sky.addColorStop(1, '#071014')
      ctx.fillStyle = sky
      ctx.fillRect(0, 0, width, height)

      ctx.save()
      for (let i = 0; i < 70; i += 1) {
        const sx = ((i * 97) % width) + ((view.current.yaw * 18) % 12)
        const sy = (i * 53) % height
        ctx.fillStyle = `rgba(255,255,255,${0.12 + (i % 5) * 0.05})`
        ctx.beginPath()
        ctx.arc(sx, sy, i % 7 === 0 ? 1.4 : 0.7, 0, Math.PI * 2)
        ctx.fill()
      }
      ctx.restore()

      const glow = ctx.createRadialGradient(cx, cy, radius * 0.2, cx, cy, radius * 1.35)
      glow.addColorStop(0, 'rgba(90, 196, 186, 0.18)')
      glow.addColorStop(1, 'rgba(90, 196, 186, 0)')
      ctx.fillStyle = glow
      ctx.beginPath()
      ctx.arc(cx, cy, radius * 1.35, 0, Math.PI * 2)
      ctx.fill()

      const body = ctx.createRadialGradient(cx - radius * 0.32, cy - radius * 0.38, radius * 0.1, cx, cy, radius)
      body.addColorStop(0, '#3aa39a')
      body.addColorStop(0.45, '#1d6b70')
      body.addColorStop(1, '#0d3238')
      ctx.fillStyle = body
      ctx.beginPath()
      ctx.arc(cx, cy, radius, 0, Math.PI * 2)
      ctx.fill()

      ctx.strokeStyle = 'rgba(214, 236, 232, 0.16)'
      ctx.lineWidth = 1
      for (let lat = -60; lat <= 60; lat += 20) {
        ctx.beginPath()
        for (let lon = -180; lon <= 180; lon += 6) {
          const point = rotate(latLonToVec(lat, lon, radius), view.current.yaw, view.current.pitch)
          const x = cx + point.x
          const y = cy - point.y
          if (lon === -180) ctx.moveTo(x, y)
          else ctx.lineTo(x, y)
        }
        ctx.stroke()
      }
      for (let lon = -180; lon < 180; lon += 20) {
        ctx.beginPath()
        for (let lat = -80; lat <= 80; lat += 5) {
          const point = rotate(latLonToVec(lat, lon, radius), view.current.yaw, view.current.pitch)
          const x = cx + point.x
          const y = cy - point.y
          if (lat === -80) ctx.moveTo(x, y)
          else ctx.lineTo(x, y)
        }
        ctx.stroke()
      }

      const projected: Projected[] = nodes.map((node) => {
        const point = rotate(latLonToVec(node.lat, node.lon, radius), view.current.yaw, view.current.pitch)
        const depth = (point.z / radius + 1) / 2
        return {
          node,
          x: cx + point.x,
          y: cy - point.y,
          z: point.z,
          scale: 0.62 + depth * 0.55,
        }
      })
      projectedRef.current = projected
      const byId = new Map(projected.map((item) => [item.node.person.id, item]))

      const drawArc = (from: Projected, to: Projected, kind: 'descent' | 'partner') => {
        const midZ = (from.z + to.z) / 2
        const lift = 18 + Math.abs(from.x - to.x) * 0.04
        ctx.beginPath()
        ctx.moveTo(from.x, from.y)
        ctx.quadraticCurveTo((from.x + to.x) / 2, (from.y + to.y) / 2 - lift, to.x, to.y)
        ctx.strokeStyle =
          kind === 'partner'
            ? `rgba(232, 196, 122, ${midZ > 0 ? 0.9 : 0.28})`
            : `rgba(186, 230, 224, ${midZ > 0 ? 0.72 : 0.2})`
        ctx.lineWidth = kind === 'partner' ? 2.2 : 1.5
        ctx.stroke()
      }

      for (const link of links) {
        const from = byId.get(link.a)
        const to = byId.get(link.b)
        if (!from || !to) continue
        if (from.z + to.z < 0) drawArc(from, to, link.kind)
      }
      for (const link of links) {
        const from = byId.get(link.a)
        const to = byId.get(link.b)
        if (!from || !to) continue
        if (from.z + to.z >= 0) drawArc(from, to, link.kind)
      }

      const ordered = [...projected].sort((a, b) => a.z - b.z)
      for (const item of ordered) {
        const size = 22 * item.scale * Math.min(1.15, view.current.zoom)
        const alpha = item.z > radius * 0.02 ? 1 : item.z > -radius * 0.35 ? 0.42 : 0.16
        ctx.save()
        ctx.globalAlpha = alpha
        ctx.beginPath()
        ctx.arc(item.x, item.y, size + 3, 0, Math.PI * 2)
        ctx.fillStyle = item.node.person.id === hoverId.current ? '#f0d7a2' : 'rgba(255,255,255,0.9)'
        ctx.fill()
        ctx.beginPath()
        ctx.arc(item.x, item.y, size, 0, Math.PI * 2)
        ctx.closePath()
        ctx.clip()
        const image = item.node.person.avatarUrl ? images.current.get(item.node.person.avatarUrl) : undefined
        if (image && image.complete && image.naturalWidth) {
          ctx.drawImage(image, item.x - size, item.y - size, size * 2, size * 2)
        } else {
          ctx.fillStyle = '#1f6f78'
          ctx.fillRect(item.x - size, item.y - size, size * 2, size * 2)
          ctx.fillStyle = 'white'
          ctx.font = `600 ${Math.max(10, size * 0.7)}px Outfit, sans-serif`
          ctx.textAlign = 'center'
          ctx.textBaseline = 'middle'
          ctx.fillText(initials(item.node.person), item.x, item.y + 1)
        }
        ctx.restore()

        if (item.z > radius * 0.18 && (item.scale > 0.98 || item.node.person.id === hoverId.current)) {
          ctx.fillStyle = 'rgba(244, 247, 246, 0.92)'
          ctx.font = `600 ${Math.max(11, 12 * item.scale)}px Outfit, sans-serif`
          ctx.textAlign = 'center'
          ctx.fillText(item.node.person.firstName, item.x, item.y + size + 14)
        }
      }

      const rim = ctx.createRadialGradient(cx, cy, radius * 0.86, cx, cy, radius)
      rim.addColorStop(0, 'rgba(255,255,255,0)')
      rim.addColorStop(1, 'rgba(7, 16, 20, 0.28)')
      ctx.fillStyle = rim
      ctx.beginPath()
      ctx.arc(cx, cy, radius, 0, Math.PI * 2)
      ctx.fill()

      frame.current = window.requestAnimationFrame(draw)
    }

    const onWheel = (event: WheelEvent) => {
      event.preventDefault()
      view.current.zoom = clamp(view.current.zoom * (event.deltaY > 0 ? 0.92 : 1.08), MIN_ZOOM, MAX_ZOOM)
    }
    wrap.addEventListener('wheel', onWheel, { passive: false })

    frame.current = window.requestAnimationFrame(draw)
    return () => {
      window.cancelAnimationFrame(frame.current)
      wrap.removeEventListener('wheel', onWheel)
    }
  }, [links, nodes])

  function hitTest(clientX: number, clientY: number) {
    const wrap = wrapRef.current
    if (!wrap) return null
    const rect = wrap.getBoundingClientRect()
    const x = clientX - rect.left
    const y = clientY - rect.top
    const hits = projectedRef.current
      .filter((item) => item.z > -40)
      .map((item) => ({ item, dist: Math.hypot(item.x - x, item.y - y) }))
      .filter((entry) => entry.dist < 26 * entry.item.scale)
      .sort((a, b) => a.dist - b.dist || b.item.z - a.item.z)
    return hits[0]?.item.node.person ?? null
  }

  return (
    <div className="globe-block">
      <div
        ref={wrapRef}
        className="globe-viewport"
        onPointerDown={(event) => {
          wrapRef.current?.setPointerCapture(event.pointerId)
          pointers.current.set(event.pointerId, { x: event.clientX, y: event.clientY })
          if (pointers.current.size === 2) {
            const [a, b] = [...pointers.current.values()]
            pinch.current = { dist: Math.hypot(a.x - b.x, a.y - b.y), zoom: view.current.zoom }
            drag.current = null
            return
          }
          drag.current = { x: event.clientX, y: event.clientY, moved: false }
        }}
        onPointerMove={(event) => {
          if (pointers.current.has(event.pointerId)) {
            pointers.current.set(event.pointerId, { x: event.clientX, y: event.clientY })
          }
          if (pointers.current.size === 2 && pinch.current) {
            const [a, b] = [...pointers.current.values()]
            const dist = Math.hypot(a.x - b.x, a.y - b.y)
            view.current.zoom = clamp(pinch.current.zoom * (dist / pinch.current.dist), MIN_ZOOM, MAX_ZOOM)
            return
          }
          const person = hitTest(event.clientX, event.clientY)
          hoverId.current = person?.id ?? ''
          if (person) setCaption(fullName(person))
          if (!drag.current) return
          const dx = event.clientX - drag.current.x
          const dy = event.clientY - drag.current.y
          if (Math.hypot(dx, dy) > 3) drag.current.moved = true
          view.current.yaw += dx * 0.005
          view.current.pitch = clamp(view.current.pitch + dy * 0.005, -1.05, 1.05)
          view.current.vx = dx * 0.0009
          view.current.vy = dy * 0.0006
          drag.current.x = event.clientX
          drag.current.y = event.clientY
        }}
        onPointerUp={(event) => {
          pointers.current.delete(event.pointerId)
          if (pointers.current.size < 2) pinch.current = null
          const moved = drag.current?.moved
          drag.current = null
          if (moved) return
          const person = hitTest(event.clientX, event.clientY)
          if (person) onSelect(person.id)
        }}
        onPointerCancel={() => {
          pointers.current.clear()
          pinch.current = null
          drag.current = null
        }}
      >
        <canvas ref={canvasRef} className="family-globe" />
        <div className="globe-caption">{caption}</div>
        <div className="zoom-controls">
          <button
            type="button"
            onClick={() => {
              view.current.zoom = clamp(view.current.zoom * 1.16, MIN_ZOOM, MAX_ZOOM)
            }}
          >
            +
          </button>
          <button
            type="button"
            onClick={() => {
              view.current.zoom = clamp(view.current.zoom / 1.16, MIN_ZOOM, MAX_ZOOM)
            }}
          >
            −
          </button>
          <button
            type="button"
            aria-label="Volver a ver el globo entero"
            onClick={() => {
              view.current.yaw = 0.45
              view.current.pitch = -0.28
              view.current.zoom = 1
              view.current.vx = 0.0018
              view.current.vy = 0
            }}
          >
            ⤢
          </button>
        </div>
      </div>
    </div>
  )
}
