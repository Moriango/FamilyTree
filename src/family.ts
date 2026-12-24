import { relationTerm } from './kinship'
import { compareBirth } from './people'
import type { Gender, Person } from './types'

export interface FamilyMember {
  id: string
  marriedIn: boolean
}

export interface FamilyGroup {
  id: string
  lastName: string
  title: string
  headId: string
  founderIds: string[]
  members: FamilyMember[]
}

export interface CirclePerson {
  id: string
  label: string
  marriedIn: boolean
  children: CirclePerson[]
}

export interface PersonCircle {
  spouses: { id: string; label: string }[]
  elders: CirclePerson[]
  siblings: CirclePerson[]
  descendants: CirclePerson[]
}

const SUFFIXES = new Set(['jr', 'sr', 'ii', 'iii', 'iv', 'v', 'vi'])

export function lastNameOf(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean)
  while (parts.length > 1 && isSuffix(parts[parts.length - 1])) parts.pop()
  return cleanToken(parts[parts.length - 1] ?? '')
}

export function exportFilename(people: Person[]): string {
  const me = people.find((person) => person.isMe)
  const raw = me ? lastNameOf(me.name) : mostCommonLastName(people)
  const safe = sanitizeFilename(raw)
  return safe ? `${safe} family tree.json` : 'family tree.json'
}

export function familiesOf(people: Person[], personId: string | null): FamilyGroup[] {
  const groups = familyGroups(people)
  if (!personId) return groups
  return groups.filter((group) => group.members.some((member) => member.id === personId))
}

export function familyBranch(group: FamilyGroup, people: Person[], focusId: string | null = null): CirclePerson[] {
  const byId = index(people)
  const memberIds = new Set(group.members.map((member) => member.id))
  const married = new Set(group.members.filter((member) => member.marriedIn).map((member) => member.id))
  const placed = new Set<string>()

  const parentInGroup = (person: Person): string | null => {
    const parents = person.parentIds
      .map((id) => byId.get(id))
      .filter((parent): parent is Person => Boolean(parent && memberIds.has(parent.id)))
    const bloodParents = parents.filter((parent) => !married.has(parent.id))
    const choices = (bloodParents.length ? bloodParents : parents).sort(compareBirth)
    return choices[0]?.id ?? null
  }

  const branch = (person: Person): CirclePerson => {
    placed.add(person.id)
    const children = people
      .filter((child) => memberIds.has(child.id) && !placed.has(child.id) && parentInGroup(child) === person.id)
      .sort(compareBirth)
      .map(branch)
    return {
      id: person.id,
      label: focusId && person.id !== focusId ? relationTerm(people, focusId, person.id) : '',
      marriedIn: married.has(person.id),
      children,
    }
  }

  const roots = people.filter((person) => memberIds.has(person.id) && !parentInGroup(person)).sort(compareBirth).map(branch)
  const missing = people.filter((person) => memberIds.has(person.id) && !placed.has(person.id)).sort(compareBirth).map(branch)
  return [...roots, ...missing]
}

export function familyGroups(people: Person[]): FamilyGroup[] {
  const byId = index(people)
  const roots = people.filter((person) => isParentless(person, byId))
  const rootIds = new Set(roots.map((person) => person.id))
  const founders = roots.filter((person) => !marriedIntoRecordedName(person, rootIds, byId, people))
  const sets = mergeFounders(founders, people)
  const built = sets.map((set) => buildGroup(set, people, byId))
  const kept = built.filter((group) => !coveredByMarriage(group, built, byId, people))
  const counts = new Map<string, number>()
  for (const group of kept) counts.set(group.title, (counts.get(group.title) ?? 0) + 1)
  return kept
    .map((group) => {
      const head = byId.get(group.headId)
      const duplicate = (counts.get(group.title) ?? 0) > 1
      return duplicate && head ? { ...group, title: `${group.title} (${head.name})` } : group
    })
    .sort((a, b) => compareBirth(byId.get(a.headId) ?? people[0], byId.get(b.headId) ?? people[0]))
}

