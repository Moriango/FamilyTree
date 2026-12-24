import type { Gender, Person } from './types'

export function createPerson(partial: Partial<Person> = {}): Person {
  return {
    id: crypto.randomUUID(),
    name: '',
    bio: '',
    gender: 'unspecified',
    birthday: null,
    birthYear: null,
    deathDate: null,
    deathYear: null,
    photo: null,
    parentIds: [],
    spouseIds: [],
    isMe: false,
    ...partial,
  }
}

export function monogram(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean)
  if (!parts.length) return '?'
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase()
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase()
}

export function avatarColor(name: string): string {
  const palette = ['#3d5c4a', '#8c3a2f', '#3f5366', '#6e5428', '#4f4563', '#2f5d56']
  let hash = 0
  for (const char of name || '?') hash = (hash * 31 + char.charCodeAt(0)) >>> 0
  return palette[hash % palette.length]
}

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']
const SHORT_MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

export function sexSymbol(gender: Gender): string {
  if (gender === 'man') return '♂'
  if (gender === 'woman') return '♀'
  return ''
}

export function sexLabel(gender: Gender): string {
  if (gender === 'man') return 'Male'
  if (gender === 'woman') return 'Female'
  return ''
}

export function birthYearOf(person: Person): number | null {
  if (person.birthday) {
    const year = Number(person.birthday.slice(0, 4))
    if (Number.isFinite(year)) return year
  }
  return person.birthYear
}

function birthRank(person: Person): number {
  const match = person.birthday ? /^(\d{4})-(\d{2})-(\d{2})$/.exec(person.birthday) : null
  if (match) {
    const year = Number(match[1])
    const month = Number(match[2])
    const day = Number(match[3])
    if (year && month >= 1 && month <= 12 && day >= 1 && day <= 31) return year * 10000 + month * 100 + day
  }
  if (person.birthYear != null) return person.birthYear * 10000 + 9999
  return Number.POSITIVE_INFINITY
}

export function compareBirth(a: Person, b: Person): number {
  const left = birthRank(a)
  const right = birthRank(b)
  if (left !== right) return left - right
  return a.name.localeCompare(b.name)
}

export function cardBirthday(person: Person): string {
  return formatBirthday(person.birthday).replace(/, \d{4}$/, '')
}

export function formatBirthday(value: string | null, style: 'long' | 'short' = 'long'): string {
  if (!value) return ''
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value)
  if (!match) return ''
  const month = Number(match[2])
  const day = Number(match[3])
  const names = style === 'short' ? SHORT_MONTHS : MONTHS
  const name = names[month - 1]
  if (!name || day < 1 || day > 31) return ''
  return `${name} ${day}, ${match[1]}`
}

export function years(person: Person): string {
  const born = formatBirthday(person.birthday, 'short')
  const year = birthYearOf(person)
  if (born && person.deathYear) return `${born} – ${person.deathYear}`
  if (born) return born
  if (year && person.deathYear) return `${year}–${person.deathYear}`
  if (year) return `b. ${year}`
  if (person.deathYear) return `d. ${person.deathYear}`
  return ''
}

export function syncPeople(existing: Person[], saved: Person, created: Person[] = []): Person[] {
  const next = [...existing.filter((person) => person.id !== saved.id), ...created, saved]
  return next.map((person) => {
    if (saved.isMe && person.id !== saved.id) return { ...person, isMe: false }
    if (person.id === saved.id) return saved
    const shouldSpouse = saved.spouseIds.includes(person.id)
    const hasSpouse = person.spouseIds.includes(saved.id)
    let spouseIds = person.spouseIds
    if (shouldSpouse && !hasSpouse) spouseIds = [...spouseIds, saved.id]
    if (!shouldSpouse && hasSpouse) spouseIds = spouseIds.filter((id) => id !== saved.id)
    return spouseIds === person.spouseIds ? person : { ...person, spouseIds }
  })
}

export function syncChildren(people: Person[], parentId: string, childIds: string[]): Person[] {
  const wanted = new Set(childIds)
  return people.map((person) => {
    if (person.id === parentId) return person
    const has = person.parentIds.includes(parentId)
    const should = wanted.has(person.id)
    if (should && !has) return { ...person, parentIds: [...person.parentIds, parentId] }
    if (!should && has) return { ...person, parentIds: person.parentIds.filter((id) => id !== parentId) }
    return person
  })
}

export function removePerson(people: Person[], id: string): Person[] {
  return people
    .filter((person) => person.id !== id)
    .map((person) => ({
      ...person,
      parentIds: person.parentIds.filter((parentId) => parentId !== id),
      spouseIds: person.spouseIds.filter((spouseId) => spouseId !== id),
    }))
}

export function wouldCycle(people: Person[], childId: string, parentId: string): boolean {
  const byId = new Map(people.map((person) => [person.id, person]))
  const seen = new Set<string>()
  const stack = [parentId]
  while (stack.length) {
    const current = stack.pop() ?? parentId
    if (current === childId) return true
    if (seen.has(current)) continue
    seen.add(current)
    for (const next of byId.get(current)?.parentIds ?? []) stack.push(next)
  }
  return false
}

export function resizePhoto(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const image = new Image()
    const url = URL.createObjectURL(file)
    image.onload = () => {
      const scale = Math.min(1, 640 / Math.max(image.width, image.height))
      const canvas = document.createElement('canvas')
      canvas.width = Math.max(1, Math.round(image.width * scale))
      canvas.height = Math.max(1, Math.round(image.height * scale))
      const context = canvas.getContext('2d')
      if (!context) {
        URL.revokeObjectURL(url)
        reject(new Error('Could not read that image.'))
        return
      }
      context.drawImage(image, 0, 0, canvas.width, canvas.height)
      URL.revokeObjectURL(url)
      resolve(canvas.toDataURL('image/jpeg', 0.82))
    }
    image.onerror = () => {
      URL.revokeObjectURL(url)
      reject(new Error('Could not read that image.'))
    }
    image.src = url
  })
}
