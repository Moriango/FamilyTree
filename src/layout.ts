import { compareBirth } from './people'
import type { Person } from './types'

export const CARD_W = 168
export const CARD_H = 214
const GAP_X = 36
const GAP_Y = 128
const PAD = 56
const FAMILY_GAP = 72

const COLORS = [
  '#1D4ED8',
  '#15803D',
  '#BE185D',
  '#0F766E',
  '#6D28D9',
  '#A16207',
  '#111827',
  '#0369A1',
  '#4D7C0F',
  '#7C3AED',
]

export interface NodeBox {
  id: string
  x: number
  y: number
}

export interface Connector {
  d: string
  kind: 'spouse' | 'child'
  ids: string[]
  color: string
}

export interface TreeLayout {
  nodes: NodeBox[]
  connectors: Connector[]
  width: number
  height: number
}

interface Unit {
  ids: string[]
  parentKey: string
  width: number
}

export function layoutTree(people: Person[]): TreeLayout {
  if (!people.length) return { nodes: [], connectors: [], width: 720, height: 420 }

  const byId = new Map(people.map((person) => [person.id, person]))
  const gens = displayGenerations(people, byId)
  const maxGen = Math.max(...gens.values())
  const positions = new Map<string, { x: number; y: number }>()
  const rowY = rowOffsets(people, gens, maxGen)

  for (let gen = 0; gen <= maxGen; gen += 1) {
    const units = unitsForGeneration(people, gen, gens, byId)
    placeUnits(units, positions, rowY.get(gen) ?? PAD, byId)
  }

  shiftToPadding(positions)
  const nodes = [...positions.entries()].map(([id, box]) => ({ id, x: box.x, y: box.y }))
  const connectors = connectorsFor(people, positions)
  const maxX = Math.max(...nodes.map((node) => node.x + CARD_W), 720)
  const maxY = Math.max(...nodes.map((node) => node.y + CARD_H), 420)

  return { nodes, connectors, width: maxX + PAD, height: maxY + PAD }
}

function displayGenerations(people: Person[], byId: Map<string, Person>): Map<string, number> {
  const blood = bloodGenerations(people, byId)
  const display = new Map(blood)

  for (const person of people) {
    if (person.parentIds.length) continue
    const spouseGens = person.spouseIds
      .map((id) => byId.get(id))
      .filter((spouse): spouse is Person => Boolean(spouse?.parentIds.length))
      .map((spouse) => blood.get(spouse.id) ?? 0)
    if (spouseGens.length) display.set(person.id, Math.min(...spouseGens))
  }

  for (const person of people) {
    if (!person.parentIds.length) continue
    const olderPartner = person.spouseIds
      .map((id) => byId.get(id))
      .filter((spouse): spouse is Person => Boolean(spouse))
      .filter((spouse) => !person.parentIds.includes(spouse.id) && !spouse.parentIds.includes(person.id))
      .map((spouse) => display.get(spouse.id) ?? 0)
    if (!olderPartner.length) continue
    const partnerGen = Math.min(...olderPartner)
    if (partnerGen < (display.get(person.id) ?? 0)) display.set(person.id, partnerGen)
  }

  return display
}

function bloodGenerations(people: Person[], byId: Map<string, Person>): Map<string, number> {
  const memo = new Map<string, number>()
  const visiting = new Set<string>()

  const gen = (id: string): number => {
    if (memo.has(id)) return memo.get(id) ?? 0
    if (visiting.has(id)) return 0
    visiting.add(id)
    const parentGens = (byId.get(id)?.parentIds ?? []).filter((parentId) => byId.has(parentId)).map(gen)
    visiting.delete(id)
    const value = parentGens.length ? 1 + Math.max(...parentGens) : 0
    memo.set(id, value)
    return value
  }

  for (const person of people) gen(person.id)
  return memo
}

function unitsForGeneration(
  people: Person[],
  gen: number,
  gens: Map<string, number>,
  byId: Map<string, Person>,
): Unit[] {
  const row = people.filter((person) => (gens.get(person.id) ?? 0) === gen)
  const consumed = new Set<string>()
  const units: Unit[] = []
  const anchors = row.filter((person) => person.parentIds.length > 0).sort(compareBirth)
  const loose = row.filter((person) => person.parentIds.length === 0).sort(compareBirth)

  for (const anchor of [...anchors, ...loose]) {
    if (consumed.has(anchor.id)) continue
    const ids = [anchor.id]
    consumed.add(anchor.id)
    const queue = [anchor.id]
    while (queue.length) {
      const current = queue.shift() ?? anchor.id
      for (const spouseId of byId.get(current)?.spouseIds ?? []) {
        const spouse = byId.get(spouseId)
        if (!spouse || consumed.has(spouse.id) || (gens.get(spouse.id) ?? 0) !== gen) continue
        ids.push(spouse.id)
        consumed.add(spouse.id)
        queue.push(spouse.id)
      }
    }
    units.push({
      ids,
      parentKey: anchor.parentIds.length ? parentKey(anchor.parentIds) : '',
      width: ids.length * CARD_W + (ids.length - 1) * GAP_X,
    })
  }

  return units
}