export function personCircle(people: Person[], focusId: string): PersonCircle {
  const byId = index(people)
  const focus = byId.get(focusId)
  if (!focus) return { spouses: [], elders: [], siblings: [], descendants: [] }

  const ancestors = ancestorDistances(focusId, byId)
  const ancestorIds = new Set([...ancestors.keys()].filter((id) => id !== focusId))
  const descendants = descendantDistances(focusId, people)
  const seenElders = new Set<string>([focusId])
  const elders = parentPeople(focus, byId)
    .sort(compareBirth)
    .map((parent) => elderBranch(parent, focus, 1, ancestors, byId, people, seenElders))
    .filter((node): node is CirclePerson => Boolean(node))

  const seenSiblings = new Set<string>([focusId, ...ancestorIds, ...descendants.keys()])
  const siblings = siblingPeople(focus, people, byId)
    .filter((person) => !seenSiblings.has(person.id))
    .sort(compareBirth)
    .map((sibling) => siblingBranch(sibling, focus, people, byId, descendants, seenSiblings))

  const seenDown = new Set<string>([focusId])
  const descendantNodes = childPeople(focusId, people)
    .filter((child) => descendants.has(child.id))
    .sort(compareBirth)
    .map((child) => descendantBranch(child, 1, focusId, people, byId, descendants, ancestorIds, seenDown))
    .filter((node): node is CirclePerson => Boolean(node))

  return {
    spouses: spousePeople(focus, byId, people)
      .filter((person) => person.id !== focusId)
      .sort(compareBirth)
      .map((person) => ({ id: person.id, label: spouseWord(person.gender) })),
    elders,
    siblings,
    descendants: descendantNodes,
  }
}

export function normalizeFamilyPhotos(value: unknown): Record<string, string> {
  if (!value || typeof value !== 'object') return {}
  const photos: Record<string, string> = {}
  for (const [key, photo] of Object.entries(value)) {
    if (key && typeof photo === 'string' && photo.trim()) photos[key] = photo
  }
  return photos
}

export function migrateFamilyPhotos(people: Person[], photos: Record<string, string>): Record<string, string> {
  const groups = familyGroups(people)
  const heads = new Map(groups.map((group) => [group.id, group]))
  const byId = index(people)
  const next: Record<string, string> = {}

  for (const group of groups) {
    if (photos[group.id]) next[group.id] = photos[group.id]
  }

  for (const [id, photo] of Object.entries(photos)) {
    if (heads.has(id) || !byId.has(id)) continue
    const headId = nearestSameNameHead(id, byId, heads)
    if (headId && !next[headId]) next[headId] = photo
  }

  return next
}

function nearestSameNameHead(id: string, byId: Map<string, Person>, heads: Map<string, FamilyGroup>): string | null {
  const lastName = lastNameOf(byId.get(id)?.name ?? '')
  const seen = new Set<string>()
  let layer = [id]
  while (layer.length) {
    const next: string[] = []
    for (const current of layer) {
      if (seen.has(current)) continue
      seen.add(current)
      const head = heads.get(current)
      if (head && sameLastName(head.lastName, lastName)) return current
      for (const parentId of byId.get(current)?.parentIds ?? []) {
        if (byId.has(parentId)) next.push(parentId)
      }
    }
    layer = next
  }
  return null
}

function buildGroup(founders: Person[], people: Person[], byId: Map<string, Person>): FamilyGroup {
  const head = founders.reduce((oldest, person) => (compareBirth(person, oldest) < 0 ? person : oldest))
  const lastName = lastNameOf(head.name)
  const founderIds = founders.map((person) => person.id)
  const blood = bloodOf(founderIds, people)
  const members: FamilyMember[] = []
  for (const person of people) {
    if (blood.has(person.id)) members.push({ id: person.id, marriedIn: false })
  }
  const bloodIds = new Set(members.map((member) => member.id))
  for (const person of people) {
    if (bloodIds.has(person.id)) continue
    if (spousePeople(person, byId, people).some((spouse) => bloodIds.has(spouse.id))) {
      members.push({ id: person.id, marriedIn: true })
    }
  }
  members.sort((a, b) => {
    if (a.marriedIn !== b.marriedIn) return a.marriedIn ? 1 : -1
    return compareBirth(byId.get(a.id) ?? head, byId.get(b.id) ?? head)
  })
  return {
    id: head.id,
    lastName,
    title: lastName ? `${lastName} family` : `${head.name} family`,
    headId: head.id,
    founderIds,
    members,
  }
}

