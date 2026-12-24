export type Gender = 'woman' | 'man' | 'unspecified'

export interface Person {
  id: string
  name: string
  bio: string
  gender: Gender
  birthday: string | null
  birthYear: number | null
  deathDate: string | null
  deathYear: number | null
  photo: string | null
  parentIds: string[]
  spouseIds: string[]
  isMe: boolean
}

export type Step = 'parent' | 'child' | 'spouse' | 'sibling'

export interface Hop {
  fromId: string
  toId: string
  step: Step
}

export interface Connection {
  title: string
  detail: string
  chain: string
  steps: string[]
  pathIds: string[]
}
