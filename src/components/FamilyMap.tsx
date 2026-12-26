import { useEffect, useMemo, useRef, useState } from 'react'
import L from 'leaflet'
import 'leaflet/dist/leaflet.css'
import { fullName, initials } from '../lib/names'
import { hasCoords, placeOf, type PlaceMode } from '../lib/places'
import type { FamilyData, Person } from '../types'

interface MapGroup {
  key: string
  lat: number
  lng: number
  place: string
  people: Person[]
}

function groupPeople(data: FamilyData, mode: PlaceMode): { groups: MapGroup[]; missing: Person[] } {
  const groups = new Map<string, MapGroup>()
  const missing: Person[] = []

  for (const person of data.people) {
    const place = placeOf(person, mode)
    if (!hasCoords(place)) {
      missing.push(person)
      continue
    }
    const key = `${place.lat.toFixed(3)},${place.lng.toFixed(3)}`
    const existing = groups.get(key)
    if (existing) {
      existing.people.push(person)
      continue
    }
    groups.set(key, {
      key,
      lat: place.lat,
      lng: place.lng,
      place: place.place,
      people: [person],
    })
  }

  return { groups: [...groups.values()], missing }
}

function markerHtml(group: MapGroup): string {
  const first = group.people[0]
  const extra = group.people.length - 1
  const face = first.avatarUrl
    ? `<img src="${first.avatarUrl}" alt="" />`
    : `<span>${initials(first)}</span>`
  const badge = extra > 0 ? `<em>+${extra}</em>` : ''
  return `<div class="map-pin">${face}${badge}</div>`
}

export function FamilyMap({
  data,
  onSelect,
}: {
  data: FamilyData
  onSelect: (id: string) => void
}) {
  const mapNode = useRef<HTMLDivElement>(null)
  const mapRef = useRef<L.Map | null>(null)
  const [mode, setMode] = useState<PlaceMode>('now')
  const [activeKey, setActiveKey] = useState('')
  const { groups, missing } = useMemo(() => groupPeople(data, mode), [data, mode])
  const active = groups.find((group) => group.key === activeKey)

  useEffect(() => {
    if (!mapNode.current) return
    const map = L.map(mapNode.current, {
      zoomControl: true,
      attributionControl: true,
    }).setView([40.2, -3.7], 5)
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 18,
      attribution: '&copy; OpenStreetMap',
    }).addTo(map)
    mapRef.current = map
    const resize = window.setTimeout(() => map.invalidateSize(), 80)
    return () => {
      window.clearTimeout(resize)
      map.remove()
      mapRef.current = null
    }
  }, [])

  useEffect(() => {
    const map = mapRef.current
    if (!map) return
    const layer = L.layerGroup().addTo(map)
    const bounds: L.LatLngExpression[] = []

    for (const group of groups) {
      const marker = L.marker([group.lat, group.lng], {
        icon: L.divIcon({
          className: 'map-pin-wrap',
          html: markerHtml(group),
          iconSize: [46, 46],
          iconAnchor: [23, 23],
        }),
      })
      marker.on('click', () => {
        if (group.people.length === 1) onSelect(group.people[0].id)
        else setActiveKey(group.key)
      })
      marker.addTo(layer)
      bounds.push([group.lat, group.lng])
    }

    if (bounds.length === 1) map.setView(bounds[0], 10)
    else if (bounds.length > 1) map.fitBounds(L.latLngBounds(bounds), { padding: [36, 36], maxZoom: 11 })
    else map.setView([40.2, -3.7], 5)

    window.setTimeout(() => map.invalidateSize(), 40)
    return () => {
      layer.remove()
    }
  }, [groups, onSelect])

  return (
    <div className="map-block">
      <div className="toggle map-mode">
        <button type="button" className={mode === 'now' ? 'active' : ''} onClick={() => setMode('now')}>
          Ahora
        </button>
        <button type="button" className={mode === 'born' ? 'active' : ''} onClick={() => setMode('born')}>
          Nacimiento
        </button>
      </div>
      <div className="map-viewport">
        <div ref={mapNode} className="family-map" />
        {groups.length === 0 ? (
          <div className="map-empty">
            {mode === 'now'
              ? 'Todavía no hay lugares actuales. Editad una persona y añadid ciudad y país.'
              : 'Todavía no hay lugares de nacimiento. Editad una persona y añadid ciudad y país.'}
          </div>
        ) : null}
      </div>
      {active ? (
        <div className="map-cluster">
          <p>{active.place}</p>
          {active.people.map((person) => (
            <button key={person.id} type="button" onClick={() => onSelect(person.id)}>
              {fullName(person)}
            </button>
          ))}
        </div>
      ) : null}
      {missing.length > 0 ? (
        <p className="map-missing">
          Sin este lugar: {missing.map((person) => person.firstName).join(', ')}
        </p>
      ) : null}
    </div>
  )
}
