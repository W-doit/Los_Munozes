import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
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
import {
  emptyFamily,
  type FamilyData,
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
  addPhoto: (photo: Omit<Photo, 'id' | 'createdAt'>) => Promise<void>
  addStory: (story: Omit<Story, 'id' | 'createdAt'>) => Promise<void>
  deletePerson: (id: string) => Promise<void>
  deletePhoto: (id: string) => Promise<void>
  deleteStory: (id: string) => Promise<void>
}

const FamilyContext = createContext<FamilyContextValue | null>(null)

export function FamilyProvider({ children }: { children: ReactNode }) {
  const [data, setData] = useState<FamilyData>(emptyFamily())
  const [loading, setLoading] = useState(true)
  const [syncLabel, setSyncLabel] = useState(
    isSupabaseConfigured ? 'Nube' : 'En este dispositivo',
  )

  const persist = useCallback(async (next: FamilyData) => {
    setData(next)
    await saveLocalFamily(next)
    if (isSupabaseConfigured) {
      await saveRemoteFamily(next)
      setSyncLabel('Nube')
    }
  }, [])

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
            if (active) setData(remote)
            await saveLocalFamily(remote)
            setSyncLabel('Nube')
            return
          }
          await saveRemoteFamily(localOrSeed)
          if (active) setData(localOrSeed)
          setSyncLabel('Nube')
          return
        }

        if (active) setData(localOrSeed)
      } catch {
        const local = await loadLocalFamily()
        if (local.people.length === 0) {
          const seeded = seedFamily()
          await saveLocalFamily(seeded)
          if (active) setData(seeded)
        } else if (active) {
          setData(local)
        }
        if (active) setSyncLabel('Sin conexión · copia local')
      } finally {
        if (active) setLoading(false)
      }
    }
    void boot()
    const unsubscribe = subscribeRemoteFamily((family) => {
      setData(family)
      void saveLocalFamily(family)
    })

    async function refreshRemote() {
      if (!isSupabaseConfigured || document.visibilityState !== 'visible') return
      try {
        const remote = await loadRemoteFamily()
        if (!active || !remote || remote.people.length === 0) return
        setData(remote)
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
  }, [])

  const value = useMemo<FamilyContextValue>(
    () => ({
      data,
      loading,
      syncLabel,
      async savePerson(input) {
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
        if (personAId === personBId) return
        const exists = data.partnerLinks.some(
          (link) =>
            (link.personAId === personAId && link.personBId === personBId) ||
            (link.personAId === personBId && link.personBId === personAId),
        )
        if (exists) return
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
        if (personAId === personBId) return
        const exists = data.siblingLinks.some(
          (link) =>
            (link.personAId === personAId && link.personBId === personBId) ||
            (link.personAId === personBId && link.personBId === personAId),
        )
        if (exists) return
        await persist({
          ...data,
          siblingLinks: [...data.siblingLinks, { id: createId(), personAId, personBId }],
        })
      },
      async addPhoto(photo) {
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
      async deletePerson(id) {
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
        })
      },
      async deletePhoto(id) {
        await persist({
          ...data,
          photos: data.photos.filter((photo) => photo.id !== id),
          stories: data.stories.map((story) =>
            story.photoId === id ? { ...story, photoId: null } : story,
          ),
        })
      },
      async deleteStory(id) {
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

export function useFamily() {
  const value = useContext(FamilyContext)
  if (!value) throw new Error('useFamily must be used within FamilyProvider')
  return value
}
