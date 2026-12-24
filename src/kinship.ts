import type { Connection, Gender, Hop, Person, Step } from './types'

interface Edge {
  toId: string
  step: Step
}

export function findPath(people: Person[], fromId: string, toId: string): Hop[] | null {
  if (fromId === toId) return []
  const known = new Set(people.map((person) => person.id))
  if (!known.has(fromId) || !known.has(toId)) return null

  const adj = adjacency(people)
  const queue: Hop[][] = [[]]
  const visited = new Set<string>([fromId])

  while (queue.length) {
    const hops = queue.shift() ?? []
    const currentId = hops.length ? hops[hops.length - 1].toId : fromId
    const edges = [...(adj.get(currentId) ?? [])].sort((a, b) => spouseRank(a.step) - spouseRank(b.step))

    for (const edge of edges) {
      if (visited.has(edge.toId)) continue
      const next = [...hops, { fromId: currentId, toId: edge.toId, step: edge.step }]
      if (edge.toId === toId) return next
      visited.add(edge.toId)
      queue.push(next)
    }
  }

  return null
}

export function describeConnection(people: Person[], fromId: string, toId: string): Connection {
  const byId = new Map(people.map((person) => [person.id, person]))
  const from = byId.get(fromId)
  const to = byId.get(toId)

  if (!from || !to) {
    return empty('Choose two people in the tree.')
  }
  if (fromId === toId) {
    return { ...empty('Select a second person to see the connection.'), pathIds: [fromId] }
  }

  const hops = findPath(people, fromId, toId)
  if (!hops) {
    return {
      title: `No relationship is recorded between ${from.name} and ${to.name}.`,
      detail: 'Add the missing parent or spouse link, then try again.',
      chain: '',
      steps: [],
      pathIds: [fromId, toId],
    }
  }

  const phrase = possessiveChain(byId, hops)
  const compressed = compress(byId, fromId, toId, hops)
  const term = compressed ?? phrase
  const owner = from.isMe ? 'your' : possessive(from.name)

  return {
    title: `${to.name} is ${owner} ${term}.`,
    detail: compressed && compressed !== phrase ? capitalize(phrase) : '',
    chain: [from.name, ...hops.map((hop) => byId.get(hop.toId)?.name ?? 'Unknown')].join(' → '),
    steps: hops.map((hop) => stepLabel(hop.step)),
    pathIds: [fromId, ...hops.map((hop) => hop.toId)],
  }
}

export function relationTerm(people: Person[], fromId: string, toId: string): string {
  if (fromId === toId) return ''
  const byId = new Map(people.map((person) => [person.id, person]))
  if (!byId.has(fromId) || !byId.has(toId)) return ''
  const hops = findPath(people, fromId, toId)
  if (!hops) return ''
  return compress(byId, fromId, toId, hops) ?? possessiveChain(byId, hops)
}

export function stepLabel(step: Step): string {
  if (step === 'parent') return 'Parent'
  if (step === 'child') return 'Child'
  if (step === 'sibling') return 'Sibling'
  return 'Spouse'
}

function empty(title: string): Connection {
  return { title, detail: '', chain: '', steps: [], pathIds: [] }
}

function adjacency(people: Person[]): Map<string, Edge[]> {
  const known = new Set(people.map((person) => person.id))
  const map = new Map<string, Edge[]>()

  const add = (fromId: string, toId: string, step: Step) => {
    if (!known.has(fromId) || !known.has(toId) || fromId === toId) return
    const list = map.get(fromId) ?? []
    if (!list.some((edge) => edge.toId === toId && edge.step === step)) {
      list.push({ toId, step })
      map.set(fromId, list)
    }
  }

  for (const person of people) {
    for (const parentId of person.parentIds) {
      add(person.id, parentId, 'parent')
      add(parentId, person.id, 'child')
    }
    for (const spouseId of person.spouseIds) {
      add(person.id, spouseId, 'spouse')
      add(spouseId, person.id, 'spouse')
    }
  }

  for (let i = 0; i < people.length; i += 1) {
    for (let j = i + 1; j < people.length; j += 1) {
      const shared = people[i].parentIds.filter((id) => people[j].parentIds.includes(id) && known.has(id))
      if (!shared.length) continue
      add(people[i].id, people[j].id, 'sibling')
      add(people[j].id, people[i].id, 'sibling')
    }
  }

  return map
}

function spouseRank(step: Step): number {
  return step === 'spouse' ? 1 : 0
}

function compress(byId: Map<string, Person>, fromId: string, toId: string, hops: Hop[]): string | null {
  const steps = hops.map((hop) => hop.step)
  if (steps.some((step) => step === 'spouse')) return inLawTerm(byId.get(toId)?.gender ?? 'unspecified', steps)
  return bloodTerm(byId, fromId, toId)
}

