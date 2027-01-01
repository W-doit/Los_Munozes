export type ParentKind = 'biological' | 'adoptive' | 'step'
export type PartnerStatus = 'married' | 'partner' | 'divorced' | 'separated'

export interface Person {
  id: string
  firstName: string
  lastName: string
  birthDate: string
  deathDate: string
  avatarUrl: string
  notes: string
  birthPlace: string
  birthLat: number | null
  birthLng: number | null
  currentPlace: string
  currentLat: number | null
  currentLng: number | null
  createdAt: string
  updatedAt: string
}

export interface ParentLink {
  id: string
  parentId: string
  childId: string
  kind: ParentKind
}

export interface PartnerLink {
  id: string
  personAId: string
  personBId: string
  status: PartnerStatus
  startDate: string
  endDate: string
}

export interface SiblingLink {
  id: string
  personAId: string
  personBId: string
}

export interface Photo {
  id: string
  personId: string
  personIds: string[]
  url: string
  caption: string
  notes: string
  sharedWith: string[]
  createdAt: string
}

export interface Story {
  id: string
  personId: string
  personIds: string[]
  title: string
  body: string
  photoId: string | null
  sharedWith: string[]
  createdAt: string
}

export interface NodePosition {
  x: number
  y: number
}

export interface FamilyData {
  people: Person[]
  parentLinks: ParentLink[]
  partnerLinks: PartnerLink[]
  siblingLinks: SiblingLink[]
  photos: Photo[]
  stories: Story[]
  nodePositions?: Record<string, NodePosition>
}

export const emptyFamily = (): FamilyData => ({
  people: [],
  parentLinks: [],
  partnerLinks: [],
  siblingLinks: [],
  photos: [],
  stories: [],
  nodePositions: {},
})
