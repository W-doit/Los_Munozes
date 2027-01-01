import { emptyFamily, type FamilyData, type Person } from '../types'

const DB_NAME = 'los-munozes'
const STORE = 'family'
const KEY = 'tree'

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, 1)
    request.onupgradeneeded = () => {
      const db = request.result
      if (!db.objectStoreNames.contains(STORE)) {
        db.createObjectStore(STORE)
      }
    }
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error)
  })
}

export async function loadLocalFamily(): Promise<FamilyData> {
  const db = await openDb()
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, 'readonly')
    const request = tx.objectStore(STORE).get(KEY)
    request.onsuccess = () => {
      const value = request.result as FamilyData | undefined
      resolve(value ? normalizeFamily(value) : emptyFamily())
    }
    request.onerror = () => reject(request.error)
  })
}

export async function saveLocalFamily(data: FamilyData): Promise<void> {
  const db = await openDb()
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, 'readwrite')
    tx.objectStore(STORE).put(data, KEY)
    tx.oncomplete = () => resolve()
    tx.onerror = () => reject(tx.error)
  })
}

export function normalizePerson(person: Partial<Person> & { id: string }): Person {
  return {
    id: person.id,
    firstName: person.firstName ?? '',
    lastName: person.lastName ?? '',
    birthDate: person.birthDate ?? '',
    deathDate: person.deathDate ?? '',
    avatarUrl: person.avatarUrl ?? '',
    notes: person.notes ?? '',
    birthPlace: person.birthPlace ?? '',
    birthLat: person.birthLat ?? null,
    birthLng: person.birthLng ?? null,
    currentPlace: person.currentPlace ?? '',
    currentLat: person.currentLat ?? null,
    currentLng: person.currentLng ?? null,
    createdAt: person.createdAt ?? '',
    updatedAt: person.updatedAt ?? '',
  }
}

export function normalizeFamily(data: Partial<FamilyData>): FamilyData {
  return {
    people: (data.people ?? []).map((person) => normalizePerson(person)),
    parentLinks: data.parentLinks ?? [],
    partnerLinks: data.partnerLinks ?? [],
    siblingLinks: data.siblingLinks ?? [],
    photos: (data.photos ?? []).map((photo) => {
      const sharedWith = photo.sharedWith ?? []
      const personIds = photo.personIds?.length
        ? photo.personIds
        : [photo.personId, ...sharedWith].filter(Boolean)
      return {
        ...photo,
        personIds,
        sharedWith,
      }
    }),
    stories: (data.stories ?? []).map((story) => {
      const sharedWith = story.sharedWith ?? []
      const personIds = story.personIds?.length
        ? story.personIds
        : [story.personId, ...sharedWith].filter(Boolean)
      return {
        ...story,
        personIds,
        sharedWith,
        photoId: story.photoId ?? null,
      }
    }),
    nodePositions: data.nodePositions ?? {},
  }
}