function bloodTerm(byId: Map<string, Person>, fromId: string, toId: string): string | null {
  const target = byId.get(toId)
  const source = byId.get(fromId)
  if (!target || !source) return null

  const up = ancestorMap(byId, fromId)
  const down = ancestorMap(byId, toId)

  const generationsUp = up.get(toId) ?? 0
  if (generationsUp > 0) return ancestorWord(generationsUp, target.gender)

  const generationsDown = down.get(fromId) ?? 0
  if (generationsDown > 0) return descendantWord(generationsDown, target.gender)

  let best: { up: number; down: number } | null = null
  for (const [ancestorId, distance] of up) {
    if (distance === 0) continue
    const other = down.get(ancestorId)
    if (other == null || other === 0) continue
    if (!best || distance + other < best.up + best.down) best = { up: distance, down: other }
  }
  if (!best) return null
  return collateralWord(source, target, best.up, best.down)
}

function ancestorMap(byId: Map<string, Person>, id: string): Map<string, number> {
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

function collateralWord(source: Person, target: Person, up: number, down: number): string {
  if (up === 1 && down === 1) {
    const half = isHalfSibling(source, target)
    if (half) return genderWord(target.gender, 'half-sister', 'half-brother', 'half-sibling')
    return genderWord(target.gender, 'sister', 'brother', 'sibling')
  }
  if (up === 1 && down > 1) return `${greatPrefix(down - 2)}${genderWord(target.gender, 'niece', 'nephew', "sibling's child")}`
  if (down === 1 && up > 1) return `${greatPrefix(up - 2)}${genderWord(target.gender, 'aunt', 'uncle', "parent's sibling")}`
  return cousinWord(Math.min(up, down) - 1, Math.abs(up - down))
}

function inLawTerm(gender: Gender, steps: Step[]): string | null {
  const key = steps.join('>')
  if (key === 'spouse') return genderWord(gender, 'wife', 'husband', 'spouse')
  if (key === 'spouse>parent') return genderWord(gender, 'mother-in-law', 'father-in-law', 'parent-in-law')
  if (key === 'spouse>sibling' || key === 'sibling>spouse') return genderWord(gender, 'sister-in-law', 'brother-in-law', 'sibling-in-law')
  if (key === 'spouse>child') return genderWord(gender, 'stepdaughter', 'stepson', 'stepchild')
  if (key === 'parent>spouse') return genderWord(gender, 'stepmother', 'stepfather', 'step-parent')
  if (key === 'child>spouse') return genderWord(gender, 'daughter-in-law', 'son-in-law', 'child-in-law')
  if (key === 'parent>sibling>spouse') return `${genderWord(gender, 'aunt', 'uncle', "parent's sibling")} by marriage`
  return null
}

function ancestorWord(generations: number, gender: Gender): string {
  if (generations === 1) return genderWord(gender, 'mother', 'father', 'parent')
  return `${greatPrefix(generations - 2)}${genderWord(gender, 'grandmother', 'grandfather', 'grandparent')}`
}

function descendantWord(generations: number, gender: Gender): string {
  if (generations === 1) return genderWord(gender, 'daughter', 'son', 'child')
  return `${greatPrefix(generations - 2)}${genderWord(gender, 'granddaughter', 'grandson', 'grandchild')}`
}

function cousinWord(degree: number, removed: number): string {
  const name = `${ordinal(degree)} cousin`
  if (removed === 0) return name
  if (removed === 1) return `${name}, once removed`
  if (removed === 2) return `${name}, twice removed`
  return `${name}, ${removed} times removed`
}

function greatPrefix(count: number): string {
  if (count <= 0) return ''
  return 'great-'.repeat(count)
}

function ordinal(degree: number): string {
  const words = ['first', 'second', 'third', 'fourth', 'fifth', 'sixth', 'seventh', 'eighth', 'ninth', 'tenth']
  return words[degree - 1] ?? `${degree}th`
}

function isHalfSibling(a: Person, b: Person): boolean {
  const shared = a.parentIds.filter((id) => b.parentIds.includes(id))
  if (shared.length !== 1) return false
  return a.parentIds.length > 1 || b.parentIds.length > 1
}

function possessiveChain(byId: Map<string, Person>, hops: Hop[]): string {
  const words = hops.map((hop) => {
    const person = byId.get(hop.toId)
    const gender = person?.gender ?? 'unspecified'
    if (hop.step === 'sibling' && person) {
      const source = byId.get(hop.fromId)
      if (source && isHalfSibling(source, person)) return genderWord(gender, 'half-sister', 'half-brother', 'half-sibling')
    }
    if (hop.step === 'parent') return genderWord(gender, 'mother', 'father', 'parent')
    if (hop.step === 'child') return genderWord(gender, 'daughter', 'son', 'child')
    if (hop.step === 'sibling') return genderWord(gender, 'sister', 'brother', 'sibling')
    return genderWord(gender, 'wife', 'husband', 'spouse')
  })
  return words.map((word, index) => (index === words.length - 1 ? word : `${word}'s`)).join(' ')
}

function genderWord(gender: Gender, woman: string, man: string, neutral: string): string {
  if (gender === 'woman') return woman
  if (gender === 'man') return man
  return neutral
}

function possessive(name: string): string {
  return `${name}'s`
}

function capitalize(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1)
}
