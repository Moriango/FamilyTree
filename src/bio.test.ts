import { describe, expect, it } from 'vitest'
import { bioParts } from './bio'

describe('bioParts', () => {
  it('turns a markdown link into an alias', () => {
    expect(bioParts('See the [obituary](https://example.com/obit).')).toEqual([
      { kind: 'text', text: 'See the ' },
      { kind: 'link', text: 'obituary', href: 'https://example.com/obit' },
      { kind: 'text', text: '.' },
    ])
  })

  it('links a pasted address and keeps line breaks', () => {
    expect(bioParts('Born in Ohio.\nhttps://example.com/story')).toEqual([
      { kind: 'text', text: 'Born in Ohio.' },
      { kind: 'break' },
      { kind: 'link', text: 'https://example.com/story', href: 'https://example.com/story' },
    ])
  })

  it('does not treat other text as html', () => {
    expect(bioParts('A <b>name</b> and [notes](javascript:alert(1))')).toEqual([
      { kind: 'text', text: 'A <b>name</b> and [notes](javascript:alert(1))' },
    ])
  })
})
