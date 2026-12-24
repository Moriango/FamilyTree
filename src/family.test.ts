import { describe, expect, it } from 'vitest'
import { exportFilename, familiesOf, familyBranch, familyGroups, lastNameOf, migrateFamilyPhotos, personCircle, type CirclePerson } from './family'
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

function memberIds(lastName: string, marriedIn: boolean): string[] {
  const group = familyGroups(elderTree()).find((item) => item.lastName === lastName && item.headId === (lastName === 'Elder' ? 'harold' : 'ruth'))
  return group?.members.filter((member) => member.marriedIn === marriedIn).map((member) => member.id) ?? []
}

function elderTree(): Person[] {
  return [
    person({ id: 'harold', name: 'Harold Elder', gender: 'man', birthYear: 1930 }),
    person({ id: 'ruth', name: 'Ruth Stallworth', gender: 'woman', birthYear: 1932 }),
    person({ id: 'dad', name: 'Dad Elder', gender: 'man', birthYear: 1955, parentIds: ['harold'], spouseIds: ['mom'] }),
    person({ id: 'mom', name: 'Mom Stallworth', gender: 'woman', birthYear: 1956, parentIds: ['ruth'], spouseIds: ['dad'] }),
    person({ id: 'uncle-e', name: 'Uncle Elder', gender: 'man', birthYear: 1958, parentIds: ['harold'] }),
    person({ id: 'uncle-s', name: 'Uncle Stallworth', gender: 'man', birthYear: 1959, parentIds: ['ruth'] }),
    person({ id: 'cousin', name: 'Cousin Stallworth', gender: 'woman', birthYear: 1982, parentIds: ['uncle-s'] }),
    person({ id: 'me', name: 'Me Elder', gender: 'man', birthYear: 1985, parentIds: ['dad', 'mom'], spouseIds: ['willa'], isMe: true }),
    person({ id: 'sis', name: 'Sister Elder', gender: 'woman', birthYear: 1987, parentIds: ['dad', 'mom'], spouseIds: ['bro-law'] }),
    person({ id: 'bro-law', name: 'Brother Law', gender: 'man', birthYear: 1986, spouseIds: ['sis'], parentIds: ['law-parent'] }),
    person({ id: 'law-parent', name: 'Law Parent', gender: 'woman', birthYear: 1960 }),
    person({ id: 'niece', name: 'Niece Elder', gender: 'woman', birthYear: 2010, parentIds: ['sis'] }),
    person({ id: 'great-niece', name: 'Great Niece', gender: 'woman', birthYear: 2032, parentIds: ['niece'] }),
    person({ id: 'willa', name: 'Willa Gomez', gender: 'woman', birthYear: 1986, parentIds: ['inez'], spouseIds: ['me'] }),
    person({ id: 'inez', name: 'Inez Gomez', gender: 'woman', birthYear: 1960 }),
    person({ id: 'kid', name: 'Kid Elder', gender: 'man', birthYear: 2012, parentIds: ['me', 'willa'] }),
    person({ id: 'grand', name: 'Grand Elder', gender: 'woman', birthYear: 2034, parentIds: ['kid'] }),
  ]
}

function ids(nodes: CirclePerson[]): string[] {
  return nodes.flatMap((node) => [node.id, ...ids(node.children)])
}

function labelOf(nodes: CirclePerson[], id: string): string | null {
  for (const node of nodes) {
    if (node.id === id) return node.label
    const nested = labelOf(node.children, id)
    if (nested !== null) return nested
  }
  return null
}

