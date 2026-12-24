import { normalizeFamilyPhotos } from './family'
import type { Gender, Person } from './types'

const DB_NAME = 'kin-family-tree'
const DB_VERSION = 2
const PEOPLE = 'people'
const META = 'meta'
const HANDLES = 'handles'

interface MetaRow {
  key: string
  value: string
}

interface HandleRow {
  key: string
  handle: FileSystemFileHandle
  filename: string
}

export interface ExportTarget {
  handle: FileSystemFileHandle
  filename: string
}

let memoryPeople: Person[] | null = null
let memorySeeded = false
let memoryPhotos: Record<string, string> = {}
let memoryExport: ExportTarget | null = null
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

export async function loadFamilyPhotos(): Promise<Record<string, string>> {
  if (useMemory || !canUseDb()) return { ...memoryPhotos }
  try {
    const db = await openDb()
    return await readPhotos(db)
  } catch {
    return { ...memoryPhotos }
  }
}

export async function saveFamilyPhotos(photos: Record<string, string>): Promise<void> {
  memoryPhotos = photos
  if (useMemory || !canUseDb()) return
  try {
    const db = await openDb()
    await writePhotos(db, photos)
  } catch {
    // Keep the in-memory copy for this session without abandoning the tree database.
  }
}

export async function loadExportTarget(): Promise<ExportTarget | null> {
  if (useMemory || !canUseDb()) return memoryExport
  try {
    const db = await openDb()
    return await readExportTarget(db)
  } catch {
    return memoryExport
  }
}

export async function saveExportTarget(target: ExportTarget): Promise<void> {
  memoryExport = target
  if (useMemory || !canUseDb()) return
  try {
    const db = await openDb()
    await writeExportTarget(db, target)
  } catch {
    // The handle remains in memory for this session.
  }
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
      if (!db.objectStoreNames.contains(HANDLES)) db.createObjectStore(HANDLES, { keyPath: 'key' })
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

function readPhotos(db: IDBDatabase): Promise<Record<string, string>> {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(META, 'readonly')
    const request = tx.objectStore(META).get('familyPhotos')
    request.onsuccess = () => {
      const raw = (request.result as MetaRow | undefined)?.value
      if (!raw) {
        resolve({})
        return
      }
      try {
        resolve(normalizeFamilyPhotos(JSON.parse(raw)))
      } catch {
        resolve({})
      }
    }
    request.onerror = () => reject(request.error)
  })
}

function writePhotos(db: IDBDatabase, photos: Record<string, string>): Promise<void> {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(META, 'readwrite')
    tx.oncomplete = () => resolve()
    tx.onerror = () => reject(tx.error)
    tx.objectStore(META).put({ key: 'familyPhotos', value: JSON.stringify(photos) } satisfies MetaRow)
  })
}

function readExportTarget(db: IDBDatabase): Promise<ExportTarget | null> {
  return new Promise((resolve, reject) => {
    if (!db.objectStoreNames.contains(HANDLES)) {
      resolve(null)
      return
    }
    const tx = db.transaction(HANDLES, 'readonly')
    const request = tx.objectStore(HANDLES).get('export')
    request.onsuccess = () => {
      const row = request.result as HandleRow | undefined
      resolve(row?.handle && row.filename ? { handle: row.handle, filename: row.filename } : null)
    }
    request.onerror = () => reject(request.error)
  })
}

function writeExportTarget(db: IDBDatabase, target: ExportTarget): Promise<void> {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(HANDLES, 'readwrite')
    tx.oncomplete = () => resolve()
    tx.onerror = () => reject(tx.error)
    tx.objectStore(HANDLES).put({ key: 'export', handle: target.handle, filename: target.filename } satisfies HandleRow)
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
