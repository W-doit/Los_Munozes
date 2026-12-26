import type { Person } from '../types'

export type PlaceMode = 'now' | 'born'

export interface ResolvedPlace {
  place: string
  lat: number | null
  lng: number | null
}

interface NominatimResult {
  lat?: string
  lon?: string
}

export function placeOf(person: Person, mode: PlaceMode): ResolvedPlace {
  if (mode === 'born') {
    return { place: person.birthPlace, lat: person.birthLat, lng: person.birthLng }
  }
  return { place: person.currentPlace, lat: person.currentLat, lng: person.currentLng }
}

export function hasCoords(place: ResolvedPlace): place is ResolvedPlace & { lat: number; lng: number } {
  return typeof place.lat === 'number' && typeof place.lng === 'number'
}

export async function geocodePlace(query: string): Promise<ResolvedPlace | null> {
  const place = query.trim()
  if (!place) return { place: '', lat: null, lng: null }

  const url = `https://nominatim.openstreetmap.org/search?q=${encodeURIComponent(place)}&format=json&limit=1&accept-language=es`
  const response = await fetch(url, { headers: { Accept: 'application/json' } })
  if (!response.ok) return null
  const data = (await response.json()) as NominatimResult[]
  const match = data[0]
  const lat = match?.lat ? Number(match.lat) : NaN
  const lng = match?.lon ? Number(match.lon) : NaN
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null
  return { place, lat, lng }
}

export async function resolvePlace(
  query: string,
  previousPlace: string,
  previousLat: number | null,
  previousLng: number | null,
): Promise<ResolvedPlace> {
  const place = query.trim()
  if (!place) return { place: '', lat: null, lng: null }
  if (place === previousPlace.trim() && previousLat != null && previousLng != null) {
    return { place, lat: previousLat, lng: previousLng }
  }
  const found = await geocodePlace(place)
  if (!found) {
    throw new Error(`No encontramos el lugar “${place}”. Prueba con ciudad y país.`)
  }
  return found
}