describe('familyGroups', () => {
  it('keeps Elder and Stallworth apart when the children marry', () => {
    const groups = familyGroups(elderTree())
    const elder = groups.find((group) => group.headId === 'harold')
    const stallworth = groups.find((group) => group.headId === 'ruth')
    expect(elder?.title).toBe('Elder family')
    expect(stallworth?.title).toBe('Stallworth family')
    expect(memberIds('Elder', false)).toEqual(expect.arrayContaining(['harold', 'dad', 'uncle-e', 'me', 'sis', 'niece', 'great-niece', 'kid', 'grand']))
    expect(memberIds('Elder', false)).not.toEqual(expect.arrayContaining(['ruth', 'uncle-s', 'cousin']))
    expect(memberIds('Elder', true)).toEqual(expect.arrayContaining(['mom', 'willa']))
    expect(memberIds('Stallworth', false)).toEqual(expect.arrayContaining(['ruth', 'mom', 'uncle-s', 'cousin', 'me', 'sis', 'niece', 'kid', 'grand']))
    expect(memberIds('Stallworth', true)).toEqual(expect.arrayContaining(['dad', 'willa']))
    expect(groups.find((group) => group.headId === 'inez')?.members.map((member) => member.id)).toEqual(expect.arrayContaining(['inez', 'willa', 'kid', 'grand']))
  })

  it('merges parentless spouses who share a last name and does not give a married-in namesake a second group', () => {
    const groups = familyGroups(samplePeople())
    expect(groups.map((group) => group.title)).toEqual(['Alvarez family', 'Chen family', 'Ortiz family', 'Blake family'])
    const alvarez = groups[0]
    expect(alvarez.headId).toBe('hector')
    expect(alvarez.members.find((member) => member.id === 'nina')?.marriedIn).toBe(true)
    expect(alvarez.members.find((member) => member.id === 'rosa')?.marriedIn).toBe(false)
    expect(alvarez.members.find((member) => member.id === 'lucia')?.marriedIn).toBe(false)
    expect(groups.find((group) => group.headId === 'jordan')?.members.map((member) => member.id).sort()).toEqual(['alex', 'jordan', 'sam'])
  })

  it('does not start a second group for a namesake who married into the line', () => {
    const people = [
      person({ id: 'ruth', name: 'Ruth Stallworth', birthYear: 1932 }),
      person({ id: 'mom', name: 'Mom Stallworth', birthYear: 1956, parentIds: ['ruth'] }),
      person({ id: 'me', name: 'Me Elder', birthYear: 1985, parentIds: ['mom'], spouseIds: ['willa'] }),
      person({ id: 'willa', name: 'Willa Stallworth', birthYear: 1986, spouseIds: ['me'] }),
      person({ id: 'kid', name: 'Kid Elder', birthYear: 2012, parentIds: ['me', 'willa'] }),
    ]
    const groups = familyGroups(people).filter((group) => group.lastName === 'Stallworth')
    expect(groups).toHaveLength(1)
    expect(groups[0].members.find((member) => member.id === 'willa')?.marriedIn).toBe(true)
  })

  it('nests each family by parent, oldest first, without repeating a child', () => {
    const people = samplePeople()
    const alvarez = familyGroups(people).find((group) => group.headId === 'hector')
    expect(alvarez).toBeTruthy()
    const tree = familyBranch(alvarez!, people)
    expect(tree.map((node) => node.id)).toEqual(['hector', 'rosa', 'samuel', 'david', 'nina', 'jordan'])
    expect(tree[0].children.map((node) => node.id)).toEqual(['elena', 'luis'])
    expect(tree[0].children[0].children.map((node) => node.id)).toEqual(['alex', 'maya'])
    expect(tree[0].children[0].children[0].children.map((node) => node.id)).toEqual(['sam'])
    expect(tree[0].children[1].children.map((node) => node.id)).toEqual(['sofia'])
    expect(tree[1].children.map((node) => node.id)).toEqual(['lucia'])
    expect(tree[2].marriedIn).toBe(true)
    expect(tree[2].children).toEqual([])
    const labeled = familyBranch(alvarez!, people, 'alex')
    expect(labelOf(labeled, 'elena')).toBe('mother')
    expect(labelOf(labeled, 'sofia')).toBe('first cousin')
    expect(labelOf(labeled, 'jordan')).toBe('spouse')
    expect(labelOf(labeled, 'alex')).toBe('')
  })

  it('limits a person to the families they belong to', () => {
    const people = samplePeople()
    expect(familiesOf(people, null).map((group) => group.title)).toEqual(['Alvarez family', 'Chen family', 'Ortiz family', 'Blake family'])
    expect(familiesOf(people, 'alex').map((group) => group.title)).toEqual(['Alvarez family', 'Chen family', 'Blake family'])
    expect(familiesOf(people, 'samuel').map((group) => group.title)).toEqual(['Alvarez family', 'Ortiz family'])
    expect(familiesOf(people, 'lucia').map((group) => group.title)).toEqual(['Alvarez family', 'Ortiz family'])
  })

  it('disambiguates unrelated people who share a last name', () => {
    const groups = familyGroups([
      person({ id: 'harold', name: 'Harold Elder', birthYear: 1930 }),
      person({ id: 'olive', name: 'Olive Elder', birthYear: 1931 }),
    ])
    expect(groups.map((group) => group.title)).toEqual(['Elder family (Harold Elder)', 'Elder family (Olive Elder)'])
  })
})

