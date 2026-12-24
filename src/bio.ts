export type BioPart =
  | { kind: 'text'; text: string }
  | { kind: 'link'; text: string; href: string }
  | { kind: 'break' }

const MARKDOWN_LINK = /\[([^\]\n]+)\]\((https?:\/\/[^\s)]+)\)/y
const BARE_LINK = /https?:\/\/[^\s<>)\]]+/y

export function bioParts(source: string): BioPart[] {
  const text = source.replace(/\r\n/g, '\n')
  const parts: BioPart[] = []
  let index = 0
  while (index < text.length) {
    MARKDOWN_LINK.lastIndex = index
    BARE_LINK.lastIndex = index
    const linked = MARKDOWN_LINK.exec(text)
    const bare = BARE_LINK.exec(text)
    const match = linked ?? bare
    if (!match || match.index !== index) {
      const next = nextLink(text, index + 1)
      pushText(parts, text.slice(index, next))
      index = next
      continue
    }
    if (linked) {
      parts.push({ kind: 'link', text: linked[1], href: linked[2] })
      index = linked.index + linked[0].length
      continue
    }
    const raw = bare?.[0] ?? ''
    const href = raw.replace(/[.,;:!?]+$/, '')
    parts.push({ kind: 'link', text: href, href })
    index += href.length
  }
  return mergeText(parts)
}

function mergeText(parts: BioPart[]): BioPart[] {
  const merged: BioPart[] = []
  for (const part of parts) {
    const previous = merged[merged.length - 1]
    if (part.kind === 'text' && previous?.kind === 'text') previous.text += part.text
    else merged.push(part)
  }
  return merged
}

function nextLink(text: string, from: number): number {
  const markdown = text.indexOf('[', from)
  const http = text.indexOf('http://', from)
  const https = text.indexOf('https://', from)
  const points = [markdown, http, https].filter((point) => point >= 0)
  return points.length ? Math.min(...points) : text.length
}

function pushText(parts: BioPart[], value: string) {
  const lines = value.split('\n')
  lines.forEach((line, lineIndex) => {
    if (line) parts.push({ kind: 'text', text: line })
    if (lineIndex < lines.length - 1) parts.push({ kind: 'break' })
  })
}
