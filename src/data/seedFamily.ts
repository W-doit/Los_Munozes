import type { FamilyData, ParentLink, PartnerLink, Person } from '../types'

const stamp = '2026-12-26T12:00:00.000Z'

function person(
  id: string,
  firstName: string,
  lastName: string,
  extras: Partial<Person> = {},
): Person {
  return {
    id,
    firstName,
    lastName,
    birthDate: '',
    deathDate: '',
    avatarUrl: '',
    notes: '',
    birthPlace: '',
    birthLat: null,
    birthLng: null,
    currentPlace: '',
    currentLat: null,
    currentLng: null,
    createdAt: stamp,
    updatedAt: stamp,
    ...extras,
  }
}

function parents(
  childId: string,
  parentIds: string[],
  prefix: string,
  kind: ParentLink['kind'] = 'biological',
): ParentLink[] {
  return parentIds.map((parentId, index) => ({
    id: `${prefix}-${index + 1}`,
    parentId,
    childId,
    kind,
  }))
}

function partners(id: string, personAId: string, personBId: string): PartnerLink {
  return {
    id,
    personAId,
    personBId,
    status: 'married',
    startDate: '',
    endDate: '',
  }
}

export function seedFamily(): FamilyData {
  const people: Person[] = [
    person('delfin-lopez', 'Delfín', 'López Y Negrón'),
    person('magdalena-carrion', 'Magdalena', 'Carrión Gusman'),
    person('juan-lopez', 'Juan A.', 'López Carrión', {
      notes: 'En el árbol original aparece como Juan A. L.C.',
    }),
    person('maria-pilar-camacho', 'María Pilar', 'Camacho Vinadell'),
    person('eduardo-rius-fortuny', 'Eduardo', 'Rius Fortuny'),
    person('pilar-gurguilo', 'Pilar', 'Gurguilo Gracia'),
    person('jose-munoz', 'Jose', 'Muñoz Ramos'),
    person('maria-del-pilar-lopez', 'María del Pilar', 'López Camacho'),
    person('eduardo-rius-gargallo', 'Eduardo', 'Rius Gargallo'),
    person('manuel-rius', 'Manuel', 'Rius Gargallo'),
    person('maria-t-munoz', 'María T.', 'Muñoz López', {
      notes: 'En el árbol original aparece como María T. M.L.',
      birthPlace: 'Lubrín, Almería, España',
      currentPlace: 'Málaga, España',
    }),
    person('santi-castane', 'Santi', 'Castañe'),
    person('shabani-hussein', 'Shabani', 'Hussein Swalehe', {
      birthDate: '1986-06-16',
      birthPlace: 'Musoma, Tanzania',
      currentPlace: 'Dar es Salaam, Tanzania',
    }),
    person('pilar-rius', 'Pilar', 'Rius Muñoz', {
      avatarUrl: '/pilar-rius.jpg',
      birthPlace: 'Barcelona, España',
      currentPlace: 'Málaga, España',
    }),
    person('eloi-rius', 'Eloi', 'Rius Muñoz'),
    person('radha-castane', 'Radha', 'Castañe', {
      birthPlace: 'Mumbai, India',
      currentPlace: 'Málaga, España',
    }),
    person('karim-shabani', 'Karim', 'Shabani Rius', {
      birthDate: '2013-04-17',
      birthPlace: 'Dar es Salaam, Tanzania',
      currentPlace: 'Málaga, España',
    }),
    person('maria-dolores-munoz', 'María Dolores', 'Muñoz López', {
      birthPlace: 'Lubrín, Almería, España',
      currentPlace: 'Sevilla, España',
    }),
    person('pepe-ramos', 'Pepe', 'Ramos'),
    person('barbara-ramos', 'Barbara', 'Ramos Muñoz', {
      birthPlace: 'Cabra, Córdoba, España',
      currentPlace: 'Bruselas, Bélgica',
    }),
    person('toni-ramos', 'Toni', 'Ramos Muñoz', {
      birthPlace: 'Cabra, Córdoba, España',
      currentPlace: 'Jerez de la Frontera, España',
    }),
  ]

  return {
    people,
    parentLinks: [
      ...parents('juan-lopez', ['delfin-lopez', 'magdalena-carrion'], 'pl-juan'),
      ...parents('maria-del-pilar-lopez', ['juan-lopez', 'maria-pilar-camacho'], 'pl-mlp'),
      ...parents('eduardo-rius-gargallo', ['eduardo-rius-fortuny', 'pilar-gurguilo'], 'pl-erg'),
      ...parents('manuel-rius', ['eduardo-rius-fortuny', 'pilar-gurguilo'], 'pl-mrg'),
      ...parents('maria-t-munoz', ['jose-munoz', 'maria-del-pilar-lopez'], 'pl-mtm'),
      ...parents('pilar-rius', ['manuel-rius', 'maria-t-munoz'], 'pl-prm'),
      ...parents('eloi-rius', ['manuel-rius', 'maria-t-munoz'], 'pl-erm'),
      ...parents('radha-castane', ['maria-t-munoz', 'santi-castane'], 'pl-rc', 'adoptive'),
      ...parents('karim-shabani', ['shabani-hussein', 'pilar-rius'], 'pl-ksr'),
      ...parents('maria-dolores-munoz', ['jose-munoz', 'maria-del-pilar-lopez'], 'pl-mdm'),
      ...parents('barbara-ramos', ['maria-dolores-munoz', 'pepe-ramos'], 'pl-brm'),
      ...parents('toni-ramos', ['maria-dolores-munoz', 'pepe-ramos'], 'pl-trm'),
    ],
    partnerLinks: [
      partners('pt-lopez-carrion', 'delfin-lopez', 'magdalena-carrion'),
      partners('pt-juan-camacho', 'juan-lopez', 'maria-pilar-camacho'),
      partners('pt-rius-gurguilo', 'eduardo-rius-fortuny', 'pilar-gurguilo'),
      partners('pt-munoz-lopez', 'jose-munoz', 'maria-del-pilar-lopez'),
      partners('pt-manuel-mariat', 'manuel-rius', 'maria-t-munoz'),
      partners('pt-mariat-santi', 'maria-t-munoz', 'santi-castane'),
      partners('pt-shabani-pilar', 'shabani-hussein', 'pilar-rius'),
      partners('pt-dolores-pepe', 'maria-dolores-munoz', 'pepe-ramos'),
    ],
    siblingLinks: [],
    photos: [],
    stories: [],
  }
}