function placeUnits(
  units: Unit[],
  positions: Map<string, { x: number; y: number }>,
  y: number,
  byId: Map<string, Person>,
) {
  const groups = new Map<string, Unit[]>()
  for (const unit of units) {
    const key = unit.parentKey || `solo:${unit.ids[0]}`
    const list = groups.get(key) ?? []
    list.push(unit)
    groups.set(key, list)
  }

  const ordered = siblingClusters(groups, byId)
    .map((list) => ({
      key: list.map((unit) => unit.ids[0]).join(','),
      list: [...list].sort((a, b) => compareBirth(bloodOf(a, byId), bloodOf(b, byId))),
      width: 0,
      center: clusterCenter(list, positions),
    }))
    .map((group) => ({
      ...group,
      width: group.list.reduce((sum, unit) => sum + unit.width, 0) + FAMILY_GAP * Math.max(0, group.list.length - 1),
    }))
    .sort((a, b) => {
      if (a.center == null && b.center == null) return a.key.localeCompare(b.key)
      if (a.center == null) return 1
      if (b.center == null) return -1
      return a.center - b.center
    })

  let cursor = PAD
  for (const group of ordered) {
    let left = group.center == null ? cursor : group.center - group.width / 2
    if (left < cursor) left = cursor
    let x = left
    for (const unit of group.list) {
      let offset = 0
      for (const id of unit.ids) {
        positions.set(id, { x: x + offset, y })
        offset += CARD_W + GAP_X
      }
      x += unit.width + FAMILY_GAP
    }
    cursor = x
  }
}

function rowOffsets(people: Person[], gens: Map<string, number>, maxGen: number): Map<number, number> {
  const counts = new Map<number, number>()
  for (const [key, childIds] of childGroupsOf(people)) {
    const parentGen = Math.max(...key.split('|').map((id) => gens.get(id) ?? 0))
    const childGen = Math.min(...childIds.map((id) => gens.get(id) ?? parentGen))
    if (childGen <= parentGen) continue
    counts.set(parentGen, (counts.get(parentGen) ?? 0) + 1)
  }

  const rows = new Map<number, number>()
  let y = PAD
  for (let gen = 0; gen <= maxGen; gen += 1) {
    rows.set(gen, y)
    y += CARD_H + gapFor(counts.get(gen) ?? 0)
  }
  return rows
}

function gapFor(groupCount: number): number {
  return Math.max(GAP_Y, 44 + groupCount * 14 + 44)
}

function bloodOf(unit: Unit, byId: Map<string, Person>): Person {
  const members = unit.ids.map((id) => byId.get(id) ?? missing(id))
  const withParents = members.filter((person) => person.parentIds.length)
  return [...(withParents.length ? withParents : members)].sort(compareBirth)[0]
}

function siblingClusters(groups: Map<string, Unit[]>, byId: Map<string, Person>): Unit[][] {
  const keys = [...groups.keys()]
  const index = new Map(keys.map((key, position) => [key, position]))
  const parent = keys.map((_, position) => position)
  const find = (start: number): number => {
    let root = start
    while (parent[root] !== root) root = parent[root]
    let cursor = start
    while (parent[cursor] !== root) {
      const next = parent[cursor]
      parent[cursor] = root
      cursor = next
    }
    return root
  }
  const union = (leftKey: string, rightKey: string) => {
    const left = find(index.get(leftKey) ?? 0)
    const right = find(index.get(rightKey) ?? 0)
    if (left !== right) parent[right] = left
  }

  const byParent = new Map<string, string[]>()
  for (const key of keys) {
    if (key.startsWith('solo:')) continue
    const parents = new Set<string>()
    for (const unit of groups.get(key) ?? []) {
      for (const id of bloodOf(unit, byId).parentIds) parents.add(id)
    }
    for (const id of parents) {
      const list = byParent.get(id) ?? []
      list.push(key)
      byParent.set(id, list)
    }
  }
  for (const list of byParent.values()) {
    for (let item = 1; item < list.length; item += 1) union(list[0], list[item])
  }

  const clusters = new Map<number, Unit[]>()
  for (const key of keys) {
    const root = find(index.get(key) ?? 0)
    const list = clusters.get(root) ?? []
    list.push(...(groups.get(key) ?? []))
    clusters.set(root, list)
  }
  return [...clusters.values()]
}