function coveredByMarriage(group: FamilyGroup, groups: FamilyGroup[], byId: Map<string, Person>, people: Person[]): boolean {
  if (group.founderIds.length !== 1) return false
  const founder = byId.get(group.founderIds[0])
  if (!founder) return false
  const descendants = bloodOf(group.founderIds, people)
  descendants.delete(founder.id)
  for (const other of groups) {
    if (other.id === group.id || !sameLastName(other.lastName, group.lastName)) continue
    const otherBlood = new Set(other.members.filter((member) => !member.marriedIn).map((member) => member.id))
    const covered = [...descendants].every((id) => otherBlood.has(id))
    if (!covered) continue
    if (spousePeople(founder, byId, people).some((spouse) => otherBlood.has(spouse.id))) return true
  }
  return false
}

function mergeFounders(founders: Person[], people: Person[]): Person[][] {
  const parent = new Map(founders.map((person) => [person.id, person.id]))
  const find = (id: string): string => {
    const next = parent.get(id) ?? id
    if (next === id) return id
    const root = find(next)
    parent.set(id, root)
    return root
  }
  const union = (a: string, b: string) => {
    const left = find(a)
    const right = find(b)
    if (left !== right) parent.set(right, left)
  }
  for (let i = 0; i < founders.length; i += 1) {
    for (let j = i + 1; j < founders.length; j += 1) {
      const a = founders[i]
      const b = founders[j]
      if (!sameLastName(lastNameOf(a.name), lastNameOf(b.name))) continue
      if (areSpouses(a, b) || shareChild(a, b, people)) union(a.id, b.id)
    }
  }
  const sets = new Map<string, Person[]>()
  for (const founder of founders) {
    const key = find(founder.id)
    const list = sets.get(key) ?? []
    list.push(founder)
    sets.set(key, list)
  }
  return [...sets.values()]
}

function marriedIntoRecordedName(person: Person, rootIds: Set<string>, byId: Map<string, Person>, people: Person[]): boolean {
  const lastName = lastNameOf(person.name)
  if (!lastName) return false
  const same = spousePeople(person, byId, people).filter((spouse) => sameLastName(lastNameOf(spouse.name), lastName))
  if (!same.length) return false
  return same.every((spouse) => !rootIds.has(spouse.id))
}

function bloodOf(founderIds: string[], people: Person[]): Set<string> {
  const blood = new Set(founderIds)
  let grew = true
  while (grew) {
    grew = false
    for (const person of people) {
      if (blood.has(person.id)) continue
      if (person.parentIds.some((id) => blood.has(id))) {
        blood.add(person.id)
        grew = true
      }
    }
  }
  return blood
}

function elderBranch(
  person: Person,
  focus: Person,
  generation: number,
  ancestors: Map<string, number>,
  byId: Map<string, Person>,
  people: Person[],
  seen: Set<string>,
): CirclePerson | null {
  if (seen.has(person.id)) return null
  seen.add(person.id)
  const ancestorIds = new Set([...ancestors.keys()].filter((id) => id !== focus.id))
  const spouses = spousePeople(person, byId, people)
    .filter((spouse) => spouse.id !== focus.id && !ancestorIds.has(spouse.id) && !seen.has(spouse.id))
    .sort(compareBirth)
    .map((spouse) => {
      seen.add(spouse.id)
      return leaf(spouse.id, elderSpouseWord(generation, spouse.gender), true)
    })
  const aunts = siblingPeople(person, people, byId)
    .filter((sibling) => sibling.id !== focus.id && !ancestorIds.has(sibling.id) && !seen.has(sibling.id))
    .sort(compareBirth)
    .map((sibling) => auntBranch(sibling, person, generation - 1, byId, people, seen))
  const parents = parentPeople(person, byId)
    .sort(compareBirth)
    .map((parent) => elderBranch(parent, focus, generation + 1, ancestors, byId, people, seen))
    .filter((node): node is CirclePerson => Boolean(node))
  return {
    id: person.id,
    label: ancestorWord(generation, person.gender),
    marriedIn: false,
    children: [...spouses, ...aunts, ...parents],
  }
}

function auntBranch(
  person: Person,
  ancestor: Person,
  greatCount: number,
  byId: Map<string, Person>,
  people: Person[],
  seen: Set<string>,
): CirclePerson {
  seen.add(person.id)
  const half = isHalfSibling(ancestor, person)
  const spouses = spousePeople(person, byId, people)
    .filter((spouse) => !seen.has(spouse.id))
    .sort(compareBirth)
    .map((spouse) => {
      seen.add(spouse.id)
      return leaf(spouse.id, `${auntWord(greatCount, false, spouse.gender)} by marriage`, true)
    })
  return {
    id: person.id,
    label: auntWord(greatCount, half, person.gender),
    marriedIn: false,
    children: spouses,
  }
}

