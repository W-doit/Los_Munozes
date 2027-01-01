import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react'
import { createId, nowIso } from '../lib/ids'
import { loadLocalFamily, saveLocalFamily } from '../lib/localStore'
import {
  isSupabaseConfigured,
  loadRemoteFamily,
  saveRemoteFamily,
  subscribeRemoteFamily,
} from '../lib/supabase'
import { seedFamily } from '../data/seedFamily'
import { wouldCreateCycle } from '../lib/relations'
import {
  emptyFamily,
  type FamilyData,
  type NodePosition,
  type ParentKind,
  type PartnerStatus,
  type Person,
  type Photo,
  type Story,
} from '../types'

interface FamilyContextValue {
  data: FamilyData
  loading: boolean
  syncLabel: string
  savePerson: (input: Partial<Person> & { firstName: string; lastName: string }) => Promise<Person>
  addParentLink: (parentId: string, childId: string, kind: ParentKind) => Promise<void>
  addPartnerLink: (
    personAId: string,
    personBId: string,
    status: PartnerStatus,
  ) => Promise<void>
  addSiblingLink: (personAId: string, personBId: string) => Promise<void>
  updateParentLink: (id: string, kind: ParentKind) => Promise<void>
  updatePartnerLink: (id: string, status: PartnerStatus) => Promise<void>
  deleteParentLink: (id: string) => Promise<void>
  deletePartnerLink: (id: string) => Promise<void>
  deleteSiblingLink: (id: string) => Promise<void>
  addPhoto: (photo: Omit<Photo, 'id' | 'createdAt'>) => Promise<void>
  addStory: (story: Omit<Story, 'id' | 'createdAt'>) => Promise<void>
  deletePerson: (id: string) => Promise<void>
  deletePhoto: (id: string) => Promise<void>
  deleteStory: (id: string) => Promise<void>
  saveNodePositions: (positions: Record<string, NodePosition>) => Promise<void>
}

const FamilyContext = createContext<FamilyContextValue | null>(null)