describe('personCircle', () => {
  it('includes Stallworth grandparents and uncles, but not the rest of that line', () => {
    const circle = personCircle(elderTree(), 'me')
    const elderIds = ids(circle.elders)
    expect(elderIds).toEqual(expect.arrayContaining(['dad', 'mom', 'harold', 'ruth', 'uncle-e', 'uncle-s']))
    expect(elderIds).not.toEqual(expect.arrayContaining(['cousin', 'inez', 'law-parent']))
    expect(labelOf(circle.elders, 'mom')).toBe('mother')
    expect(labelOf(circle.elders, 'ruth')).toBe('grandmother')
    expect(labelOf(circle.elders, 'uncle-s')).toBe('uncle')
    expect(ids(circle.siblings)).toEqual(expect.arrayContaining(['sis', 'niece', 'bro-law']))
    expect(ids(circle.siblings)).not.toContain('great-niece')
    expect(labelOf(circle.siblings, 'bro-law')).toBe('brother-in-law')
    expect(circle.descendants.map((node) => node.id)).toEqual(['kid'])
    expect(circle.descendants[0].children.map((node) => node.id)).toContain('grand')
    expect(circle.spouses.map((spouse) => spouse.id)).toEqual(['willa'])
    expect(ids(circle.descendants)).not.toContain('willa')
  })

  it('names the sample aunts, half-aunt, and grandparent by marriage', () => {
    const circle = personCircle(samplePeople(), 'alex')
    expect(labelOf(circle.elders, 'elena')).toBe('mother')
    expect(labelOf(circle.elders, 'luis')).toBe('uncle')
    expect(labelOf(circle.elders, 'lucia')).toBe('half-aunt')
    expect(labelOf(circle.elders, 'nina')).toBe('aunt by marriage')
    expect(labelOf(circle.elders, 'samuel')).toBe('grandfather by marriage')
    expect(ids(circle.elders)).not.toContain('sofia')
    expect(ids(circle.siblings)).toEqual(['maya'])
    expect(circle.descendants.map((node) => node.id)).toEqual(['sam'])
    expect(circle.spouses.map((spouse) => spouse.id)).toEqual(['jordan'])
  })

  it('nests a great-uncle under the grandparent and a step-parent under the parent', () => {
    const people = [
      person({ id: 'gg', name: 'Great Grand', gender: 'woman' }),
      person({ id: 'gran', name: 'Gran', gender: 'woman', parentIds: ['gg'] }),
      person({ id: 'great-uncle', name: 'Great Uncle', gender: 'man', parentIds: ['gg'] }),
      person({ id: 'mom', name: 'Mom', gender: 'woman', parentIds: ['gran'], spouseIds: ['step'] }),
      person({ id: 'step', name: 'Stepdad', gender: 'man', spouseIds: ['mom'] }),
      person({ id: 'me', name: 'Me', parentIds: ['mom'] }),
    ]
    const circle = personCircle(people, 'me')
    expect(labelOf(circle.elders, 'great-uncle')).toBe('great-uncle')
    expect(labelOf(circle.elders, 'step')).toBe('stepfather')
    expect(circle.elders[0].children.map((node) => node.id)).toEqual(['step', 'gran'])
  })
})

describe('exportFilename', () => {
  it('uses the last name of the person marked you', () => {
    expect(exportFilename([person({ id: 'me', name: 'Alex Rivera', isMe: true })])).toBe('Rivera family tree.json')
    expect(exportFilename([person({ id: 'me', name: 'John Smith Jr.', isMe: true })])).toBe('Smith family tree.json')
    expect(exportFilename([person({ id: 'me', name: 'Ann Smith/Jones', isMe: true })])).toBe('SmithJones family tree.json')
    expect(lastNameOf('Mary Smith, III')).toBe('Smith')
  })

  it('falls back when nobody is marked you', () => {
    expect(exportFilename([
      person({ id: 'a', name: 'Maya Rivera' }),
      person({ id: 'b', name: 'Alex Rivera' }),
      person({ id: 'c', name: 'David Chen' }),
    ])).toBe('Rivera family tree.json')
    expect(exportFilename([])).toBe('family tree.json')
  })
})

describe('migrateFamilyPhotos', () => {
  it('moves a photo to the new oldest person of the same line', () => {
    const people = [
      person({ id: 'parent', name: 'Pat Elder' }),
      person({ id: 'child', name: 'Ann Elder', parentIds: ['parent'] }),
    ]
    expect(migrateFamilyPhotos(people, { child: 'pic' })).toEqual({ parent: 'pic' })
    expect(migrateFamilyPhotos(people, { parent: 'kept', missing: 'gone' })).toEqual({ parent: 'kept' })
  })

  it('does not give the photo to a different last name', () => {
    const people = [
      person({ id: 'parent', name: 'Pat Stallworth' }),
      person({ id: 'child', name: 'Ann Elder', parentIds: ['parent'] }),
    ]
    expect(migrateFamilyPhotos(people, { child: 'pic' })).toEqual({})
  })
})