function clusterCenter(list: Unit[], positions: Map<string, { x: number; y: number }>): number | null {
  const centers = [...new Set(list.map((unit) => unit.parentKey).filter(Boolean))]
    .map((key) => centerOfParents(key, positions))
    .filter((center): center is number => center != null)
  if (!centers.length) return null
  return average(centers)
}

function childGroupsOf(people: Person[]): Map<string, string[]> {
  const groups = new Map<string, string[]>()
  for (const person of people) {
    if (!person.parentIds.length) continue
    const key = parentKey(person.parentIds)
    const list = groups.get(key) ?? []
    list.push(person.id)
    groups.set(key, list)
  }
  return groups
}

function connectorsFor(people: Person[], positions: Map<string, { x: number; y: number }>): Connector[] {
  const byId = new Map(people.map((person) => [person.id, person]))
  const childGroups = new Map<string, string[]>()
  for (const person of people) {
    if (!person.parentIds.length || !positions.has(person.id)) continue
    const key = parentKey(person.parentIds)
    const list = childGroups.get(key) ?? []
    list.push(person.id)
    childGroups.set(key, list)
  }
  for (const [key, childIds] of childGroups) {
    childIds.sort((a, b) => compareBirth(byId.get(a) ?? missing(a), byId.get(b) ?? missing(b)))
    childGroups.set(key, childIds)
  }

  const colors = new Map<string, string>()
  ;[...childGroups.keys()].sort().forEach((key, index) => colors.set(key, COLORS[index % COLORS.length]))

  const connectors: Connector[] = []
  const seenSpouses = new Set<string>()
  for (const person of people) {
    const from = positions.get(person.id)
    if (!from) continue
    for (const spouseId of person.spouseIds) {
      const key = parentKey([person.id, spouseId])
      if (seenSpouses.has(key)) continue
      const to = positions.get(spouseId)
      if (!to) continue
      seenSpouses.add(key)
      connectors.push({
        kind: 'spouse',
        ids: [person.id, spouseId],
        color: colors.get(key) ?? '#8a6a45',
        d: spousePath(from, to),
      })
    }
  }

  const drawn = [...childGroups.entries()].flatMap(([key, childIds]) => {
    const parentIds = key.split('|').filter((id) => positions.has(id))
    const parents = parentIds.map((id) => ({ id, ...positions.get(id)! }))
    const children = childIds
      .map((id) => positions.get(id))
      .filter((box): box is { x: number; y: number } => box != null)
    if (!parents.length || !children.length) return []
    return [{ key, parentIds, childIds, parents, children }]
  })
  const lanes = laneIndex(drawn)
  const exits = exitSlots(drawn)

  for (const group of drawn) {
    connectors.push({
      kind: 'child',
      ids: [...group.parentIds, ...group.childIds],
      color: colors.get(group.key) ?? COLORS[0],
      d: childPath(group.parents, group.children, lanes.get(group.key) ?? { lane: 0, count: 1 }, exits, group.key),
    })
  }

  return connectors
}

function laneIndex(
  groups: { key: string; parents: { y: number }[]; children: { x: number; y: number }[] }[],
): Map<string, { lane: number; count: number }> {
  const bands = new Map<number, typeof groups>()
  for (const group of groups) {
    const sameRow = group.children.every((child) => group.parents.every((parent) => Math.abs(parent.y - child.y) < 24))
    const band = sameRow ? -1 : Math.round(Math.max(...group.parents.map((parent) => parent.y)))
    const list = bands.get(band) ?? []
    list.push(group)
    bands.set(band, list)
  }
  const lanes = new Map<string, { lane: number; count: number }>()
  for (const list of bands.values()) {
    list.sort((a, b) => average(a.children.map((child) => child.x)) - average(b.children.map((child) => child.x)))
    list.forEach((group, index) => lanes.set(group.key, { lane: index, count: list.length }))
  }
  return lanes
}