export function FamilyProvider({ children }: { children: ReactNode }) {
  const [data, setData] = useState<FamilyData>(emptyFamily())
  const dataRef = useRef(data)
  const [loading, setLoading] = useState(true)
  const [syncLabel, setSyncLabel] = useState(
    isSupabaseConfigured ? 'Nube' : 'En este dispositivo',
  )

  const applyData = useCallback((next: FamilyData) => {
    dataRef.current = next
    setData(next)
  }, [])

  const persist = useCallback(async (next: FamilyData) => {
    applyData(next)
    await saveLocalFamily(next)
    if (isSupabaseConfigured) {
      await saveRemoteFamily(next)
      setSyncLabel('Nube')
    }
  }, [applyData])

  useEffect(() => {
    let active = true
    async function boot() {
      try {
        const local = await loadLocalFamily()
        const localOrSeed = local.people.length === 0 ? seedFamily() : local
        if (local.people.length === 0) await saveLocalFamily(localOrSeed)

        if (isSupabaseConfigured) {
          const remote = await loadRemoteFamily()
          if (remote && remote.people.length > 0) {
            if (active) applyData(remote)
            await saveLocalFamily(remote)
            setSyncLabel('Nube')
            return
          }
          await saveRemoteFamily(localOrSeed)
          if (active) applyData(localOrSeed)
          setSyncLabel('Nube')
          return
        }

        if (active) applyData(localOrSeed)
      } catch {
        const local = await loadLocalFamily()
        if (local.people.length === 0) {
          const seeded = seedFamily()
          await saveLocalFamily(seeded)
          if (active) applyData(seeded)
        } else if (active) {
          applyData(local)
        }
        if (active) setSyncLabel('Sin conexión · copia local')
      } finally {
        if (active) setLoading(false)
      }
    }
    void boot()
    const unsubscribe = subscribeRemoteFamily((family) => {
      applyData(family)
      void saveLocalFamily(family)
    })

    async function refreshRemote() {
      if (!isSupabaseConfigured || document.visibilityState !== 'visible') return
      try {
        const remote = await loadRemoteFamily()
        if (!active || !remote || remote.people.length === 0) return
        applyData(remote)
        await saveLocalFamily(remote)
        setSyncLabel('Nube')
      } catch {
        // Keep the last family copy if the phone wakes up without network.
      }
    }

    const onResume = () => {
      void refreshRemote()
    }
    document.addEventListener('visibilitychange', onResume)
    window.addEventListener('focus', onResume)
    window.addEventListener('pageshow', onResume)

    return () => {
      active = false
      unsubscribe()
      document.removeEventListener('visibilitychange', onResume)
      window.removeEventListener('focus', onResume)
      window.removeEventListener('pageshow', onResume)
    }
  }, [applyData])

  const value = useMemo<FamilyContextValue>(
    () => ({
      data,
      loading,
      syncLabel,
      async savePerson(input) {
        const data = dataRef.current
        const stamp = nowIso()
        const existing = input.id ? data.people.find((person) => person.id === input.id) : undefined
        const person: Person = {
          id: existing?.id ?? createId(),
          firstName: input.firstName.trim(),
          lastName: input.lastName.trim(),
          birthDate: input.birthDate ?? existing?.birthDate ?? '',
          deathDate: input.deathDate ?? existing?.deathDate ?? '',
          avatarUrl: input.avatarUrl ?? existing?.avatarUrl ?? '',
          notes: input.notes ?? existing?.notes ?? '',
          birthPlace: input.birthPlace ?? existing?.birthPlace ?? '',
          birthLat: input.birthLat !== undefined ? input.birthLat : (existing?.birthLat ?? null),
          birthLng: input.birthLng !== undefined ? input.birthLng : (existing?.birthLng ?? null),
          currentPlace: input.currentPlace ?? existing?.currentPlace ?? '',
          currentLat: input.currentLat !== undefined ? input.currentLat : (existing?.currentLat ?? null),
          currentLng: input.currentLng !== undefined ? input.currentLng : (existing?.currentLng ?? null),
          createdAt: existing?.createdAt ?? stamp,
          updatedAt: stamp,
        }
        const people = existing
          ? data.people.map((item) => (item.id === person.id ? person : item))
          : [...data.people, person]
        await persist({ ...data, people })
        return person
      },
      async addParentLink(parentId, childId, kind) {
        const data = dataRef.current
        if (parentId === childId) return
        const existing = data.parentLinks.find(
          (link) => link.parentId === parentId && link.childId === childId,
        )
        if (existing) {
          if (existing.kind === kind) return
          await persist({
            ...data,
            parentLinks: data.parentLinks.map((link) =>
              link.id === existing.id ? { ...link, kind } : link,
            ),
          })
          return
        }
        await persist({
          ...data,
          parentLinks: [...data.parentLinks, { id: createId(), parentId, childId, kind }],
        })
      },
      async addPartnerLink(personAId, personBId, status) {
        const data = dataRef.current
        if (personAId === personBId) return
        const existing = data.partnerLinks.find(
          (link) =>
            (link.personAId === personAId && link.personBId === personBId) ||
            (link.personAId === personBId && link.personBId === personAId),
        )
        if (existing) {
          if (existing.status === status) return
          await persist({
            ...data,
            partnerLinks: data.partnerLinks.map((link) =>
              link.id === existing.id ? { ...link, status } : link,
            ),
          })
          return
        }
        await persist({
          ...data,
          partnerLinks: [
            ...data.partnerLinks,
            {
              id: createId(),
              personAId,
              personBId,
              status,
              startDate: '',
              endDate: '',
            },
          ],
        })
      },
      async addSiblingLink(personAId, personBId) {
        const data = dataRef.current
        if (personAId === personBId) return
        const exists = data.siblingLinks.some(
          (link) =>
            (link.personAId === personAId && link.personBId === personBId) ||
            (link.personAId === personBId && link.personBId === personAId),
        )
        const siblingLinks = exists
          ? data.siblingLinks
          : [...data.siblingLinks, { id: createId(), personAId, personBId }]
        const parentLinks = inheritSiblingParents(data, personAId, personBId)
        if (exists && parentLinks.length === data.parentLinks.length) return
        await persist({
          ...data,
          siblingLinks,
          parentLinks,
        })
      },
      async updateParentLink(id, kind) {
        const data = dataRef.current
        await persist({
          ...data,
          parentLinks: data.parentLinks.map((link) => (link.id === id ? { ...link, kind } : link)),
        })
      },
      async updatePartnerLink(id, status) {
        const data = dataRef.current
        await persist({
          ...data,
          partnerLinks: data.partnerLinks.map((link) => (link.id === id ? { ...link, status } : link)),
        })
      },
      async deleteParentLink(id) {
        const data = dataRef.current
        await persist({
          ...data,
          parentLinks: data.parentLinks.filter((link) => link.id !== id),
        })
      },
      async deletePartnerLink(id) {
        const data = dataRef.current
        await persist({
          ...data,
          partnerLinks: data.partnerLinks.filter((link) => link.id !== id),
        })
      },
      async deleteSiblingLink(id) {
        const data = dataRef.current
        await persist({
          ...data,
          siblingLinks: data.siblingLinks.filter((link) => link.id !== id),
        })
      },
      async addPhoto(photo) {
        const data = dataRef.current
        const personIds = photo.personIds?.length
          ? photo.personIds
          : [photo.personId, ...photo.sharedWith].filter(Boolean)
        await persist({
          ...data,
          photos: [
            ...data.photos,
            {
              ...photo,
              personId: personIds[0] ?? photo.personId,
              personIds,
              sharedWith: personIds.slice(1),
              id: createId(),
              createdAt: nowIso(),
            },
          ],
        })
      },
      async addStory(story) {
        const data = dataRef.current
        const personIds = story.personIds?.length
          ? story.personIds
          : [story.personId, ...story.sharedWith].filter(Boolean)
        await persist({
          ...data,
          stories: [
            ...data.stories,
            {
              ...story,
              personId: personIds[0] ?? story.personId,
              personIds,
              sharedWith: personIds.slice(1),
              id: createId(),
              createdAt: nowIso(),
            },
          ],
        })
      },
      async saveNodePositions(positions) {
        const data = dataRef.current
        await persist({
          ...data,
          nodePositions: positions,
        })
      },
      async deletePerson(id) {
        const data = dataRef.current
        const nodePositions = { ...(data.nodePositions ?? {}) }
        delete nodePositions[id]
        await persist({
          people: data.people.filter((person) => person.id !== id),
          parentLinks: data.parentLinks.filter(
            (link) => link.parentId !== id && link.childId !== id,
          ),
          partnerLinks: data.partnerLinks.filter(
            (link) => link.personAId !== id && link.personBId !== id,
          ),
          siblingLinks: data.siblingLinks.filter(
            (link) => link.personAId !== id && link.personBId !== id,
          ),
          photos: data.photos
            .map((photo) => {
              const personIds = (photo.personIds ?? [photo.personId, ...photo.sharedWith]).filter(
                (personId) => personId !== id,
              )
              return {
                ...photo,
                personIds,
                personId: personIds[0] ?? '',
                sharedWith: personIds.slice(1),
              }
            })
            .filter((photo) => photo.personIds.length > 0),
          stories: data.stories
            .map((story) => {
              const personIds = (story.personIds ?? [story.personId, ...story.sharedWith]).filter(
                (personId) => personId !== id,
              )
              return {
                ...story,
                personIds,
                personId: personIds[0] ?? '',
                sharedWith: personIds.slice(1),
              }
            })
            .filter((story) => story.personIds.length > 0),
          nodePositions,
        })
      },
      async deletePhoto(id) {
        const data = dataRef.current
        await persist({
          ...data,
          photos: data.photos.filter((photo) => photo.id !== id),
          stories: data.stories.map((story) =>
            story.photoId === id ? { ...story, photoId: null } : story,
          ),
        })
      },
      async deleteStory(id) {
        const data = dataRef.current
        await persist({
          ...data,
          stories: data.stories.filter((story) => story.id !== id),
        })
      },
    }),
    [data, loading, persist, syncLabel],
  )

  return <FamilyContext.Provider value={value}>{children}</FamilyContext.Provider>
}

function inheritSiblingParents(data: FamilyData, personAId: string, personBId: string) {
  const parentLinks = [...data.parentLinks]
  const copyParents = (fromId: string, toId: string) => {
    for (const link of data.parentLinks.filter((item) => item.childId === fromId)) {
      if (link.parentId === toId) continue
      if (parentLinks.some((item) => item.parentId === link.parentId && item.childId === toId)) continue
      if (wouldCreateCycle({ ...data, parentLinks }, link.parentId, toId)) continue
      parentLinks.push({
        id: createId(),
        parentId: link.parentId,
        childId: toId,
        kind: link.kind,
      })
    }
  }
  copyParents(personAId, personBId)
  copyParents(personBId, personAId)
  return parentLinks
}

export function useFamily() {
  const value = useContext(FamilyContext)
  if (!value) throw new Error('useFamily must be used within FamilyProvider')
  return value
}