function siblingBranch(
  person: Person,
  focus: Person,
  people: Person[],
  byId: Map<string, Person>,
  descendants: Map<string, number>,
  seen: Set<string>,
): CirclePerson {
  seen.add(person.id)
  const spouses = spousePeople(person, byId, people)
    .filter((spouse) => spouse.id !== focus.id && !descendants.has(spouse.id) && !seen.has(spouse.id))
    .sort(compareBirth)
    .map((spouse) => {
      seen.add(spouse.id)
      return leaf(spouse.id, inLawWord(spouse.gender), true)
    })
  const nieces = childPeople(person.id, people)
    .filter((child) => child.id !== focus.id && !descendants.has(child.id) && !seen.has(child.id))
    .sort(compareBirth)
    .map((child) => {
      seen.add(child.id)
      const partners = spousePeople(child, byId, people)
        .filter((spouse) => !seen.has(spouse.id) && !descendants.has(spouse.id))
        .sort(compareBirth)
        .map((spouse) => {
          seen.add(spouse.id)
          return leaf(spouse.id, spouseWord(spouse.gender), true)
        })
      return {
        id: child.id,
        label: nieceWord(child.gender),
        marriedIn: false,
        children: partners,
      }
    })
  return {
    id: person.id,
    label: siblingWord(focus, person),
    marriedIn: false,
    children: [...spouses, ...nieces],
  }
}

function descendantBranch(
  person: Person,
  generation: number,
  focusId: string,
  people: Person[],
  byId: Map<string, Person>,
  descendants: Map<string, number>,
  ancestorIds: Set<string>,
  seen: Set<string>,
): CirclePerson | null {
  if (seen.has(person.id)) return null
  seen.add(person.id)
  const spouses = spousePeople(person, byId, people)
    .filter((spouse) => spouse.id !== focusId && !descendants.has(spouse.id) && !ancestorIds.has(spouse.id) && !seen.has(spouse.id))
    .sort(compareBirth)
    .map((spouse) => {
      seen.add(spouse.id)
      return leaf(spouse.id, descendantSpouseWord(generation, spouse.gender), true)
    })
  const children = childPeople(person.id, people)
    .filter((child) => descendants.has(child.id))
    .sort(compareBirth)
    .map((child) => descendantBranch(child, generation + 1, focusId, people, byId, descendants, ancestorIds, seen))
    .filter((node): node is CirclePerson => Boolean(node))
  return {
    id: person.id,
    label: descendantWord(generation, person.gender),
    marriedIn: false,
    children: [...spouses, ...children],
  }
}

function leaf(id: string, label: string, marriedIn: boolean): CirclePerson {
  return { id, label, marriedIn, children: [] }
}

function index(people: Person[]): Map<string, Person> {
  return new Map(people.map((person) => [person.id, person]))
}

function isParentless(person: Person, byId: Map<string, Person>): boolean {
  return person.parentIds.every((id) => !byId.has(id))
}

function areSpouses(a: Person, b: Person): boolean {
  return a.spouseIds.includes(b.id) || b.spouseIds.includes(a.id)
}

function shareChild(a: Person, b: Person, people: Person[]): boolean {
  return people.some((person) => person.parentIds.includes(a.id) && person.parentIds.includes(b.id))
}

function parentPeople(person: Person, byId: Map<string, Person>): Person[] {
  return person.parentIds.map((id) => byId.get(id)).filter((parent): parent is Person => Boolean(parent))
}

function childPeople(id: string, people: Person[]): Person[] {
  return people.filter((person) => person.parentIds.includes(id))
}

function spousePeople(person: Person, byId: Map<string, Person>, people: Person[]): Person[] {
  const ids = new Set(person.spouseIds.filter((id) => byId.has(id) && id !== person.id))
  for (const other of people) {
    if (other.id !== person.id && other.spouseIds.includes(person.id)) ids.add(other.id)
  }
  return [...ids].map((id) => byId.get(id)).filter((spouse): spouse is Person => Boolean(spouse))
}

function siblingPeople(person: Person, people: Person[], byId: Map<string, Person>): Person[] {
  const parents = new Set(person.parentIds.filter((id) => byId.has(id)))
  if (!parents.size) return []
  return people.filter((other) => other.id !== person.id && other.parentIds.some((id) => parents.has(id)))
}