function exitSlots(groups: { key: string; parents: { id: string }[]; children: { x: number }[] }[]): Map<string, number> {
  const byParent = new Map<string, { key: string; x: number }[]>()
  for (const group of groups) {
    const x = average(group.children.map((child) => child.x))
    for (const parent of group.parents) {
      const list = byParent.get(parent.id) ?? []
      list.push({ key: group.key, x })
      byParent.set(parent.id, list)
    }
  }
  const slots = new Map<string, number>()
  for (const [parentId, list] of byParent) {
    list.sort((a, b) => a.x - b.x)
    list.forEach((item, index) => slots.set(`${parentId}|${item.key}`, index))
    slots.set(`${parentId}|count`, list.length)
  }
  return slots
}

function spousePath(from: { x: number; y: number }, to: { x: number; y: number }): string {
  const left = from.x <= to.x ? from : to
  const right = from.x <= to.x ? to : from
  const gap = right.x - (left.x + CARD_W)
  const y = left.y + CARD_H * 0.72
  if (Math.abs(left.y - right.y) < 24 && gap < GAP_X + 16) {
    return `M ${left.x + CARD_W} ${y} L ${right.x} ${y}`
  }
  const top = Math.min(left.y, right.y) - 16
  return `M ${left.x + CARD_W / 2} ${left.y} L ${left.x + CARD_W / 2} ${top} L ${right.x + CARD_W / 2} ${top} L ${right.x + CARD_W / 2} ${right.y}`
}

function childPath(
  parents: { id: string; x: number; y: number }[],
  children: { x: number; y: number }[],
  lane: { lane: number; count: number },
  exits: Map<string, number>,
  key: string,
): string {
  const sameRow = children.every((child) => parents.every((parent) => Math.abs(parent.y - child.y) < 24))
  if (sameRow) return sameRowPath(parents, children, lane.lane)

  const parentBottom = Math.max(...parents.map((box) => box.y + CARD_H))
  const childTop = Math.min(...children.map((box) => box.y))
  const laneY = Math.min(parentBottom + 36 + lane.lane * 14, childTop - 20)
  const childXs = children.map((box) => box.x + CARD_W / 2)
  const parentXs = parents.map((box) => exitX(box, exits, key))
  const left = Math.min(...parentXs, ...childXs)
  const right = Math.max(...parentXs, ...childXs)
  const stems = parents.map((box, index) => `M ${parentXs[index]} ${box.y + CARD_H} L ${parentXs[index]} ${laneY}`).join(' ')
  const drops = children.map((box) => `M ${box.x + CARD_W / 2} ${laneY} L ${box.x + CARD_W / 2} ${box.y}`).join(' ')
  return `${stems} M ${left} ${laneY} L ${right} ${laneY} ${drops}`
}

function exitX(parent: { id: string; x: number }, exits: Map<string, number>, key: string): number {
  const count = exits.get(`${parent.id}|count`) ?? 1
  const slot = exits.get(`${parent.id}|${key}`) ?? 0
  if (count <= 1) return parent.x + CARD_W / 2
  const inset = 22
  return parent.x + inset + ((CARD_W - inset * 2) * slot) / (count - 1)
}

function sameRowPath(parents: { x: number; y: number }[], children: { x: number; y: number }[], lane: number): string {
  const top = Math.min(...parents.map((box) => box.y), ...children.map((box) => box.y)) - 18 - lane * 12
  return parents
    .flatMap((parent) =>
      children.map(
        (child) =>
          `M ${parent.x + CARD_W / 2} ${parent.y} L ${parent.x + CARD_W / 2} ${top} L ${child.x + CARD_W / 2} ${top} L ${child.x + CARD_W / 2} ${child.y}`,
      ),
    )
    .join(' ')
}

function centerOfParents(key: string, positions: Map<string, { x: number; y: number }>): number | null {
  const boxes = key.split('|').map((id) => positions.get(id)).filter((box) => box != null)
  if (!boxes.length) return null
  return average(boxes.map((box) => box.x + CARD_W / 2))
}

function shiftToPadding(positions: Map<string, { x: number; y: number }>) {
  const minX = Math.min(...[...positions.values()].map((box) => box.x))
  const shift = PAD - minX
  if (!Number.isFinite(shift) || shift === 0) return
  for (const box of positions.values()) box.x += shift
}

function missing(id: string): Person {
  return {
    id,
    name: id,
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
  }
}

function parentKey(ids: string[]): string {
  return [...ids].filter(Boolean).sort().join('|')
}

function average(values: number[]): number {
  return values.reduce((sum, value) => sum + value, 0) / values.length
}
