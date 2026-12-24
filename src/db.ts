import type { Gender, Person } from './types'

const DB_NAME = 'kin-family-tree'
const DB_VERSION = 1
const PEOPLE = 'people'
const META = 'meta'

interface MetaRow {
  key: string
  value: string
}

let memoryPeople: Person[] | null = null
let memorySeeded = false
let useMemory = false

export async function loadState(): Promise<{ people: Person[]; seeded: boolean }> {
  if (useMemory || !canUseDb()) {
    useMemory = true
    return { people: memoryPeople ?? [], seeded: memorySeeded }
  }
  try {
    const db = await openDb()
    const people = await readPeople(db)
    const seeded = await readSeeded(db)
    return { people, seeded }
  } catch {
    useMemory = true
    return { people: memoryPeople ?? [], seeded: memorySeeded }
  }
}

export async function saveState(people: Person[], seeded = true): Promise<void> {
  if (useMemory || !canUseDb()) {
    useMemory = true
    memoryPeople = people
    memorySeeded = seeded
    return
  }
  try {
    const db = await openDb()
    await writeAll(db, people, seeded)
  } catch {
    useMemory = true
    memoryPeople = people
    memorySeeded = seeded
  }
}

export function storageIsLocalOnly(): boolean {
  return useMemory
}

function canUseDb(): boolean {
  return typeof indexedDB !== 'undefined'
}

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION)
    request.onupgradeneeded = () => {
      const db = request.result
      if (!db.objectStoreNames.contains(PEOPLE)) db.createObjectStore(PEOPLE, { keyPath: 'id' })
      if (!db.objectStoreNames.contains(META)) db.createObjectStore(META, { keyPath: 'key' })
    }
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error)
  })
}

function readPeople(db: IDBDatabase): Promise<Person[]> {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(PEOPLE, 'readonly')
    const request = tx.objectStore(PEOPLE).getAll()
    request.onsuccess = () => resolve((request.result as Person[]).map(normalize))
    request.onerror = () => reject(request.error)
  })
}

function readSeeded(db: IDBDatabase): Promise<boolean> {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(META, 'readonly')
    const request = tx.objectStore(META).get('seeded')
    request.onsuccess = () => resolve(Boolean((request.result as MetaRow | undefined)?.value))
    request.onerror = () => reject(request.error)
  })
}

function writeAll(db: IDBDatabase, people: Person[], seeded: boolean): Promise<void> {
  return new Promise((resolve, reject) => {
    const tx = db.transaction([PEOPLE, META], 'readwrite')
    tx.oncomplete = () => resolve()
    tx.onerror = () => reject(tx.error)
    const peopleStore = tx.objectStore(PEOPLE)
    peopleStore.clear()
    for (const person of people) peopleStore.put(person)
    tx.objectStore(META).put({ key: 'seeded', value: seeded ? 'yes' : '' } satisfies MetaRow)
  })
}

export function normalize(value: Partial<Person>): Person {
  const gender = value.gender === 'woman' || value.gender === 'man' ? value.gender : 'unspecified'
  const birthday = dateOrNull(value.birthday)
  const birthdayYear = birthday ? Number(birthday.slice(0, 4)) : null
  const deathDate = dateOrNull(value.deathDate)
  const deathDateYear = deathDate ? Number(deathDate.slice(0, 4)) : null
  return {
    id: value.id || crypto.randomUUID(),
    name: value.name?.trim() || 'Unnamed',
    bio: value.bio ?? '',
    gender: gender as Gender,
    birthday,
    birthYear: birthdayYear ?? numberOrNull(value.birthYear),
    deathDate,
    deathYear: deathDateYear ?? numberOrNull(value.deathYear),
    photo: value.photo || null,
    parentIds: arrayOfIds(value.parentIds),
    spouseIds: arrayOfIds(value.spouseIds),
    isMe: Boolean(value.isMe),
  }
}

function dateOrNull(value: unknown): string | null {
  return typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) ? value : null
}

function numberOrNull(value: unknown): number | null {
  if (typeof value !== 'number' || !Number.isFinite(value)) return null
  return value
}

function arrayOfIds(value: unknown): string[] {
  if (!Array.isArray(value)) return []
  return value.filter((item): item is string => typeof item === 'string')
}