function ancestorDistances(id: string, byId: Map<string, Person>): Map<string, number> {
  const dist = new Map<string, number>([[id, 0]])
  const queue = [id]
  while (queue.length) {
    const current = queue.shift() ?? id
    const next = (dist.get(current) ?? 0) + 1
    for (const parentId of byId.get(current)?.parentIds ?? []) {
      if (!byId.has(parentId) || dist.has(parentId)) continue
      dist.set(parentId, next)
      queue.push(parentId)
    }
  }
  return dist
}

function descendantDistances(id: string, people: Person[]): Map<string, number> {
  const dist = new Map<string, number>()
  const seen = new Set<string>([id])
  const queue = [id]
  while (queue.length) {
    const current = queue.shift() ?? id
    const generation = current === id ? 0 : dist.get(current) ?? 0
    for (const child of people) {
      if (!child.parentIds.includes(current) || seen.has(child.id)) continue
      seen.add(child.id)
      dist.set(child.id, generation + 1)
      queue.push(child.id)
    }
  }
  return dist
}

function isHalfSibling(a: Person, b: Person): boolean {
  const shared = a.parentIds.filter((id) => b.parentIds.includes(id))
  if (shared.length !== 1) return false
  return a.parentIds.length > 1 || b.parentIds.length > 1
}

function sameLastName(a: string, b: string): boolean {
  return a.localeCompare(b, undefined, { sensitivity: 'accent' }) === 0
}

function mostCommonLastName(people: Person[]): string {
  const counts = new Map<string, { name: string; count: number }>()
  for (const person of people) {
    const name = lastNameOf(person.name)
    if (!name) continue
    const key = name.toLocaleLowerCase()
    const current = counts.get(key)
    if (current) current.count += 1
    else counts.set(key, { name, count: 1 })
  }
  return [...counts.values()].sort((a, b) => b.count - a.count || a.name.localeCompare(b.name))[0]?.name ?? ''
}

function sanitizeFilename(value: string): string {
  return value.replace(/[<>:"/\\|?*\u0000-\u001f]/g, '').replace(/[. ]+$/g, '').trim()
}

function isSuffix(token: string): boolean {
  return SUFFIXES.has(token.toLocaleLowerCase().replace(/[.,]/g, ''))
}

function cleanToken(token: string): string {
  return token.replace(/^[,.'’-]+|[,.'’-]+$/g, '')
}

function ancestorWord(generations: number, gender: Gender): string {
  if (generations === 1) return genderWord(gender, 'mother', 'father', 'parent')
  return `${greatPrefix(generations - 2)}${genderWord(gender, 'grandmother', 'grandfather', 'grandparent')}`
}

function descendantWord(generations: number, gender: Gender): string {
  if (generations === 1) return genderWord(gender, 'daughter', 'son', 'child')
  return `${greatPrefix(generations - 2)}${genderWord(gender, 'granddaughter', 'grandson', 'grandchild')}`
}

function auntWord(greatCount: number, half: boolean, gender: Gender): string {
  return `${greatPrefix(greatCount)}${half ? 'half-' : ''}${genderWord(gender, 'aunt', 'uncle', "parent's sibling")}`
}

function elderSpouseWord(generation: number, gender: Gender): string {
  if (generation === 1) return genderWord(gender, 'stepmother', 'stepfather', 'step-parent')
  return `${greatPrefix(generation - 2)}${genderWord(gender, 'grandmother', 'grandfather', 'grandparent')} by marriage`
}

function siblingWord(focus: Person, sibling: Person): string {
  const half = isHalfSibling(focus, sibling)
  if (half) return genderWord(sibling.gender, 'half-sister', 'half-brother', 'half-sibling')
  return genderWord(sibling.gender, 'sister', 'brother', 'sibling')
}

function nieceWord(gender: Gender): string {
  return genderWord(gender, 'niece', 'nephew', "sibling's child")
}

function inLawWord(gender: Gender): string {
  return genderWord(gender, 'sister-in-law', 'brother-in-law', 'sibling-in-law')
}

function spouseWord(gender: Gender): string {
  return genderWord(gender, 'wife', 'husband', 'spouse')
}

function descendantSpouseWord(generation: number, gender: Gender): string {
  if (generation === 1) return genderWord(gender, 'daughter-in-law', 'son-in-law', 'child-in-law')
  return spouseWord(gender)
}

function greatPrefix(count: number): string {
  if (count <= 0) return ''
  return 'great-'.repeat(count)
}

function genderWord(gender: Gender, woman: string, man: string, neutral: string): string {
  if (gender === 'woman') return woman
  if (gender === 'man') return man
  return neutral
}
