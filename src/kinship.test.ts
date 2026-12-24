import { describe, expect, it } from 'vitest'
import { describeConnection } from './kinship'
import { CARD_H, CARD_W, layoutTree } from './layout'
import { syncChildren } from './people'
import { samplePeople } from './sample'
import type { Person } from './types'

function person(partial: Partial<Person> & Pick<Person, 'id' | 'name'>): Person {
  return {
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

function tree(): Person[] {
  return [
    person({ id: 'gran', name: 'Gran', gender: 'woman' }),
    person({ id: 'great-aunt', name: 'Great Aunt', gender: 'woman', parentIds: [] }),
    person({ id: 'gg', name: 'Great Grand', gender: 'woman' }),
    person({ id: 'mom', name: 'Mom', gender: 'woman', parentIds: ['gran'] }),
    person({ id: 'dad', name: 'Dad', gender: 'man', spouseIds: ['mom'] }),
    person({ id: 'uncle', name: 'Uncle', gender: 'man', parentIds: ['gran'] }),
    person({ id: 'aunt-in-law', name: 'Aunt Lee', gender: 'woman', spouseIds: ['uncle'] }),
    person({ id: 'cousin', name: 'Cousin', gender: 'woman', parentIds: ['uncle'] }),
    person({ id: 'me', name: 'Me', isMe: true, parentIds: ['mom', 'dad'], spouseIds: ['wife'] }),
    person({ id: 'sister', name: 'Sister', gender: 'woman', parentIds: ['mom', 'dad'] }),
    person({ id: 'half', name: 'Half Brother', gender: 'man', parentIds: ['dad', 'other-mom'] }),
    person({ id: 'other-mom', name: 'Other Mom', gender: 'woman' }),
    person({ id: 'wife', name: 'Wife', gender: 'woman', spouseIds: ['me'], parentIds: ['inlaw'] }),
    person({ id: 'inlaw', name: 'Mother In Law', gender: 'woman' }),
    person({ id: 'step', name: 'Stepdad', gender: 'man', spouseIds: ['mom'] }),
    person({ id: 'niece', name: 'Niece', gender: 'woman', parentIds: ['sister'] }),
    person({ id: 'child', name: 'Kid', gender: 'man', parentIds: ['me', 'wife'] }),
  ]
}

describe('describeConnection', () => {
  const people = tree()

  it('names a parent from the me card', () => {
    expect(describeConnection(people, 'me', 'mom').title).toBe('Mom is your mother.')
  })

  it('names a grandmother', () => {
    const gran = person({ id: 'gran', name: 'Gran', gender: 'woman', parentIds: ['gg'] })
    const mom = person({ id: 'mom', name: 'Mom', gender: 'woman', parentIds: ['gran'] })
    const me = person({ id: 'me', name: 'Me', isMe: true, parentIds: ['mom'] })
    const gg = person({ id: 'gg', name: 'Great Grand', gender: 'woman' })
    expect(describeConnection([gg, gran, mom, me], 'me', 'gran').title).toBe('Gran is your grandmother.')
    expect(describeConnection([gg, gran, mom, me], 'me', 'gg').title).toBe('Great Grand is your great-grandmother.')
  })

  it('names an uncle and a first cousin', () => {
    expect(describeConnection(people, 'me', 'uncle').title).toBe('Uncle is your uncle.')
    expect(describeConnection(people, 'me', 'cousin').title).toBe('Cousin is your first cousin.')
    expect(describeConnection(people, 'me', 'cousin').detail.toLowerCase()).toContain('mother')
  })

  it('names a sibling, half-sibling, niece, and child', () => {
    expect(describeConnection(people, 'me', 'sister').title).toBe('Sister is your sister.')
    expect(describeConnection(people, 'me', 'half').title).toBe('Half Brother is your half-brother.')
    expect(describeConnection(people, 'me', 'niece').title).toBe('Niece is your niece.')
    expect(describeConnection(people, 'me', 'child').title).toBe('Kid is your son.')
  })

  it('names marriage links', () => {
    expect(describeConnection(people, 'me', 'wife').title).toBe('Wife is your wife.')
    expect(describeConnection(people, 'me', 'inlaw').title).toBe('Mother In Law is your mother-in-law.')
    expect(describeConnection(people, 'me', 'step').title).toBe('Stepdad is your stepfather.')
    expect(describeConnection(people, 'me', 'aunt-in-law').title).toBe('Aunt Lee is your aunt by marriage.')
  })

  it('uses a name when the starting person is not me', () => {
    expect(describeConnection(people, 'mom', 'cousin').title).toBe("Cousin is Mom's niece.")
  })

  it('keeps a later marriage and can attach a child to one parent', () => {
    const parent = person({ id: 'parent', name: 'Parent', spouseIds: ['first', 'second'] })
    const first = person({ id: 'first', name: 'First', gender: 'woman', spouseIds: ['parent'] })
    const second = person({ id: 'second', name: 'Second', gender: 'woman', spouseIds: ['parent'] })
    const kid = person({ id: 'kid', name: 'Kid' })
    expect(describeConnection([parent, first, second], 'parent', 'second').title).toBe("Second is Parent's wife.")
    const linked = syncChildren([parent, kid], 'parent', ['kid'])
    expect(linked.find((item) => item.id === 'kid')?.parentIds).toEqual(['parent'])
    expect(syncChildren(linked, 'parent', []).find((item) => item.id === 'kid')?.parentIds).toEqual([])
  })

  it('says when no link is recorded', () => {
    const stranger = person({ id: 'stranger', name: 'Stranger' })
    expect(describeConnection([...people, stranger], 'me', 'stranger').title).toContain('No relationship')
  })
})

describe('layoutTree', () => {
  it('seats a partner beside their spouse and colors the line from both parents', () => {
    const mom = person({ id: 'mom', name: 'Mom', birthYear: 1962 })
    const older = person({ id: 'older', name: 'Older', birthYear: 1960, spouseIds: ['partner'] })
    const partner = person({
      id: 'partner',
      name: 'Partner',
      birthYear: 1985,
      parentIds: ['mom'],
      spouseIds: ['older'],
    })
    const child = person({ id: 'child', name: 'Child', birthYear: 2000, parentIds: ['older', 'partner'] })
    const layout = layoutTree([mom, older, partner, child])
    const boxes = new Map(layout.nodes.map((node) => [node.id, node]))
    expect(boxes.get('partner')?.y).toBe(boxes.get('older')?.y)
    expect(boxes.get('child')?.y ?? 0).toBeGreaterThan(boxes.get('partner')?.y ?? 0)
    const line = layout.connectors.find((connector) => connector.kind === 'child' && connector.ids.includes('child'))
    expect(line?.ids).toEqual(expect.arrayContaining(['older', 'partner', 'child']))
    expect(line?.color).toMatch(/^#/)
  })

  it('orders siblings born in the same year by month and day', () => {
    const mom = person({ id: 'mom', name: 'Mom' })
    const june = person({ id: 'june', name: 'Anna', birthday: '1990-06-15', birthYear: 1990, parentIds: ['mom'] })
    const january = person({ id: 'january', name: 'Zoe', birthday: '1990-01-03', birthYear: 1990, parentIds: ['mom'] })
    const layout = layoutTree([mom, june, january])
    const x = (id: string) => layout.nodes.find((node) => node.id === id)?.x ?? 0
    expect(x('january')).toBeLessThan(x('june'))
  })

  it('orders half-siblings by birth year with their full siblings', () => {
    const mom = person({ id: 'mom', name: 'Mom', spouseIds: ['dad', 'step'] })
    const dad = person({ id: 'dad', name: 'Dad', spouseIds: ['mom'] })
    const step = person({ id: 'step', name: 'Step', spouseIds: ['mom'] })
    const older = person({ id: 'older', name: 'Older Half', birthYear: 1990, parentIds: ['mom', 'step'] })
    const middle = person({ id: 'middle', name: 'Middle', birthYear: 1992, parentIds: ['mom', 'dad'] })
    const younger = person({ id: 'younger', name: 'Younger Half', birthYear: 1994, parentIds: ['mom', 'step'] })
    const layout = layoutTree([step, dad, mom, younger, older, middle])
    const x = (id: string) => layout.nodes.find((node) => node.id === id)?.x ?? 0
    const y = (id: string) => layout.nodes.find((node) => node.id === id)?.y ?? 0
    expect(x('older')).toBeLessThan(x('middle'))
    expect(x('middle')).toBeLessThan(x('younger'))
    expect(y('older')).toBe(y('middle'))
    expect(y('middle')).toBe(y('younger'))
  })

  it('puts each parent pair on its own lane so the lines do not cover each other', () => {
    const parent = person({ id: 'p', name: 'Parent', spouseIds: ['a', 'b'] })
    const first = person({ id: 'a', name: 'First', spouseIds: ['p'] })
    const second = person({ id: 'b', name: 'Second', spouseIds: ['p'] })
    const olderChild = person({ id: 'c1', name: 'Older Child', birthYear: 2000, parentIds: ['p', 'a'] })
    const youngerChild = person({ id: 'c2', name: 'Younger Child', birthYear: 2002, parentIds: ['p', 'b'] })
    const layout = layoutTree([parent, first, second, olderChild, youngerChild])
    const lines = layout.connectors.filter((connector) => connector.kind === 'child')
    const laneY = (path: string) => path.match(/L [\d.]+ ([\d.]+) M/)?.[1]
    expect(lines).toHaveLength(2)
    expect(laneY(lines[0].d)).not.toBe(laneY(lines[1].d))
  })

  it('places children below parents without overlapping cards', () => {
    const layout = layoutTree(samplePeople())
    const byId = new Map(layout.nodes.map((node) => [node.id, node]))
    const alex = byId.get('alex')
    const elena = byId.get('elena')
    const jordan = byId.get('jordan')
    const maya = byId.get('maya')
    const luis = byId.get('luis')
    expect(alex && elena && alex.y).toBeGreaterThan(elena?.y ?? 0)
    expect(jordan && alex && jordan.y).toBe(alex.y)
    expect(alex && maya && alex.x).toBeLessThan(maya.x)
    expect(luis).toBeTruthy()

    for (let i = 0; i < layout.nodes.length; i += 1) {
      for (let j = i + 1; j < layout.nodes.length; j += 1) {
        const a = layout.nodes[i]
        const b = layout.nodes[j]
        const overlaps = a.x < b.x + CARD_W && a.x + CARD_W > b.x && a.y < b.y + CARD_H && a.y + CARD_H > b.y
        expect(overlaps).toBe(false)
      }
    }
  })
})
